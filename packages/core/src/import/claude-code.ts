import { cleanTitle, conversationId, toEpochMs, type Conversation, type Message } from '../schema';

/**
 * Parser for Claude Code session files: the `.jsonl` files Claude Code keeps under
 * `~/.claude/projects/<folder>/`. Each line is one JSON event. Only what was said is kept:
 * the person's messages and the assistant's text. Tool calls, tool output, thinking and
 * housekeeping events are left out, and the count of left-out tool calls is not stored.
 */

interface Block {
  type?: string;
  text?: string;
}
interface Event {
  type?: string;
  uuid?: string;
  sessionId?: string;
  timestamp?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  summary?: string;
  message?: { role?: string; model?: string; content?: string | Block[] };
}

/** Lines the CLI writes for slash commands and local output; they are not part of the conversation. */
const NOISE = /^\s*<(command-name|command-message|command-args|local-command-stdout|local-command-caveat|system-reminder)\b/;

export function looksLikeClaudeCodeSession(text: string): boolean {
  const first = text.trimStart().split('\n', 6);
  let sawEvent = false;
  for (const line of first) {
    const t = line.trim();
    if (!t) continue;
    try {
      const e = JSON.parse(t) as Event;
      if (e && typeof e === 'object' && ('sessionId' in e || e.type === 'summary' || (e.type === 'user' && 'message' in e))) sawEvent = true;
    } catch {
      return false;
    }
  }
  return sawEvent;
}

function textOf(content: string | Block[] | undefined): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text!)
    .join('\n\n');
}

export function parseClaudeCodeSession(text: string, savedAt = Date.now()): { conversations: Conversation[]; skipped: number } {
  const messages: Message[] = [];
  let sessionId = '';
  let summary = '';
  let skipped = 0;
  let first: number | undefined;
  let last: number | undefined;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    let e: Event;
    try {
      e = JSON.parse(t) as Event;
    } catch {
      skipped++;
      continue;
    }
    if (!e || typeof e !== 'object') continue;
    if (e.type === 'summary' && typeof e.summary === 'string' && !summary) summary = e.summary;
    if (!sessionId && typeof e.sessionId === 'string') sessionId = e.sessionId;
    if ((e.type !== 'user' && e.type !== 'assistant') || e.isMeta || e.isSidechain) continue;
    const content = textOf(e.message?.content).trim();
    if (!content || NOISE.test(content)) continue;
    const at = toEpochMs(e.timestamp);
    if (at !== undefined) {
      first ??= at;
      last = at;
    }
    messages.push({
      id: e.uuid ?? `message-${messages.length + 1}`,
      role: e.type,
      content,
      createdAt: at,
      model: e.type === 'assistant' ? e.message?.model?.slice(0, 100) : undefined,
    });
  }
  if (!messages.length || !sessionId) return { conversations: [], skipped: skipped + 1 };
  const firstUser = messages.find((m) => m.role === 'user')?.content.split('\n')[0] ?? '';
  const conversation: Conversation = {
    id: conversationId('claude-code', sessionId),
    provider: 'claude-code',
    sourceId: sessionId,
    kind: 'conversation',
    title: cleanTitle(summary || firstUser) || 'Claude Code session',
    createdAt: first,
    updatedAt: last,
    savedAt,
    capturedVia: 'export',
    messages,
    schemaVersion: 1,
  };
  return { conversations: [conversation], skipped };
}
