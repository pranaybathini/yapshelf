import { z } from 'zod';
import { applyChange, changeSchemas, entryHead, type AiChange } from './ai-changes';
import type { Repository } from './db';
import { KNOWLEDGE_TYPES, LIMITS_V2, ModelValidationError } from './model';
import type { Backup } from './import/files';

/**
 * The local bridge between the extension and the MCP server.
 *
 * The extension is the source of truth. When the user turns on folder sync, it writes the
 * whole library to `yapshelf-library.json` (a v2 backup plus the ids of inbox entries it
 * has applied). The MCP server reads that file. When an AI client saves something through
 * MCP, the server appends an entry to `yapshelf-inbox.json`; on its next sync the extension
 * validates each entry and applies it. Knowledge becomes a *suggested* item (never auto-approved).
 * Links, tags, groups, projects, prompts and diagrams happen right away and can be taken back
 * (see `ai-changes.ts`). The id goes in `appliedInbox` so the server can drop it from the inbox.
 *
 * There is no network listener anywhere in this design.
 */
export const LIBRARY_FILE = 'yapshelf-library.json';
export const INBOX_FILE = 'yapshelf-inbox.json';
export const INBOX_FORMAT = 'yapshelf-inbox';

export interface LibraryFile extends Backup {
  /** Inbox entry ids the extension has applied. */
  appliedInbox: string[];
}

const id = entryHead.id;
const text = (max: number) => z.string().trim().min(1).max(max);

export const inboxEntrySchema = z.discriminatedUnion('op', [
  z.object({
    ...entryHead,
    op: z.literal('create_item'),
    item: z.object({
      type: z.enum(KNOWLEDGE_TYPES),
      title: text(LIMITS_V2.itemTitleLength).optional(),
      content: text(LIMITS_V2.itemContentLength),
      projectId: id.optional(),
      conversationId: z.string().min(3).max(260).optional(),
      /** With conversationId: the message the item comes from, so it gets a real anchor. */
      messageId: z.string().min(1).max(200).optional(),
      /** With messageId: the exact passage quoted from that message. */
      passage: z.string().max(LIMITS_V2.quoteLength).optional(),
      tags: z.array(text(LIMITS_V2.tagLength)).max(LIMITS_V2.tagsPerItem).optional(),
    }),
  }),
  z.object({
    ...entryHead,
    op: z.literal('update_item'),
    itemId: id,
    patch: z
      .object({
        title: text(LIMITS_V2.itemTitleLength).optional(),
        content: text(LIMITS_V2.itemContentLength).optional(),
        status: z.enum(['open', 'done']).optional(),
        tags: z.array(text(LIMITS_V2.tagLength)).max(LIMITS_V2.tagsPerItem).optional(),
      })
      .refine((p) => Object.keys(p).length > 0, 'Nothing to update'),
  }),
  z.object({
    ...entryHead,
    op: z.literal('create_project'),
    project: z.object({ name: text(LIMITS_V2.nameLength), description: z.string().max(LIMITS_V2.descriptionLength).optional() }),
  }),
  ...changeSchemas,
]);
export type InboxEntry = z.infer<typeof inboxEntrySchema>;

export const inboxFileSchema = z.object({
  format: z.literal(INBOX_FORMAT),
  version: z.literal(1),
  entries: z.array(z.unknown()).max(10_000),
});
export type InboxFile = { format: typeof INBOX_FORMAT; version: 1; entries: InboxEntry[] };

export function emptyInbox(): InboxFile {
  return { format: INBOX_FORMAT, version: 1, entries: [] };
}

export interface ApplyResult {
  applied: string[];
  /** Entries that were invalid or pointed at something that no longer exists. */
  rejected: { id?: string; reason: string }[];
  /** What was arranged right away, in order. Suggestions are not in here: they wait for review. */
  changes: AiChange[];
}

/**
 * Applies inbox entries to the library. Knowledge written this way is marked as coming
 * from MCP and starts as `suggested`. Edits by MCP may only touch items MCP created, so an
 * AI client can never rewrite what the user wrote or approved.
 */
export async function applyInbox(repo: Repository, raw: unknown, alreadyApplied: ReadonlySet<string>): Promise<ApplyResult> {
  const parsed = inboxFileSchema.safeParse(raw);
  if (!parsed.success) return { applied: [], rejected: [{ reason: 'The inbox file is not valid.' }], changes: [] };
  const result: ApplyResult = { applied: [], rejected: [], changes: [] };
  for (const rawEntry of parsed.data.entries) {
    const e = inboxEntrySchema.safeParse(rawEntry);
    if (!e.success) {
      result.rejected.push({ id: (rawEntry as { id?: string })?.id, reason: 'Invalid entry' });
      continue;
    }
    const entry = e.data;
    if (alreadyApplied.has(entry.id)) continue;
    const changed = (done: Pick<AiChange, 'text' | 'undo'> | undefined) => {
      if (done) result.changes.push({ id: entry.id, at: repo.now(), ...(entry.client ? { client: entry.client } : {}), ...done });
    };
    try {
      switch (entry.op) {
        case 'create_item':
          await repo.createItem(
            {
              ...entry.item,
              origin: 'mcp',
              review: 'suggested',
              extractor: { kind: 'mcp', name: entry.client ?? 'mcp-client', version: '1' },
            },
            'mcp',
          );
          break;
        case 'update_item': {
          const item = await repo.getItem(entry.itemId);
          if (!item) throw new ModelValidationError('Item not found');
          if (item.origin !== 'mcp') throw new ModelValidationError('MCP may only edit items it created');
          // A change to what the item says sends it back for review, so an AI client can never
          // silently edit something the user approved.
          const changesText = entry.patch.title !== undefined || entry.patch.content !== undefined || entry.patch.tags !== undefined;
          await repo.updateItem(entry.itemId, changesText ? { ...entry.patch, review: 'suggested' } : entry.patch, 'mcp');
          break;
        }
        case 'create_project': {
          const { id: projectId, name } = await repo.createProject(entry.project, 'mcp');
          changed({ text: `Made the project “${name}”`, undo: { kind: 'project', id: projectId } });
          break;
        }
        default:
          changed(await applyChange(repo, entry));
      }
      result.applied.push(entry.id);
    } catch (error) {
      result.rejected.push({ id: entry.id, reason: error instanceof Error ? error.message : 'Failed' });
      // A rejected entry is still "handled": list it so the server drops it instead of retrying forever.
      result.applied.push(entry.id);
    }
  }
  return result;
}
