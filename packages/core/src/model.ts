import { z } from 'zod';
import { PROVIDERS } from './schema';

/**
 * YapShelf's organising model, layered on top of saved conversations (see schema.ts).
 *
 * Design notes (see docs/architecture/data-model.md for the full rationale):
 * - Highlights and extracted knowledge are ONE entity, `KnowledgeItem`. A highlight is a
 *   knowledge item that the user made from a message or passage (`origin: 'highlight'`)
 *   and carries an `anchor`. One table means decision history, search, context packages
 *   and MCP all treat a highlighted decision and an extracted decision the same way.
 * - Every item keeps provenance: which conversation and message it came from, which
 *   extractor (and version) made it, and whether the user approved it.
 * - Nothing is overwritten silently: decisions are superseded (both ends linked), project
 *   memory keeps revisions, and items whose source message disappears are kept and
 *   marked `sourceStatus: 'unavailable'`.
 */

export const MODEL_VERSION = 6 as const;

export const KNOWLEDGE_TYPES = [
  'decision',
  'idea',
  'question',
  'note',
  'learning',
  'solution',
  'task',
  'reference',
] as const;
export type KnowledgeType = (typeof KNOWLEDGE_TYPES)[number];

/** The four types the extension offers as one-click highlights. */
export const HIGHLIGHT_TYPES = ['decision', 'idea', 'question', 'note'] as const satisfies readonly KnowledgeType[];
export type HighlightType = (typeof HIGHLIGHT_TYPES)[number];

export const KNOWLEDGE_LABELS: Record<KnowledgeType, string> = {
  decision: 'Decision',
  idea: 'Idea',
  question: 'Question',
  note: 'Note',
  learning: 'Learning',
  solution: 'Solution',
  task: 'Task',
  reference: 'Reference',
};

/** Who created an item. `mcp` means an AI client wrote it through the MCP server. */
export const ORIGINS = ['user', 'highlight', 'extractor', 'mcp', 'import'] as const;
export type Origin = (typeof ORIGINS)[number];

/** Review state. Extracted and MCP-written items start as `suggested` until the user approves. */
export const REVIEW_STATES = ['suggested', 'approved', 'rejected'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export const ITEM_STATUSES = ['open', 'done'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const LIMITS_V2 = {
  nameLength: 120,
  descriptionLength: 2_000,
  itemTitleLength: 200,
  /** What an extractor or an AI app may put in one item. */
  itemContentLength: 20_000,
  /** What a person may write in one. */
  noteContentLength: 200_000,
  quoteLength: 20_000,
  commentLength: 5_000,
  memoryLength: 100_000,
  tagLength: 40,
  tagsPerItem: 20,
  tagsPerConversation: 30,
  noteLength: 20_000,
  bookmarksPerConversation: 200,
  bookmarkLabelLength: 120,
  linksPerConversation: 200,
  groupNameLength: 60,
} as const;

const ts = z.number().int().nonnegative();
const uuidLike = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Invalid id');
const conversationRef = z.string().min(3).max(260);

export const projectSchema = z.object({
  id: uuidLike,
  name: z.string().trim().min(1, 'Name the project').max(LIMITS_V2.nameLength),
  description: z.string().max(LIMITS_V2.descriptionLength).optional(),
  /** Project memory: a living Markdown summary. Every change is kept in memoryRevisions. */
  memory: z.string().max(LIMITS_V2.memoryLength).optional(),
  color: z.enum(['ink', 'moss', 'clay', 'sky', 'plum', 'sand']).optional(),
  /** Nests this project under another. Absent for a top-level project. */
  parentId: uuidLike.optional(),
  archivedAt: ts.optional(),
  createdAt: ts,
  updatedAt: ts,
});
export type Project = z.infer<typeof projectSchema>;

/**
 * What the user keeps ABOUT a conversation: star, archive, tags, a private note, bookmarks, links and a group.
 * It lives in its own table, keyed by conversation id, so saving or re-importing a conversation
 * never overwrites it. A row with nothing in it is deleted.
 */
export const bookmarkSchema = z.object({
  id: uuidLike,
  messageId: z.string().min(1).max(200),
  label: z.string().trim().max(LIMITS_V2.bookmarkLabelLength).optional(),
  createdAt: ts,
});
export type Bookmark = z.infer<typeof bookmarkSchema>;

export const conversationMetaSchema = z.object({
  conversationId: conversationRef,
  favoritedAt: ts.optional(),
  archivedAt: ts.optional(),
  tags: z.array(z.string().trim().min(1).max(LIMITS_V2.tagLength)).max(LIMITS_V2.tagsPerConversation).optional(),
  note: z.string().max(LIMITS_V2.noteLength).optional(),
  bookmarks: z.array(bookmarkSchema).max(LIMITS_V2.bookmarksPerConversation).optional(),
  /** Conversations linked to this one by hand. A link is kept on one of the two and counts for both. */
  links: z.array(conversationRef).max(LIMITS_V2.linksPerConversation).optional(),
  /** The group on the graph this conversation was put in by hand. */
  group: z.string().trim().min(1, 'Name the group').max(LIMITS_V2.groupNameLength).optional(),
  updatedAt: ts,
});
export type ConversationMeta = z.infer<typeof conversationMetaSchema>;

/** True when a meta row holds nothing worth keeping. */
export function isMetaEmpty(m: Omit<ConversationMeta, 'updatedAt' | 'conversationId'>): boolean {
  return m.favoritedAt === undefined && m.archivedAt === undefined && !m.tags?.length && !m.note?.trim() && !m.bookmarks?.length && !m.links?.length && !m.group;
}

/** Case-insensitive, trimmed, de-duplicated tags, keeping the first spelling. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/^#/, '').replace(/\s+/g, ' ').slice(0, LIMITS_V2.tagLength);
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.slice(0, LIMITS_V2.tagsPerConversation);
}

/**
 * A smart folder is a saved view of the library: the filters you had set, kept under a name. It
 * holds no conversations itself, so what it shows is always up to date.
 */
export const folderFilterSchema = z.object({
  text: z.string().max(200).optional(),
  provider: z.enum([...PROVIDERS, 'clips']).optional(),
  /** A project id, or `none` for conversations that are in no project. */
  projectId: z.string().min(1).max(64).optional(),
  tag: z.string().trim().min(1).max(LIMITS_V2.tagLength).optional(),
  favorites: z.boolean().optional(),
  withHighlights: z.boolean().optional(),
  archived: z.boolean().optional(),
});
export type FolderFilter = z.infer<typeof folderFilterSchema>;

export const smartFolderSchema = z.object({
  id: uuidLike,
  name: z.string().trim().min(1, 'Name the folder').max(LIMITS_V2.nameLength),
  filter: folderFilterSchema,
  createdAt: ts,
  updatedAt: ts,
});
export type SmartFolder = z.infer<typeof smartFolderSchema>;

/**
 * A reusable prompt. Placeholders written as {{name}} become fields to fill in before copying.
 * `source` remembers the conversation message it was saved from, when there was one.
 */
export const PROMPT_LIMITS = { title: 120, body: 50_000, tags: 20, tagLength: 40 } as const;

export const promptSchema = z.object({
  id: uuidLike,
  title: z.string().trim().min(1, 'Name the prompt').max(PROMPT_LIMITS.title),
  body: z.string().trim().min(1, 'Write the prompt').max(PROMPT_LIMITS.body),
  tags: z.array(z.string().trim().min(1).max(PROMPT_LIMITS.tagLength)).max(PROMPT_LIMITS.tags).optional(),
  favoritedAt: ts.optional(),
  usedCount: ts,
  lastUsedAt: ts.optional(),
  source: z.object({ conversationId: conversationRef, messageId: z.string().min(1).max(200) }).optional(),
  createdAt: ts,
  updatedAt: ts,
});
export type Prompt = z.infer<typeof promptSchema>;

const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_ -]{0,39}?)\s*\}\}/g;

/** The placeholder names in a prompt, in the order they first appear. */
export function promptVariables(body: string): string[] {
  const seen = new Set<string>();
  for (const m of body.matchAll(PLACEHOLDER)) seen.add(m[1]!.trim());
  return [...seen];
}

/** Replaces each {{name}} with its value. A name with no value is left as written, so nothing silently disappears. */
export function fillPrompt(body: string, values: Readonly<Record<string, string>>): string {
  return body.replace(PLACEHOLDER, (all, name: string) => {
    const v = values[name.trim()];
    return v !== undefined && v !== '' ? v : all;
  });
}

export const projectConversationSchema = z.object({
  projectId: uuidLike,
  conversationId: conversationRef,
  addedAt: ts,
});
export type ProjectConversation = z.infer<typeof projectConversationSchema>;

/** Where an item points inside a conversation. */
export const anchorSchema = z.object({
  /** `message` = the whole message, `passage` = a selected part of it. */
  scope: z.enum(['message', 'passage']),
  messageId: z.string().min(1).max(200).optional(),
  quote: z.string().max(LIMITS_V2.quoteLength),
  quoteHash: z.string().min(1).max(32),
  /** `unavailable` when the source message could not be found after a re-save or re-import. */
  sourceStatus: z.enum(['ok', 'unavailable']),
});
export type Anchor = z.infer<typeof anchorSchema>;

export const extractorSchema = z.object({
  kind: z.enum(['manual', 'rules', 'llm', 'mcp']),
  name: z.string().min(1).max(80),
  version: z.string().min(1).max(40),
  provider: z.string().max(60).optional(),
  model: z.string().max(100).optional(),
});
export type ExtractorInfo = z.infer<typeof extractorSchema>;

export const knowledgeItemSchema = z.object({
  id: uuidLike,
  type: z.enum(KNOWLEDGE_TYPES),
  title: z.string().trim().min(1).max(LIMITS_V2.itemTitleLength),
  /** Markdown. For highlights this is the quote; for notes the user's text. */
  content: z.string().max(LIMITS_V2.noteContentLength, 'This is too long for one note. Split it in two.'),
  comment: z.string().max(LIMITS_V2.commentLength).optional(),
  projectId: uuidLike.optional(),
  /** Flattened for indexing; mirrors the conversation this item came from. */
  conversationId: conversationRef.optional(),
  anchor: anchorSchema.optional(),
  origin: z.enum(ORIGINS),
  extractor: extractorSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
  review: z.enum(REVIEW_STATES),
  status: z.enum(ITEM_STATUSES).optional(),
  tags: z.array(z.string().trim().min(1).max(LIMITS_V2.tagLength)).max(LIMITS_V2.tagsPerItem).optional(),
  /** Stable hash of type + normalized content + source, used to avoid duplicate extraction. */
  contentHash: z.string().min(1).max(32),
  /** Decision history: the item that replaced this one, and the one this replaced. */
  supersededBy: uuidLike.optional(),
  supersedes: uuidLike.optional(),
  createdAt: ts,
  updatedAt: ts,
});
export type KnowledgeItem = z.infer<typeof knowledgeItemSchema>;

export const memoryRevisionSchema = z.object({
  id: uuidLike,
  projectId: uuidLike,
  content: z.string().max(LIMITS_V2.memoryLength),
  author: z.enum(ORIGINS),
  note: z.string().max(500).optional(),
  createdAt: ts,
});
export type MemoryRevision = z.infer<typeof memoryRevisionSchema>;

export const ACTIVITY_KINDS = [
  'conversation.saved',
  'conversation.deleted',
  'project.created',
  'project.updated',
  'project.archived',
  'project.deleted',
  'project.memory',
  'item.created',
  'item.updated',
  'item.deleted',
  'item.superseded',
  'import.completed',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const activitySchema = z.object({
  id: uuidLike,
  at: ts,
  kind: z.enum(ACTIVITY_KINDS),
  actor: z.enum(ORIGINS),
  projectId: uuidLike.optional(),
  entityId: z.string().max(260).optional(),
  summary: z.string().max(300),
});
export type Activity = z.infer<typeof activitySchema>;

/** Plain-text normalization used for quote matching and duplicate detection. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[*_`~>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * 64-bit FNV-1a as 16 hex chars. Not cryptographic: it identifies duplicates and quotes,
 * it never protects anything.
 */
export function stableHash(text: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, '0');
}

export function quoteHash(quote: string): string {
  return stableHash(normalizeText(quote));
}

export function itemContentHash(type: KnowledgeType, content: string, conversationId?: string): string {
  return stableHash(`${type}\u0000${normalizeText(content)}\u0000${conversationId ?? ''}`);
}

export function newId(): string {
  return crypto.randomUUID();
}

/** A short title from free text: first sentence or line, trimmed. */
export function deriveTitle(text: string, max = 90): string {
  const line =
    text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*_`]/g, '')
      .split(/\n|(?<=[.!?])\s/)
      .map((s) => s.trim())
      .find((s) => s.length > 0) ?? '';
  const t = line.replace(/\s+/g, ' ');
  if (!t) return 'Untitled';
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export class ModelValidationError extends Error {
  override name = 'ModelValidationError';
}

export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown, what: string): T {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const first = r.error.issues[0];
  throw new ModelValidationError(
    `${what} is not valid${first ? ` (${first.path.join('.') || what}: ${first.message})` : ''}.`,
  );
}
