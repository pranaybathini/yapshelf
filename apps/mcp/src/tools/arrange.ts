import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { DRAWING_LIMITS, type ChangeRequest } from '@yapshelf/core/ai-changes';
import { BOX_COLOURS, BOX_SHAPES } from '@yapshelf/core/draw-scene';
import type { InboxEntry } from '@yapshelf/core/inbox';
import { LIMITS_V2, ModelValidationError, normalizeText, PROMPT_LIMITS } from '@yapshelf/core/model';
import { isNote, type LibraryLink } from '@yapshelf/core/notes';
import { SKETCH_LIMITS } from '@yapshelf/core/sketches';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { z } from 'zod';
import { resolveThing } from '../connections';
import { findProject, guarded, textResult, type ServerContext } from '../context';
import { code, field, NotFoundError } from '../format';
import { clientField, entryId, parseEntry, WRITE_ANNOTATIONS } from './write';

/**
 * Tools that arrange the library: links, tags, groups, stars, projects, prompts and diagrams. YapShelf
 * does these as soon as it sees them, lists them under Connections, and lets the user undo each one.
 */

const RIGHT_AWAY =
  'YapShelf does this right away while it is open, otherwise the next time it is opened. It is listed under Connections in YapShelf, where the user can undo it.';
const until = (id: string) => `(inbox entry ${code(id)}). ${RIGHT_AWAY} Until then this server still shows the library as it was.`;

const thingId = (what: string) =>
  z.string().trim().min(3).max(260).describe(`${what}: the id of a conversation, a note or a diagram, as the search and read tools give it.`);
const tagNames = z.array(z.string().trim().min(1).max(LIMITS_V2.tagLength)).min(1).max(LIMITS_V2.tagsPerConversation);

type Asked = ChangeRequest extends infer C ? (C extends ChangeRequest ? Omit<C, 'id' | 'at' | 'client'> : never) : never;

/** What an entry asks for, the same for a link said the other way round. */
function gist(entry: InboxEntry): string {
  const asked = { ...entry, id: '', at: 0, client: '' };
  if (asked.op !== 'link') return JSON.stringify(asked);
  return JSON.stringify([asked.op, asked.remove === true, ...[asked.from, asked.to].map(({ kind, id }) => `${kind}/${id}`).sort()]);
}

/** The name of a thing, for an answer. */
function named(view: LibraryView, { kind, id }: LibraryLink): string {
  const title =
    kind === 'conversations' ? view.conversationsById.get(id)?.title : kind === 'notes' ? view.itemsById.get(id)?.title : view.snapshot.sketches?.find((s) => s.id === id)?.title;
  return `“${field(title ?? 'Untitled', 120)}”`;
}

export function registerArrangeTools(server: McpServer, ctx: ServerContext): void {
  /** Puts a change in the inbox once, and writes down that it was asked. */
  async function send(tool: string, change: Asked, done: string): Promise<CallToolResult> {
    const lib = await ctx.store.get();
    const entry = parseEntry({ id: entryId(), at: ctx.now(), client: clientField(ctx), ...change });
    const outcome = await ctx.inbox.append(lib.appliedInbox, entry, (e) => gist(e) === gist(entry));
    await ctx.audit.record({ tool, outcome: outcome.status, entryId: outcome.id, client: clientField(ctx) });
    return textResult(outcome.status === 'duplicate' ? `Already asked: the same change is waiting for YapShelf ${until(outcome.id)}` : `${done} ${until(outcome.id)}`);
  }

  /** A project in the library, or one that was asked for a moment ago and has no id yet. */
  async function projectFor(idOrName: string): Promise<{ id?: string; name: string }> {
    const lib = await ctx.store.get();
    try {
      return findProject(lib.view, idOrName);
    } catch (error) {
      const wanted = normalizeText(idOrName);
      for (const e of await ctx.inbox.pending(lib.appliedInbox)) {
        if (e.op === 'create_project' && normalizeText(e.project.name) === wanted) return { name: e.project.name };
      }
      throw error;
    }
  }

  /** Runs a tool and writes down a refusal, without what was asked. */
  const run = (tool: string, work: () => Promise<CallToolResult>) =>
    guarded(ctx, tool, async () => {
      try {
        return await work();
      } catch (error) {
        await ctx.audit.record({ tool, outcome: 'refused', client: clientField(ctx) });
        throw error;
      }
    });

  server.registerTool(
    'link_items',
    {
      title: 'Link two things',
      description:
        'Links two things in the YapShelf library so that each leads to the other: two conversations or a note with a conversation, another note or a diagram. ' +
        'Use it when the user says two things belong together or asks you to connect related chats: find them with search_conversations or get_connections first and link only ' +
        `what clearly belongs together. Set remove to true to take a link away again. A link from a note is added on a last line of the note; its words stay as they are. ${RIGHT_AWAY}`,
      inputSchema: {
        from: thingId('The first thing'),
        to: thingId('The second thing'),
        remove: z.boolean().optional().describe('Take the link away instead.'),
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Link two things' },
    },
    ({ from, to, remove }) =>
      run('link_items', async () => {
        const { view } = await ctx.store.get();
        const [a, b] = [resolveThing(view, from), resolveThing(view, to)];
        if (a.id === b.id) throw new ModelValidationError('These are the same thing.');
        const notes = [a, b].filter((x) => x.kind === 'notes');
        for (const { id } of notes) {
          const item = view.itemsById.get(id);
          if (!item || !isNote(item)) {
            throw new ModelValidationError(`${named(view, { kind: 'notes', id })} is not a note of the user so it cannot hold a link. Link the conversation it came from instead.`);
          }
        }
        if (!notes.length && (a.kind === 'diagrams' || b.kind === 'diagrams')) {
          throw new ModelValidationError('A diagram is linked from a note or by its shapes in YapShelf. Link it with a note or draw a new one with create_diagram and give its boxes links.');
        }
        const already = view.connections.of(a).some((c) => c.to.id === b.id && ['linked', 'points-at', 'pointed-at-by'].includes(c.reason));
        const names = `${named(view, a)} and ${named(view, b)}`;
        if (already === (remove !== true)) return textResult(remove ? `${names} are not linked. Nothing was changed.` : `${names} are linked already. Nothing was changed.`);
        return send('link_items', { op: 'link', from: a, to: b, ...(remove ? { remove: true } : {}) }, `Asked: ${remove ? 'take away the link between' : 'link'} ${names}`);
      }),
  );

  server.registerTool(
    'organize_chats',
    {
      title: 'Tag, group, star or file chats',
      description:
        'Arranges saved conversations in YapShelf, up to 100 at once: adds or takes away tags, puts them in a named group on the graph, stars them or files them in a project. ' +
        'Do only what the user asked for and tell them what you did. Look with library_overview or list_conversations first so you use the tags, groups and projects that exist. ' +
        `It cannot archive or delete anything. ${RIGHT_AWAY}`,
      inputSchema: {
        conversationIds: z.array(z.string().trim().min(3).max(260)).min(1).max(100).describe('The conversations, by id.'),
        addTags: tagNames.optional().describe('Tags to add. Others stay.'),
        removeTags: tagNames.optional().describe('Tags to take away.'),
        group: z.string().trim().max(LIMITS_V2.groupNameLength).optional().describe('The group on the graph to put them in. A conversation is in one group at most. An empty text takes them out of theirs.'),
        star: z.boolean().optional().describe('True to star them, false to take the star away.'),
        project: z.string().trim().min(1).max(200).optional().describe('Project to file them in: its id or name. For a new one, call create_project first and then give its name here.'),
        removeFromProject: z.string().trim().min(1).max(200).optional().describe('Project to take them out of: its id or name.'),
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Tag, group, star or file chats' },
    },
    (args) =>
      run('organize_chats', async () => {
        const { view } = await ctx.store.get();
        const ids = [...new Set(args.conversationIds)];
        const missing = ids.filter((id) => !view.conversationsById.has(id));
        if (missing.length) {
          throw new NotFoundError(`There is no saved conversation ${missing.slice(0, 5).map(code).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}. Nothing was changed. Find the ids with search_conversations or list_conversations.`);
        }
        const project = args.project ? await projectFor(args.project) : undefined;
        const left = args.removeFromProject ? findProject(view, args.removeFromProject) : undefined;
        const what = [
          args.addTags && `tag ${args.addTags.map((t) => `“${field(t, 60)}”`).join(', ')}`,
          args.removeTags && `take away the tag ${args.removeTags.map((t) => `“${field(t, 60)}”`).join(', ')}`,
          args.group !== undefined && (args.group ? `put in the group “${field(args.group, 60)}”` : 'take out of their group'),
          args.star !== undefined && (args.star ? 'star' : 'take the star away'),
          project && `file in the project “${field(project.name)}”`,
          left && `take out of the project “${field(left.name)}”`,
        ].filter((w): w is string => !!w);
        if (!what.length) throw new ModelValidationError('Say what to do with them: addTags, removeTags, group, star, project or removeFromProject.');
        const which = ids.length === 1 ? named(view, { kind: 'conversations', id: ids[0]! }) : `${ids.length} conversations`;
        return send(
          'organize_chats',
          {
            op: 'organize',
            conversationIds: ids,
            ...(args.addTags ? { addTags: args.addTags } : {}),
            ...(args.removeTags ? { removeTags: args.removeTags } : {}),
            ...(args.group !== undefined ? { group: args.group || null } : {}),
            ...(args.star !== undefined ? { favorite: args.star } : {}),
            ...(project && (project.id ? { projectId: project.id } : { projectName: project.name })),
            ...(left ? { removeFromProjectId: left.id } : {}),
          },
          `Asked for ${which}: ${what.join('; ')}`,
        );
      }),
  );

  server.registerTool(
    'save_prompt',
    {
      title: 'Save a prompt',
      description:
        'Adds a reusable prompt to the user\'s prompt library in YapShelf, where they can insert it in a chat by typing "/". Write blanks to fill in as {{name}}. ' +
        `Only when the user asks to keep a prompt. ${RIGHT_AWAY}`,
      inputSchema: {
        title: z.string().trim().min(1).max(PROMPT_LIMITS.title).describe('A short name.'),
        body: z.string().trim().min(1).max(PROMPT_LIMITS.body).describe('The prompt itself.'),
        tags: z.array(z.string().trim().min(1).max(PROMPT_LIMITS.tagLength)).max(PROMPT_LIMITS.tags).optional(),
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Save a prompt' },
    },
    (args) =>
      run('save_prompt', async () => {
        const { view } = await ctx.store.get();
        const same = view.snapshot.prompts?.find((p) => normalizeText(p.body) === normalizeText(args.body));
        if (same) return textResult(`That prompt is in the library already, as “${field(same.title, 120)}”. Nothing was changed.`);
        return send('save_prompt', { op: 'create_prompt', prompt: { title: args.title, body: args.body, ...(args.tags?.length ? { tags: args.tags } : {}) } }, `Asked: add the prompt “${field(args.title, 120)}”, to be found under Prompts`);
      }),
  );

  server.registerTool(
    'create_diagram',
    {
      title: 'Draw a diagram',
      description:
        'Draws a new diagram in YapShelf from boxes and arrows, which the user can then move and change by hand. YapShelf puts the boxes in order along the arrows so give no positions. ' +
        'Keep the words in a box short. A box can lead to a conversation, a note or another diagram: pass its id as link and the two are connected in the library. ' +
        `It always makes a new diagram and never changes one. ${RIGHT_AWAY}`,
      inputSchema: {
        title: z.string().trim().min(1).max(SKETCH_LIMITS.title).describe('What the diagram shows.'),
        direction: z.enum(['right', 'down']).optional().describe('The way the arrows go. Right when left out; down suits long chains.'),
        boxes: z
          .array(
            z.object({
              id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).describe('A short name to use in arrows.'),
              text: z.string().trim().min(1).max(DRAWING_LIMITS.text),
              colour: z.enum(BOX_COLOURS).optional(),
              shape: z.enum(BOX_SHAPES).optional().describe('A diamond suits a question, an ellipse a start or an end.'),
              link: z.string().trim().min(3).max(260).optional().describe('The id of a conversation, a note or a diagram this box leads to.'),
            }),
          )
          .min(1)
          .max(DRAWING_LIMITS.boxes),
        arrows: z
          .array(z.object({ from: z.string(), to: z.string(), label: z.string().trim().min(1).max(DRAWING_LIMITS.label).optional() }))
          .max(DRAWING_LIMITS.arrows)
          .default([]),
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Draw a diagram' },
    },
    (args) =>
      run('create_diagram', async () => {
        const { view } = await ctx.store.get();
        const boxes = args.boxes.map(({ link, ...box }) => ({ ...box, ...(link ? { link: resolveThing(view, link) } : {}) }));
        return send(
          'create_diagram',
          { op: 'create_diagram', diagram: { title: args.title, ...(args.direction ? { direction: args.direction } : {}), boxes, arrows: args.arrows } },
          `Asked: draw “${field(args.title, 120)}” with ${boxes.length} ${boxes.length === 1 ? 'box' : 'boxes'} and ${args.arrows.length} ${args.arrows.length === 1 ? 'arrow' : 'arrows'}, to be found under Diagrams`,
        );
      }),
  );
}
