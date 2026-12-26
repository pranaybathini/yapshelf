import { cleanTitle, conversationId, type Conversation, type Message } from '../schema';

/**
 * Parser for a chat saved as plain Markdown or text, such as YapShelf's own Markdown export or a
 * transcript copied out of Gemini, Perplexity or Copilot. A turn starts on a line that names the
 * speaker: "You:", "User:", "Me:", "Human:", "Prompt:" or "## You" for the person, and
 * "Assistant:", "AI:", "Claude:", "ChatGPT:", "Gemini:", "Copilot:", "Perplexity:", "Answer:" or
 * "## Assistant" for the reply. Anything before the first speaker line is ignored.
 */

const USER = 'you|user|me|human|prompt|question|q';
const BOT = 'assistant|ai|bot|claude|chatgpt|gpt|gemini|grok|deepseek|copilot|perplexity|answer|a';
const TURN = new RegExp(`^(?:#{1,4}\\s*)?(?:\\*\\*)?(${USER}|${BOT})\\b(?:\\*\\*)?\\s*(?::|—|-)?\\s*(?:\\*\\*)?\\s*(.*)$`, 'i');
const USER_ONLY = new RegExp(`^(${USER})$`, 'i');

/**
 * Labels that are also ordinary words or letters. They only start a turn when the chat itself uses
 * them as its speaker label (its first turn of that kind), so a "Q:" or "Answer:" inside a reply
 * stays part of the reply. Names of tools ("Gemini:", "Claude:") are always accepted for a reply.
 */
const AMBIGUOUS = new Set(['a', 'q', 'ai', 'me', 'bot', 'answer', 'question', 'prompt', 'gpt']);

/** Decides whether a speaker-looking line starts a turn, learning the chat's own labels from its first turns. */
function labelTracker() {
  const learned: { user?: string; assistant?: string } = {};
  return (label: string, role: 'user' | 'assistant'): boolean => {
    const l = label.toLowerCase();
    const mine = learned[role];
    if (mine === undefined) {
      learned[role] = l;
      return true;
    }
    if (l === mine) return true;
    // A different label: only an unambiguous tool name may start a reply. A second user label never does.
    return role === 'assistant' && !AMBIGUOUS.has(l);
  };
}

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** True when the text has at least one person turn and one reply turn that start a line. */
export function looksLikeTranscript(text: string): boolean {
  const roles = new Set<string>();
  const accepts = labelTracker();
  for (const line of text.split('\n', 4000)) {
    const m = TURN.exec(line.trim());
    if (!m) continue;
    // A bare "a" or "q" at the start of a sentence is not a speaker; require a colon, a heading or bold.
    const marked = /^(#{1,4}\s|\*\*)/.test(line.trim()) || /^\S+\s*:/.test(line.trim());
    if (!marked) continue;
    const role = USER_ONLY.test(m[1]!) ? 'user' : 'assistant';
    if (!accepts(m[1]!, role)) continue;
    roles.add(role);
    if (roles.size === 2) return true;
  }
  return false;
}

export function parseTranscript(text: string, fileName: string, savedAt = Date.now()): { conversations: Conversation[]; skipped: number } {
  const turns: { role: 'user' | 'assistant'; lines: string[] }[] = [];
  let inFence = false;
  const accepts = labelTracker();
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) inFence = !inFence;
    const t = raw.trim();
    const m = !inFence ? TURN.exec(t) : null;
    const marked = !!m && (/^(#{1,4}\s|\*\*)/.test(t) || /^\S+\s*:/.test(t));
    const role = m ? (USER_ONLY.test(m[1]!) ? 'user' : 'assistant') : 'assistant';
    if (m && marked && accepts(m[1]!, role)) {
      // A heading such as "## ChatGPT (gpt-4o, 2026-01-02)" carries the model and time in brackets, not text.
      const rest = t.startsWith('#') ? m[2]!.replace(/^\([^)]*\)\s*/, '') : m[2]!;
      turns.push({ role, lines: rest ? [rest] : [] });
    } else if (turns.length) {
      turns[turns.length - 1]!.lines.push(raw);
    }
  }
  const messages: Message[] = turns
    .map((t, i) => ({ id: `message-${i + 1}`, role: t.role, content: t.lines.join('\n').trim() }))
    .filter((m) => m.content);
  if (!messages.length) return { conversations: [], skipped: 1 };
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.(md|markdown|txt)$/i, '');
  const firstUser = messages.find((m) => m.role === 'user')?.content.split('\n')[0] ?? '';
  // The id comes from the content, so importing the same file twice updates rather than duplicates.
  const sourceId = `${hash(messages.map((m) => m.role + m.content).join('\n'))}-${messages.length}`;
  return {
    conversations: [
      {
        id: conversationId('other', sourceId),
        provider: 'other',
        sourceId,
        kind: 'conversation',
        title: cleanTitle(base || firstUser) || 'Imported chat',
        savedAt,
        capturedVia: 'export',
        messages,
        schemaVersion: 1,
      },
    ],
    skipped: 0,
  };
}
