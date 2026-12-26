import { cleanTitle, conversationId, toEpochMs, type Conversation, type Message } from '../schema';
import { fence } from './chatgpt';

/**
 * Parser for Claude conversation data: the official export (Settings > Privacy >
 * Export data) and the JSON claude.ai loads for one open conversation. Both use
 * `chat_messages` with `sender` "human" or "assistant", and text in `text` and/or
 * a `content` array of typed blocks.
 */

export interface ClaudeContentBlock {
  type?: string;
  text?: string;
  name?: string;
  input?: unknown;
  content?: unknown;
}

export interface ClaudeMessage {
  uuid?: string;
  sender?: string;
  text?: string;
  content?: ClaudeContentBlock[];
  created_at?: string;
  parent_message_uuid?: string;
  index?: number;
  attachments?: { file_name?: string; extracted_content?: string }[];
  files?: { file_name?: string; file_kind?: string; preview_url?: string }[];
}

export interface ClaudeConversation {
  uuid?: string;
  name?: string | null;
  created_at?: string;
  updated_at?: string;
  current_leaf_message_uuid?: string | null;
  chat_messages?: ClaudeMessage[];
  model?: string | null;
}

export function looksLikeClaudeExport(data: unknown): boolean {
  if (!Array.isArray(data) || data.length === 0) return false;
  const first = data[0] as Record<string, unknown> | null;
  return !!first && typeof first === 'object' && 'chat_messages' in first && 'uuid' in first;
}

export function parseClaudeExport(
  data: unknown,
  savedAt = Date.now(),
): { conversations: Conversation[]; skipped: number } {
  if (!Array.isArray(data)) throw new Error('This is not a Claude export: expected a list of conversations.');
  const conversations: Conversation[] = [];
  let skipped = 0;
  for (const raw of data as ClaudeConversation[]) {
    const parsed = raw && typeof raw === 'object' ? claudeConversationToModel(raw, savedAt, 'export') : null;
    if (parsed) conversations.push(parsed);
    else skipped++;
  }
  return { conversations, skipped };
}

export function claudeConversationToModel(
  raw: ClaudeConversation,
  savedAt: number,
  capturedVia: 'export' | 'page-data',
): Conversation | null {
  const sourceId = raw.uuid;
  if (typeof sourceId !== 'string' || !sourceId || !Array.isArray(raw.chat_messages)) return null;
  const ordered = currentBranch(raw.chat_messages, raw.current_leaf_message_uuid ?? undefined);
  const messages: Message[] = [];
  for (const m of ordered) {
    const message = toMessage(m, raw.model ?? undefined);
    if (message) messages.push(message);
  }
  if (messages.length === 0) return null;
  return {
    id: conversationId('claude', sourceId),
    provider: 'claude',
    sourceId,
    kind: 'conversation',
    title: cleanTitle(raw.name),
    url: `https://claude.ai/chat/${encodeURIComponent(sourceId)}`,
    createdAt: toEpochMs(raw.created_at),
    updatedAt: toEpochMs(raw.updated_at),
    savedAt,
    capturedVia,
    messages,
    schemaVersion: 1,
  };
}

/**
 * When the data includes the whole message tree (edits and retries), keep only the
 * branch ending at `leafId`. Otherwise keep the given order, sorted by `index` when present.
 */
export function currentBranch(messages: ClaudeMessage[], leafId: string | undefined): ClaudeMessage[] {
  const byId = new Map<string, ClaudeMessage>();
  for (const m of messages) if (m?.uuid) byId.set(m.uuid, m);
  if (leafId && byId.has(leafId) && messages.some((m) => m?.parent_message_uuid)) {
    const path: ClaudeMessage[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined = leafId;
    while (cursor && byId.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      const m: ClaudeMessage = byId.get(cursor)!;
      path.push(m);
      cursor = m.parent_message_uuid;
    }
    return path.reverse();
  }
  const list = messages.filter((m) => m && typeof m === 'object');
  if (list.every((m) => typeof m.index === 'number')) {
    return [...list].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  }
  return list;
}

function toMessage(m: ClaudeMessage, conversationModel: string | undefined): Message | null {
  const role = m.sender === 'human' ? 'user' : m.sender === 'assistant' ? 'assistant' : null;
  if (!role || !m.uuid) return null;
  const content = renderClaudeContent(m);
  if (!content.trim()) return null;
  return {
    id: m.uuid,
    role,
    content,
    createdAt: toEpochMs(m.created_at),
    model: role === 'assistant' && conversationModel ? conversationModel.slice(0, 100) : undefined,
  };
}

export function renderClaudeContent(m: ClaudeMessage): string {
  const pieces: string[] = [];
  if (Array.isArray(m.content) && m.content.length > 0) {
    for (const block of m.content) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'text' && typeof block.text === 'string') pieces.push(block.text);
      else if (block.type === 'tool_use' && block.name === 'artifacts') {
        const input = (block.input ?? {}) as Record<string, unknown>;
        const title = typeof input.title === 'string' ? input.title : 'Artifact';
        const body = typeof input.content === 'string' ? input.content : '';
        const lang = typeof input.language === 'string' ? input.language.replace(/[^\w+-]/g, '') : '';
        if (body) pieces.push(`**${title}**\n\n${fence(body, lang)}`);
      }
      // Thinking blocks, tool calls and tool results are internal and left out.
    }
  }
  if (!pieces.some(p=>p.trim()) && typeof m.text === 'string') {
    pieces.push(m.text);
  }
  const files = [...(m.attachments ?? []), ...(m.files ?? [])]
    .map((f) => f?.file_name)
    .filter((n): n is string => typeof n === 'string' && n.length > 0);
  if (files.length > 0) pieces.push(`*Attached: ${[...new Set(files)].join(', ')}*`);
  return pieces.filter((p) => p.trim()).join('\n\n');
}
