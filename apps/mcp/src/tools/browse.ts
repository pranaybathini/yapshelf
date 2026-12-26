import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { PROVIDERS, type Conversation } from '@yapshelf/core/schema';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { z } from 'zod';
import { findProject, guarded, paging, textResult, type ServerContext } from '../context';
import { connectedTo, findTopic, renderConnections } from '../connections';
import { DATES, during, happened } from '../dates';
import { code, conversationLine, convTime, field, NotFoundError, renderItem, renderSketch, UNTRUSTED_NOTE } from '../format';
import { renderOverview } from '../overview';
import { DEFAULT_TRANSCRIPT_CHARS, MAX_TRANSCRIPT_CHARS, READ_ANNOTATIONS, UNTRUSTED_SENTENCE } from './read';

/** Tools for looking around: what there is and when, without words to search for. */
export function registerBrowseTools(server: McpServer, ctx: ServerContext): void {
  server.registerTool(
    'library_overview',
    {
      title: 'What is in the library',
      description:
        'Says what the YapShelf library holds: today\'s date, how many conversations per app and per month, the projects with their ids, the topics the conversations fall into, the words that come up most, ' +
        'notes, diagrams and what waits for review. Start here for broad questions such as "what do I use AI for?". ' +
        UNTRUSTED_SENTENCE,
      inputSchema: {},
      annotations: { ...READ_ANNOTATIONS, title: 'What is in the library' },
    },
    () => guarded(ctx, 'library_overview', async () => textResult(await renderOverview(ctx))),
  );

  server.registerTool(
    'list_conversations',
    {
      title: 'List saved conversations by date',
      description:
        'Lists saved AI conversations, the newest first, with what the user asked first, their projects and tags. Use it for questions about time, such as "what did I talk about last week?": ' +
        'work out the days yourself and pass since and until. A conversation counts when it was started, continued or written in during those days. Read one with get_conversation. ' +
        UNTRUSTED_SENTENCE,
      inputSchema: {
        ...DATES,
        provider: z.enum(PROVIDERS).optional().describe('Only conversations from this AI provider.'),
        projectId: z.string().trim().min(1).max(200).optional().describe('Only conversations in this project: its id or name.'),
        topic: z.string().trim().min(1).max(200).optional().describe('Only conversations in this topic or group: its name from library_overview.'),
        tag: z.string().trim().min(1).max(100).optional().describe('Only conversations with this tag.'),
        limit: z.number().int().min(1).max(100).default(20).describe('Most conversations to return (1–100, default 20).'),
        offset: z.number().int().min(0).max(100_000).default(0).describe('Conversations to skip, for paging.'),
      },
      annotations: { ...READ_ANNOTATIONS, title: 'List saved conversations by date' },
    },
    (args) =>
      guarded(ctx, 'list_conversations', async () => {
        const { view } = await ctx.store.get();
        const then = during(args);
        const inProject = args.projectId && new Set(view.conversationIdsFor(findProject(view, args.projectId).id));
        const inTopic = args.topic && new Set(findTopic(view, args.topic).conversationIds);
        const tags = new Map(view.snapshot.meta?.map((m) => [m.conversationId, m.tags ?? []]));
        const tag = args.tag?.toLowerCase();
        const found = view.snapshot.conversations
          .filter(
            (c) =>
              (!args.provider || c.provider === args.provider) &&
              (!inProject || inProject.has(c.id)) &&
              (!inTopic || inTopic.has(c.id)) &&
              (!tag || tags.get(c.id)?.some((t) => t.toLowerCase() === tag)) &&
              (!then || happened(c, then)),
          )
          .sort((a, b) => convTime(b) - convTime(a));
        const page = found.slice(args.offset, args.offset + args.limit);
        const lines = ['# Conversations, newest first', '', paging(found.length, args.offset, page.length)];
        if (page.length) lines.push('', UNTRUSTED_NOTE, '', ...page.map((c) => entry(view, c, tags.get(c.id) ?? [])));
        return textResult(`${lines.join('\n')}\n`);
      }),
  );

  server.registerTool(
    'get_knowledge',
    {
      title: 'Read a note, decision or diagram in full',
      description:
        'Returns one knowledge item with all of its text: a note, decision, solution or any other type, with its source and what it is connected to. ' +
        'Also reads a diagram: its words and what its arrows join. Use it when search_knowledge cut an item short. ' +
        UNTRUSTED_SENTENCE,
      inputSchema: {
        id: z.string().trim().min(1).max(200).describe('Id of the item or diagram, e.g. from search_knowledge.'),
        maxChars: z.number().int().min(1_000).max(MAX_TRANSCRIPT_CHARS).default(DEFAULT_TRANSCRIPT_CHARS).describe('Longest text to return.'),
      },
      annotations: { ...READ_ANNOTATIONS, title: 'Read a note, decision or diagram' },
    },
    (args) =>
      guarded(ctx, 'get_knowledge', async () => {
        const { view } = await ctx.store.get();
        return textResult(renderKnowledge(view, args.id, args.maxChars));
      }),
  );

  server.registerTool(
    'get_connections',
    {
      title: 'See what something is connected to',
      description:
        'Shows what belongs with a conversation, note, decision, diagram or project and why: what the user linked by hand, notes and diagrams that point at it, what was kept from it, ' +
        'its project, group and tags, what is one step further and conversations close in wording. Use it after a search, before you answer: related thinking often uses other words so a search alone misses it. ' +
        UNTRUSTED_SENTENCE,
      inputSchema: {
        id: z.string().trim().min(1).max(260).describe('Id of a conversation, knowledge item or diagram or the id or name of a project.'),
      },
      annotations: { ...READ_ANNOTATIONS, title: 'See what something is connected to' },
    },
    (args) =>
      guarded(ctx, 'get_connections', async () => {
        const { view } = await ctx.store.get();
        return textResult(renderConnections(view, args.id));
      }),
  );
}

export function renderKnowledge(view: LibraryView, id: string, maxChars: number): string {
  const item = view.itemsById.get(id);
  if (item) return renderItem(view, item, maxChars, connectedTo(view, { kind: 'notes', id }));
  const sketch = view.snapshot.sketches?.find((s) => s.id === id);
  if (sketch) return renderSketch(sketch, maxChars, connectedTo(view, { kind: 'diagrams', id }));
  throw new NotFoundError(`There is no note, decision or diagram with id ${code(id)}. Find one with search_knowledge.`);
}

/** A conversation in the list: what it is, what was asked, and where it is filed. */
function entry(view: LibraryView, c: Conversation, tags: readonly string[]): string {
  const asked = c.messages.find((m) => m.role === 'user')?.content.trim();
  const projects = view.projectIdsFor(c.id).flatMap((id) => view.projectsById.get(id)?.name ?? []);
  const filed = [projects.length && `projects: ${projects.map((p) => field(p, 60)).join(', ')}`, tags.length && `tags: ${tags.map((t) => field(t, 40)).join(', ')}`].filter(Boolean);
  return [conversationLine(c), ...(asked ? [`  Asked: “${field(asked, 180)}”`] : []), ...(filed.length ? [`  ${filed.join(' · ')}`] : [])].join('\n');
}
