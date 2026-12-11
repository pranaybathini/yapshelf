import {
  cleanTitle,
  conversationId,
  toEpochMs,
  type Conversation,
  type Message,
  type Role,
} from '../schema';

/**
 * Parser for the ChatGPT data export (Settings > Data controls > Export data).
 * The export's conversations.json is an array of conversations. Each one stores its
 * messages as a tree in `mapping`; `current_node` is the leaf of the branch the user
 * last saw, so we walk from there back to the root to get the visible conversation.
 */

interface ExportNode {
  id?: string;
  parent?: string | null;
  children?: string[];
  message?: ExportMessage | null;
}

interface ExportMessage {
  id?: string;
  author?: { role?: string; name?: string | null };
  create_time?: number | null;
  content?: {
    content_type?: string;
    parts?: unknown[];
    text?: string;
    language?: string;
  };
  metadata?: {
    model_slug?: string;
    is_visually_hidden_from_conversation?: boolean;
    is_user_system_message?: boolean;
  };
  recipient?: string;
}

interface ExportConversation {
  id?: string;
  conversation_id?: string;
  title?: string | null;
  create_time?: number | null;
  update_time?: number | null;
  mapping?: Record<string, ExportNode>;
  current_node?: string | null;
}

/** Content types that are internal plumbing, not part of the visible chat. */
const SKIPPED_CONTENT = new Set([
  'thoughts',
  'reasoning_recap',
  'user_editable_context',
  'model_editable_context',
  'system_error',
  'tether_browsing_display',
  'tether_quote',
]);

export function looksLikeChatGptExport(data: unknown): boolean {
  if (!Array.isArray(data) || data.length === 0) return false;
  const first = data[0] as Record<string, unknown> | null;
  return !!first && typeof first === 'object' && 'mapping' in first && typeof first.mapping === 'object';
}

export interface ParseResult {
  conversations: Conversation[];
  skipped: number;
}

export function parseChatGptExport(data: unknown, savedAt = Date.now()): ParseResult {
  if (!Array.isArray(data)) throw new Error('This is not a ChatGPT export: expected a list of conversations.');
  const conversations: Conversation[] = [];
  let skipped = 0;
  for (const raw of data as ExportConversation[]) {
    const parsed = raw && typeof raw === 'object' ? parseConversation(raw, savedAt) : null;
    if (parsed) conversations.push(parsed);
    else skipped++;
  }
  return { conversations, skipped };
}

function parseConversation(raw: ExportConversation, savedAt: number): Conversation | null {
  const sourceId = raw.conversation_id ?? raw.id;
  const mapping = raw.mapping;
  if (typeof sourceId !== 'string' || !sourceId || !mapping || typeof mapping !== 'object') return null;

  const branch = visibleBranch(mapping, raw.current_node ?? undefined);
  const messages: Message[] = [];
  for (const node of branch) {
    const message = node.message ? toMessage(node.message, node.id) : null;
    if (message) messages.push(message);
  }
  if (messages.length === 0) return null;

  return {
    id: conversationId('chatgpt', sourceId),
    provider: 'chatgpt',
    sourceId,
    kind: 'conversation',
    title: cleanTitle(raw.title),
    url: `https://chatgpt.com/c/${encodeURIComponent(sourceId)}`,
    createdAt: toEpochMs(raw.create_time),
    updatedAt: toEpochMs(raw.update_time),
    savedAt,
    capturedVia: 'export',
    messages,
    schemaVersion: 1,
  };
}

/** Returns the nodes from the root to `leafId`, guarding against cycles and bad ids. */
export function visibleBranch(mapping: Record<string, ExportNode>, leafId: string | undefined): ExportNode[] {
  let leaf = leafId && mapping[leafId] ? leafId : undefined;
  if (!leaf) leaf = fallbackLeaf(mapping);
  const path: ExportNode[] = [];
  const seen = new Set<string>();
  let cursor: string | null | undefined = leaf;
  while (cursor && mapping[cursor] && !seen.has(cursor)) {
    seen.add(cursor);
    const node: ExportNode = mapping[cursor]!;
    path.push({ ...node, id: node.id ?? cursor });
    cursor = node.parent;
  }
  return path.reverse();
}

/** Without a current_node, follow the last child from the root (the newest branch). */
function fallbackLeaf(mapping: Record<string, ExportNode>): string | undefined {
  const root = Object.entries(mapping).find(([, n]) => !n.parent || !mapping[n.parent]);
  if (!root) return undefined;
  let id = root[0];
  const seen = new Set<string>();
  while (!seen.has(id)) {
    seen.add(id);
    const children = (mapping[id]?.children ?? []).filter((c) => mapping[c]);
    const next = children[children.length - 1];
    if (!next) break;
    id = next;
  }
  return id;
}

function toMessage(message: ExportMessage, nodeId: string | undefined): Message | null {
  const author = message.author?.role;
  if (message.metadata?.is_visually_hidden_from_conversation) return null;
  const contentType = message.content?.content_type ?? 'text';
  if (SKIPPED_CONTENT.has(contentType)) return null;

  let role: Role;
  if (author === 'user') role = 'user';
  else if (author === 'assistant') role = 'assistant';
  else if (author === 'system') {
    // Only custom instructions written by the user are worth keeping.
    if (!message.metadata?.is_user_system_message) return null;
    role = 'system';
  } else if (author === 'tool') role = 'tool';
  else return null;

  // Assistant messages addressed to a tool are the model calling that tool (for example
  // a browsing query); tool results are kept only when they carry readable text.
  if (role === 'assistant' && message.recipient && message.recipient !== 'all') return null;

  const content = renderContent(message.content, contentType);
  if (!content.trim()) return null;
  if (role === 'tool' && contentType !== 'execution_output') return null;

  const id = message.id ?? nodeId;
  if (!id) return null;
  return {
    id,
    role,
    content,
    createdAt: toEpochMs(message.create_time),
    model: role === 'assistant' ? message.metadata?.model_slug?.slice(0, 100) || undefined : undefined,
  };
}

function renderContent(content: ExportMessage['content'], contentType: string): string {
  if (!content) return '';
  if (contentType === 'code') {
    const lang = (content.language ?? '').replace(/[^\w+-]/g, '');
    return content.text ? fence(content.text, lang === 'unknown' ? '' : lang) : '';
  }
  if (contentType === 'execution_output') return content.text ? fence(content.text, '') : '';
  if (typeof content.text === 'string' && !content.parts) return content.text;
  const parts = Array.isArray(content.parts) ? content.parts : [];
  return parts
    .map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part === 'object') {
        const p = part as Record<string, unknown>;
        if (p.content_type === 'image_asset_pointer') return '*[image]*';
        if (p.content_type === 'audio_transcription' && typeof p.text === 'string') return p.text;
        if (typeof p.text === 'string') return p.text;
      }
      return '';
    })
    .filter((s) => s.trim())
    .join('\n\n');
}

export function fence(code: string, lang: string): string {
  const longest = Math.max(2, ...Array.from(code.matchAll(/`+/g), (m) => m[0].length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}${lang}\n${code.replace(/\n$/, '')}\n${ticks}`;
}
