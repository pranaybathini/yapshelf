import { z } from 'zod';
import { HIGHLIGHT_TYPES, ITEM_STATUSES, KNOWLEDGE_TYPES, LIMITS_V2, type KnowledgeItem, type MemoryRevision, type Project } from '@yapshelf/core/model';
import { providerForUrl } from '@yapshelf/core/hosts';
import type { CapturedImage } from '@yapshelf/core/images';
import type { Conversation, Provider } from '@yapshelf/core/schema';
import type { Notice } from './notice';
import { QUOTE_LIMIT, TARGET_TEXT_LIMIT } from '../adapters/locate';

/*
 * Messages between the parts of the extension. Every request the background worker
 * receives is checked twice: who sent it (classifySender) and what it says (zod). Only
 * extension pages may use the page requests; content scripts can save highlights and request prompt launcher data.
 */

// ---------------------------------------------------------------- worker -> content script

/** Messages the background worker sends to the content script. */
export type ContentRequest =
  | { type: 'tk:probe' }
  | { type: 'tk:capture'; automaticId?: string }
  /** The pictures behind these links of the open chat, for an automatic save. */
  | { type: 'tk:pictures'; automaticId: string; urls: string[] }
  | { type: 'tk:selection' }
  /** An outline of the page's structure, with no text, for a bug report. */
  | { type: 'ys:layout' }
  /** The message under the selection, or the message last right-clicked. */
  | { type: 'ys:target'; mode: 'selection' | 'clicked' }
  /** Open the inline highlight panel for the current selection, focused (keyboard command). */
  | { type: 'ys:show-highlighter' }
  /** Show a short note on the page: how a save started from it went. */
  | { type: 'ys:notice'; notice: Notice };

export type ProbeResponse = { provider: Provider; conversationId: string | null; title: string } | null;

/** Pictures the page could read. The others stay links. */
export type PicturesResponse = { images: CapturedImage[] };

export type CaptureResponse =
  | { ok: true; conversation: Conversation; complete?: boolean; warnings?: string[]; images?: CapturedImage[]; imagesFailed?: number }
  | { ok: false; error: string; code?: string };

export type LayoutResponse = { ok: true; report: string } | { ok: false };

export type SelectionResponse = { ok: true; markdown: string; title: string; url: string } | { ok: false };

export const pageTargetSchema = z.object({
  index: z.number().int().min(0).max(20_000),
  role: z.enum(['user', 'assistant']),
  domMessageId: z.string().min(1).max(200).optional(),
  text: z.string().max(TARGET_TEXT_LIMIT),
  quote: z.string().trim().min(1).max(QUOTE_LIMIT).optional(),
});
export type PageTargetInput = z.infer<typeof pageTargetSchema>;

export type TargetResponse = { ok: true; target: PageTargetInput } | { ok: false; error: string };

/** What the worker accepts about a capture's completeness from a content script. */
export const captureWarningsSchema = z.array(z.string().min(1).max(400)).max(5);

// ---------------------------------------------------------------- extension pages -> worker

const id = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Invalid id');
const conversationRef = z.string().min(3).max(260);
const tabId = z.number().int().nonnegative();
const name = z.string().trim().min(1, 'Name the project').max(LIMITS_V2.nameLength);
const comment = z.string().trim().max(LIMITS_V2.commentLength);
const highlightType = z.enum(HIGHLIGHT_TYPES);

export const itemPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(LIMITS_V2.itemTitleLength).optional(),
    content: z.string().max(LIMITS_V2.itemContentLength).optional(),
    /** An empty comment removes it. */
    comment: comment.optional(),
    type: z.enum(KNOWLEDGE_TYPES).optional(),
    status: z.enum(ITEM_STATUSES).optional(),
    tags: z.array(z.string().trim().min(1).max(LIMITS_V2.tagLength)).max(LIMITS_V2.tagsPerItem).optional(),
    /** null detaches the item from its project. */
    projectId: id.nullable().optional(),
  })
  .strict()
  .refine((p) => Object.keys(p).length > 0, 'Nothing to update');

export const pageRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('tk:probe-tab'), tabId }),
  z.object({ type: z.literal('tk:save-tab'), tabId }),
  /** Saves the text selected on the page as a clip, for when reading the whole chat fails. */
  z.object({ type: z.literal('ys:clip-tab'), tabId }),
  z.object({ type: z.literal('ys:layout-report'), tabId }),
  z.object({ type: z.literal('ys:projects-list'), includeArchived: z.boolean().optional() }),
  z.object({
    type: z.literal('ys:project-create'),
    name,
    description: z.string().trim().max(LIMITS_V2.descriptionLength).optional(),
  }),
  z.object({ type: z.literal('ys:project-rename'), projectId: id, name }),
  z.object({ type: z.literal('ys:project-archive'), projectId: id, archived: z.boolean() }),
  /** keepKnowledge: true keeps the project's highlights and knowledge, detached from it. */
  z.object({ type: z.literal('ys:project-delete'), projectId: id, keepKnowledge: z.boolean() }),
  z.object({ type: z.literal('ys:project-assign'), projectId: id, conversationIds: z.array(conversationRef).min(1).max(1_000) }),
  z.object({ type: z.literal('ys:project-unassign'), projectId: id, conversationIds: z.array(conversationRef).min(1).max(1_000) }),
  z.object({ type: z.literal('ys:conversation-state'), conversationId: conversationRef }),
  z.object({
    type: z.literal('ys:highlight-create'),
    conversationId: conversationRef,
    messageId: z.string().min(1).max(200),
    highlightType,
    /** Omit to highlight the whole message. */
    passage: z.string().trim().min(1).max(LIMITS_V2.quoteLength).optional(),
    comment: comment.optional(),
    projectId: id.optional(),
  }),
  z.object({ type: z.literal('ys:items-list'), conversationId: conversationRef, includeSuperseded: z.boolean().optional() }),
  z.object({ type: z.literal('ys:item-update'), itemId: id, patch: itemPatchSchema }),
  z.object({ type: z.literal('ys:item-delete'), itemId: id }),
  z.object({ type: z.literal('ys:decision-supersede'), oldId: id, replacementId: id }),
  z.object({ type: z.literal('ys:memory-get'), projectId: id }),
  z.object({
    type: z.literal('ys:memory-set'),
    projectId: id,
    content: z.string().max(LIMITS_V2.memoryLength),
    note: z.string().trim().max(500).optional(),
  }),
]);
export type PageRequest = z.infer<typeof pageRequestSchema>;

// ---------------------------------------------------------------- content script -> worker

export const contentToWorkerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ys:highlight-from-page'),
    highlightType,
    comment: comment.optional(),
    target: pageTargetSchema,
  }),
]);
export type ContentToWorker = z.infer<typeof contentToWorkerSchema>;

// ---------------------------------------------------------------- responses

export type Failure = { ok: false; error: string };
export type Result<T extends object = object> = ({ ok: true } & T) | Failure;

export type ProbeTabResponse =
  | { ok: true; provider: Provider; conversationId: string | null; title: string }
  | { ok: false; reason: 'unsupported' | 'reload' };

export type SaveTabResponse =
  | {
      ok: true;
      id: string;
      title: string;
      messageCount: number;
      status: 'added' | 'updated' | 'unchanged';
      /** False when the page showed signs that messages are missing from this capture. */
      complete: boolean;
      warnings: string[];
      /** Set when some pictures in the chat could not be kept. The text is complete either way. */
      imageNote?: string;
      requestImageRetry?: boolean;
      receipt?: import('@yapshelf/core/recovery').Receipt;
      review?:boolean;
    }
  | Failure;

export interface ProjectSummary extends Project {
  conversationCount: number;
}

export interface ConversationState {
  saved: boolean;
  projectIds: string[];
  /** Items made by highlighting a message or passage. */
  highlightCount: number;
  /** All knowledge items from this conversation, highlights included. */
  itemCount: number;
  messageCount: number;
  /** When the chat was last saved. Missing when it is not saved. */
  savedAt?: number;
  /** Web pictures of the saved chat that are not stored on this device. */
  missingPictures: number;
}

export type HighlightResponse = Result<{ item: KnowledgeItem; duplicate: boolean }>;

export type HighlightFromPageResponse = Result<{
  item: KnowledgeItem;
  duplicate: boolean;
  conversationId: string;
  complete: boolean;
  warnings: string[];
}>;

export interface ResponseMap {
  'tk:probe-tab': ProbeTabResponse;
  'tk:save-tab': SaveTabResponse;
  'ys:clip-tab': SaveTabResponse;
  'ys:layout-report': Result<{ report: string }>;
  'ys:projects-list': Result<{ projects: ProjectSummary[] }>;
  'ys:project-create': Result<{ project: Project }>;
  'ys:project-rename': Result<{ project: Project }>;
  'ys:project-archive': Result<{ project: Project }>;
  'ys:project-delete': Result;
  'ys:project-assign': Result<{ assigned: number }>;
  'ys:project-unassign': Result;
  'ys:conversation-state': Result<ConversationState>;
  'ys:highlight-create': HighlightResponse;
  'ys:items-list': Result<{ items: KnowledgeItem[] }>;
  'ys:item-update': Result<{ item: KnowledgeItem }>;
  'ys:item-delete': Result;
  'ys:decision-supersede': Result;
  'ys:memory-get': Result<{ memory: string; revisions: MemoryRevision[] }>;
  'ys:memory-set': Result<{ revision: MemoryRevision }>;
  'ys:highlight-from-page': HighlightFromPageResponse;
}

export type ResponseFor<R extends { type: keyof ResponseMap }> = ResponseMap[R['type']];

// ---------------------------------------------------------------- senders

export type SenderKind = 'extension-page' | 'content-script';

export interface SenderInfo {
  id?: string;
  url?: string;
  frameId?: number;
  tab?: { id?: number };
}

/**
 * Who sent a runtime message. Extension pages (popup, library) are identified by their
 * chrome-extension:// URL. A content script is identified by the web page it runs in,
 * which must be the top frame of a tab on a supported https site. Anything else,
 * including other extensions and web pages, is refused.
 */
export function classifySender(sender: SenderInfo, runtimeId: string, extensionOrigin: string): SenderKind | null {
  if (!sender || sender.id !== runtimeId || typeof sender.url !== 'string') return null;
  if (sender.url.startsWith(extensionOrigin)) return 'extension-page';
  if (sender.tab?.id === undefined || sender.frameId !== 0) return null;
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return null;
  }
  return providerForUrl(url) ? 'content-script' : null;
}

const launcher = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ys:prompt-menu') }).strict(),
  z.object({ type: z.literal('ys:prompt-used'), id }).strict(),
]);

export type ParsedRequest =
  | { kind: 'auto-save'; tabId: number; request: {type:'ys:auto-save';sourceId: string} }
  | { kind: 'launcher'; request: z.infer<typeof launcher> }
  | { kind: 'extension-page'; request: PageRequest }
  | { kind: 'content-script'; tabId: number; request: ContentToWorker };

/** Validates a runtime message for its sender. Returns null for anything not allowed. */
export function parseRequest(message: unknown, sender: SenderInfo, runtimeId: string, extensionOrigin: string): ParsedRequest | null {
  const kind = classifySender(sender, runtimeId, extensionOrigin);
  if (kind === 'extension-page') {
    const parsed = pageRequestSchema.safeParse(message);
    return parsed.success ? { kind, request: parsed.data } : null;
  }
  if (kind === 'content-script') {
    const auto = z.object({type:z.literal('ys:auto-save'),sourceId:z.string().min(1).max(200)}).strict().safeParse(message);
    if (auto.success) return {kind:'auto-save',tabId:sender.tab!.id!,request:auto.data};
    const menu = launcher.safeParse(message);
    if (menu.success) return { kind: 'launcher', request: menu.data };
    const parsed = contentToWorkerSchema.safeParse(message);
    return parsed.success ? { kind, tabId: sender.tab!.id!, request: parsed.data } : null;
  }
  return null;
}
