import { randomUUID } from 'node:crypto';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { inboxEntrySchema, type InboxEntry } from '@yapshelf/core/inbox';
import { blockquote } from '@yapshelf/core/knowledge/text';
import {
  itemContentHash,
  KNOWLEDGE_LABELS,
  KNOWLEDGE_TYPES,
  LIMITS_V2,
  ModelValidationError,
  normalizeText,
  type KnowledgeType,
} from '@yapshelf/core/model';
import { z } from 'zod';
import type { AuditRecord } from '../audit';
import { findProject, guarded, textResult, type ServerContext } from '../context';
import { code, field, NotFoundError } from '../format';
import type { LoadedLibrary } from '../library';

const REVIEW_SENTENCE =
  'Nothing is written to the library directly: the server leaves an entry in the YapShelf inbox and the user reviews it in YapShelf, where it appears as a suggestion.';

const tags = z
  .array(z.string().trim().min(1).max(LIMITS_V2.tagLength))
  .max(LIMITS_V2.tagsPerItem)
  .optional()
  .describe('Short labels.');

/** Entry ids follow core's id rule (8–64 of [A-Za-z0-9_-]). */
export function entryId(): string {
  return `mcp-${randomUUID()}`;
}

export function clientField(ctx: ServerContext): string | undefined {
  const name = ctx.clientName()?.replace(/[^\p{L}\p{N} ._()-]/gu, '').trim();
  return name ? name.slice(0, 80) : undefined;
}

function readable(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) return 'The input is not valid.';
  const at = first.path.filter((p) => p !== 'item' && p !== 'patch' && p !== 'project').join('.');
  return `The input is not valid${at ? ` (${at}: ${first.message})` : ` (${first.message})`}.`;
}

export function parseEntry(raw: unknown): InboxEntry {
  const r = inboxEntrySchema.safeParse(raw);
  if (!r.success) throw new ModelValidationError(readable(r.error));
  return r.data;
}

/** The hash core gives the item once the extension applies the entry. */
function entryHash(entry: InboxEntry): string | undefined {
  return entry.op === 'create_item' ? itemContentHash(entry.item.type, entry.item.content, entry.item.conversationId) : undefined;
}

const queuedText = (what: string, id: string): string =>
  `Saved for review: ${what}. It waits in the YapShelf inbox (entry ${code(id)}) and becomes a suggested item the next time YapShelf syncs ` +
  'this folder. The user approves or rejects it in YapShelf; until then it is not in the library and will not show up in searches. ' +
  'Tell the user it is waiting for their review in YapShelf.';

export const WRITE_ANNOTATIONS: ToolAnnotations = {
  readOnlyHint: false,
  // Writes only add suggestions the user reviews; nothing in the library is changed or removed.
  destructiveHint: false,
  // The same call twice is recognised as a duplicate and saved once.
  idempotentHint: true,
  openWorldHint: false,
};

interface SaveInput {
  type: KnowledgeType;
  title?: string;
  content: string;
  projectId?: string;
  conversationId?: string;
  messageId?: string;
  quote?: string;
  tags?: string[];
}

export function registerWriteTools(server: McpServer, ctx: ServerContext): void {
  const audit = (record: Omit<AuditRecord, 'client'>): Promise<void> => ctx.audit.record({ ...record, client: clientField(ctx) });

  async function saveItem(tool: string, asked: SaveInput): Promise<CallToolResult> {
    const lib = await ctx.store.get();
    // Filled in once the project is found: the log keeps ids, never what someone typed as a name.
    const ids = { projectId: undefined as string | undefined, conversationId: asked.conversationId, messageId: asked.messageId };
    try {
      const project = asked.projectId ? findProject(lib.view, asked.projectId) : undefined;
      const input = { ...asked, projectId: project?.id };
      ids.projectId = project?.id;
      const content = composeContent(lib, input);
      const entry = parseEntry({
        id: entryId(),
        at: ctx.now(),
        op: 'create_item',
        client: clientField(ctx),
        item: {
          type: input.type,
          ...(input.title ? { title: input.title } : {}),
          content,
          ...(input.projectId ? { projectId: input.projectId } : {}),
          ...(input.conversationId ? { conversationId: input.conversationId } : {}),
          ...(input.messageId ? { messageId: input.messageId } : {}),
          ...(input.messageId && input.quote ? { passage: input.quote } : {}),
          ...(input.tags?.length ? { tags: input.tags } : {}),
        },
      });
      const hash = entryHash(entry)!;
      const existing = lib.view.snapshot.items.find((i) => i.contentHash === hash && i.review !== 'rejected');
      if (existing) {
        await audit({ tool, outcome: 'duplicate', itemId: existing.id, ...ids });
        return textResult(
          `Already saved: this ${KNOWLEDGE_LABELS[input.type].toLowerCase()} is in the library as item ${code(existing.id)} (${existing.review === 'suggested' ? 'waiting for the user\'s review' : existing.review}). Nothing new was saved.`,
        );
      }
      const outcome = await ctx.inbox.append(lib.appliedInbox, entry, (e) => entryHash(e) === hash);
      await audit({ tool, outcome: outcome.status, entryId: outcome.id, ...ids });
      if (outcome.status === 'duplicate') {
        return textResult(`Already saved: the same ${KNOWLEDGE_LABELS[input.type].toLowerCase()} is already waiting for the user's review in the YapShelf inbox (entry ${code(outcome.id)}). Nothing new was saved.`);
      }
      return textResult(queuedText(`${KNOWLEDGE_LABELS[input.type].toLowerCase()} “${field(entry.op === 'create_item' ? (entry.item.title ?? entry.item.content) : '', 120)}”${project ? ` in project “${field(project.name)}”` : ''}`, outcome.id));
    } catch (error) {
      await audit({ tool, outcome: 'refused', ...ids });
      throw error;
    }
  }

  server.registerTool(
    'save_knowledge',
    {
      title: 'Save knowledge for review',
      description:
        'Suggests a new knowledge item for the user\'s YapShelf library: a decision, idea, question, note, learning, solution, task or reference. ' +
        'Link it to a project and to the conversation (and message) it came from when you know them; pass quote to cite the exact passage. ' +
        `${REVIEW_SENTENCE} Saving the same item twice is detected and reported as already saved.`,
      inputSchema: {
        type: z.enum(KNOWLEDGE_TYPES).describe('What kind of knowledge this is.'),
        title: z.string().trim().min(1).max(LIMITS_V2.itemTitleLength).optional().describe('A short title. Derived from the content when left out.'),
        content: z.string().trim().min(1).max(LIMITS_V2.itemContentLength).describe('The item itself, in Markdown. State it so it makes sense on its own.'),
        projectId: z.string().trim().min(1).max(200).optional().describe('Project to file it under: its id or name.'),
        conversationId: z.string().min(3).max(260).optional().describe('Saved conversation it came from.'),
        messageId: z.string().min(1).max(200).optional().describe('Message it came from (needs conversationId).'),
        quote: z.string().trim().min(1).max(4_000).optional().describe('Exact passage from that message (or conversation) to cite.'),
        tags,
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Save knowledge for review' },
    },
    (args) => guarded(ctx, 'save_knowledge', () => saveItem('save_knowledge', args)),
  );

  server.registerTool(
    'create_note',
    {
      title: 'Save a note for review',
      description: `Suggests a note for the user's YapShelf library (a shortcut for save_knowledge with type "note"). ${REVIEW_SENTENCE}`,
      inputSchema: {
        content: z.string().trim().min(1).max(LIMITS_V2.itemContentLength).describe('The note, in Markdown. To point at something in the library, write a link with its id, such as [Name](yapshelf://conversations/ID), yapshelf://notes/ID or yapshelf://diagrams/ID.'),
        title: z.string().trim().min(1).max(LIMITS_V2.itemTitleLength).optional().describe('A short title. Derived from the note when left out.'),
        projectId: z.string().trim().min(1).max(200).optional().describe('Project to file it under: its id or name.'),
        conversationId: z.string().min(3).max(260).optional().describe('Saved conversation it relates to.'),
        tags,
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Save a note for review' },
    },
    (args) => guarded(ctx, 'create_note', () => saveItem('create_note', { ...args, type: 'note' })),
  );

  server.registerTool(
    'create_project',
    {
      title: 'Create a new project',
      description:
        'Creates an empty project in YapShelf. A project with the same name (ignoring case) that exists or is already waiting is reported instead of ' +
        `creating a second one. The new project gets an id only after YapShelf applies it so it cannot be used as projectId until then but organize_chats takes its name right away. ` +
        'YapShelf creates it the next time it syncs this folder, without asking the user. What you save in it still waits for their review.',
      inputSchema: {
        name: z.string().trim().min(1).max(LIMITS_V2.nameLength).describe('Project name.'),
        description: z.string().trim().max(LIMITS_V2.descriptionLength).optional().describe('What the project is about.'),
      },
      annotations: { ...WRITE_ANNOTATIONS, title: 'Create a new project' },
    },
    (args) =>
      guarded(ctx, 'create_project', async () => {
        const lib = await ctx.store.get();
        try {
          const wanted = normalizeText(args.name);
          const existing = lib.view.snapshot.projects.find((p) => normalizeText(p.name) === wanted);
          if (existing) {
            await audit({ tool: 'create_project', outcome: 'duplicate', projectId: existing.id });
            return textResult(`A project with that name already exists: ${field(existing.name)} (${code(existing.id)}). Nothing new was saved.`);
          }
          const entry = parseEntry({
            id: entryId(),
            at: ctx.now(),
            op: 'create_project',
            client: clientField(ctx),
            project: { name: args.name, ...(args.description ? { description: args.description } : {}) },
          });
          const outcome = await ctx.inbox.append(lib.appliedInbox, entry, (e) => e.op === 'create_project' && normalizeText(e.project.name) === wanted);
          await audit({ tool: 'create_project', outcome: outcome.status, entryId: outcome.id });
          if (outcome.status === 'duplicate') {
            return textResult(`Already saved: a project with that name is already waiting in the YapShelf inbox (entry ${code(outcome.id)}) and will be created at the next sync. Nothing new was saved.`);
          }
          return textResult(`Saved: project “${field(args.name)}” will be created the next time YapShelf syncs this folder (inbox entry ${code(outcome.id)}). Tell the user it will appear in their project list.`);
        } catch (error) {
          await audit({ tool: 'create_project', outcome: 'refused' });
          throw error;
        }
      }),
  );

  server.registerTool(
    'update_knowledge',
    {
      title: 'Update an item saved through MCP',
      description:
        'Changes a knowledge item that an AI app saved through this server (origin "mcp"). Items the user wrote, highlighted or extracted can never be ' +
        'changed. Once the user has approved an item, only its status (open/done) can be changed; to correct an approved item, save a new one instead. ' +
        'The change is applied the next time YapShelf syncs this folder and the user sees it in YapShelf.',
      inputSchema: {
        itemId: z.string().min(8).max(64).describe('Id of the item (from search_knowledge).'),
        title: z.string().trim().min(1).max(LIMITS_V2.itemTitleLength).optional(),
        content: z.string().trim().min(1).max(LIMITS_V2.itemContentLength).optional(),
        status: z.enum(['open', 'done']).optional().describe('For questions and tasks.'),
        tags,
      },
      annotations: {
        ...WRITE_ANNOTATIONS,
        // It replaces fields of an existing item.
        destructiveHint: true,
        title: 'Update an item saved through MCP',
      },
    },
    (args) =>
      guarded(ctx, 'update_knowledge', async () => {
        const lib = await ctx.store.get();
        const tool = 'update_knowledge';
        try {
          const item = lib.view.itemsById.get(args.itemId);
          if (!item) throw new NotFoundError(`There is no item ${code(args.itemId)} in the library. Items saved recently get an id only after YapShelf applies them.`);
          if (item.origin !== 'mcp') throw new ModelValidationError('That item was not saved through MCP so it cannot be changed here. Save a new item instead.');
          if (item.review === 'rejected') throw new ModelValidationError('The user rejected that item so it cannot be changed. Save a new item if it is still useful.');
          const patch = {
            ...(args.title !== undefined && args.title !== item.title ? { title: args.title } : {}),
            ...(args.content !== undefined && args.content !== item.content ? { content: args.content } : {}),
            ...(args.status !== undefined && args.status !== item.status ? { status: args.status } : {}),
            ...(args.tags !== undefined && JSON.stringify(args.tags) !== JSON.stringify(item.tags ?? []) ? { tags: args.tags } : {}),
          };
          if (Object.keys(patch).length === 0) {
            await audit({ tool, outcome: 'duplicate', itemId: item.id });
            return textResult('Nothing to change: the item already says that.');
          }
          if (item.review === 'approved' && Object.keys(patch).some((k) => k !== 'status')) {
            throw new ModelValidationError('The user has approved that item so only its status can be changed. Save a new item with the correction instead.');
          }
          const entry = parseEntry({ id: entryId(), at: ctx.now(), op: 'update_item', client: clientField(ctx), itemId: item.id, patch });
          const key = entry.op === 'update_item' ? JSON.stringify(entry.patch) : '';
          const outcome = await ctx.inbox.append(
            lib.appliedInbox,
            entry,
            (e) => e.op === 'update_item' && e.itemId === item.id && JSON.stringify(e.patch) === key,
          );
          await audit({ tool, outcome: outcome.status, entryId: outcome.id, itemId: item.id });
          if (outcome.status === 'duplicate') {
            return textResult(`Already saved: the same change to ${code(item.id)} is already waiting in the YapShelf inbox (entry ${code(outcome.id)}).`);
          }
          return textResult(
            `Change saved: ${code(item.id)} will be updated (${Object.keys(patch).join(', ')}) the next time YapShelf syncs this folder (inbox entry ${code(outcome.id)}). ` +
              'The user sees the change in YapShelf.',
          );
        } catch (error) {
          await audit({ tool, outcome: 'refused', itemId: args.itemId });
          throw error;
        }
      }),
  );
}

/**
 * Checks references against the library and builds the item's content. A cited message and
 * passage travel as inbox fields and become a real anchor in YapShelf; a quote cited from a
 * whole conversation (no message) has no anchor, so it is kept in the content.
 */
function composeContent(lib: LoadedLibrary, input: SaveInput): string {
  const { view } = lib;
  const conversation = input.conversationId ? view.conversationsById.get(input.conversationId) : undefined;
  if (input.conversationId && !conversation) {
    throw new NotFoundError(`There is no saved conversation ${code(input.conversationId)}. Find one with search_conversations.`);
  }
  if (input.messageId && !conversation) throw new ModelValidationError('messageId needs conversationId as well.');
  const message = input.messageId ? conversation!.messages.find((m) => m.id === input.messageId) : undefined;
  if (input.messageId && !message) throw new NotFoundError(`There is no message ${code(input.messageId)} in that conversation.`);
  if (input.quote) {
    const haystack = message ? [message.content] : conversation ? conversation.messages.map((m) => m.content) : [];
    if (haystack.length > 0 && !haystack.some((t) => normalizeText(t).includes(normalizeText(input.quote!)))) {
      throw new ModelValidationError(`The quote does not appear in that ${message ? 'message' : 'conversation'}. Copy the passage exactly or leave quote out.`);
    }
  }
  const parts = [input.content.trim()];
  if (input.quote && !message) parts.push(blockquote(input.quote));
  return parts.join('\n\n');
}
