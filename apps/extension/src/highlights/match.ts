import type { Conversation, Message } from '@yapshelf/core/schema';

/**
 * Matching what the user selected on a chat page to the saved Markdown of a message.
 *
 * The page shows rendered text ("Use a HashMap:") while the library keeps Markdown
 * ("Use a **HashMap**:"), and tables, lists and code add their own marks. Comparing only
 * letters and digits bridges the two; selected punctuation at either end is kept. When a selection matches, the passage is cut from
 * the saved Markdown itself, so the anchor's quote is found exactly every later time.
 */

interface Loose {
  chars: string;
  /** For each char in `chars`, its index in the original text. */
  map: number[];
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

export function loosen(text: string): Loose {
  let chars = '';
  const map: number[] = [];
  let i = 0;
  for (const ch of text) {
    if (WORD_CHAR.test(ch)) {
      const lower = ch.toLowerCase();
      chars += lower;
      for (let k = 0; k < lower.length; k++) map.push(i);
    }
    i += ch.length;
  }
  return { chars, map };
}

const MARK = /^(?:\*\*|__|~~|\*|_|`)/;

/**
 * Letters and digits alone would drop what the user selected around them, such as a closing
 * full stop or bracket. Takes those characters back from `content`, and closes Markdown marks
 * that were opened inside the passage.
 */
function withEdges(content: string, start: number, end: number, selected: string): string {
  const letters = [...selected.matchAll(/[\p{L}\p{N}]/gu)];
  const last = letters.at(-1)!;
  const lead = selected.slice(0, letters[0]!.index).trimStart();
  const tail = [...selected.slice(last.index + last[0].length).trimEnd()];
  const from = lead && content.slice(0, start).endsWith(lead) ? start - lead.length : start;
  let to = end;
  for (;;) {
    const mark = MARK.exec(content.slice(to, to + 2))?.[0];
    if (mark && content.slice(from, to).split(mark).length % 2 === 0) to += mark.length;
    else if (tail.length && content.startsWith(tail[0]!, to)) to += tail.shift()!.length;
    else return content.slice(from, to);
  }
}

/**
 * The part of `content` that the selected text corresponds to, taken from `content`
 * itself, or undefined when the selection is not in it.
 */
export function findPassage(content: string, selected: string): string | undefined {
  const needle = loosen(selected).chars;
  if (!needle) return undefined;
  const hay = loosen(content);
  const at = hay.chars.indexOf(needle);
  if (at === -1) return undefined;
  const start = hay.map[at]!;
  const lastIndex = hay.map[at + needle.length - 1]!;
  // Include the whole last character (a surrogate pair counts as two code units).
  const end = lastIndex + (content.codePointAt(lastIndex)! > 0xffff ? 2 : 1);
  return withEdges(content, start, end, selected);
}

export interface PageTarget {
  index: number;
  role: 'user' | 'assistant';
  domMessageId?: string;
  text: string;
  quote?: string;
}

export type TargetMatch = { ok: true; message: Message; passage?: string } | { ok: false; error: string };

/** Messages to try, most likely first: same id, same position and author, then the rest. */
function candidates(conversation: Conversation, target: PageTarget): { message: Message; byId: boolean }[] {
  const out: { message: Message; byId: boolean }[] = [];
  const seen = new Set<string>();
  const push = (m: Message | undefined, byId = false) => {
    if (m && !seen.has(m.id)) {
      seen.add(m.id);
      out.push({ message: m, byId });
    }
  };
  if (target.domMessageId) push(conversation.messages.find((m) => m.id === target.domMessageId), true);
  const atIndex = conversation.messages[target.index];
  if (atIndex && atIndex.role === target.role) push(atIndex);
  for (const m of conversation.messages) push(m);
  return out;
}

const PREFIX = 80;

/**
 * The same match, but only when the saved copy certainly holds what the page shows: the same message
 * id, with the selected passage (or, for a whole message, the same letters) in it. Otherwise null,
 * and the chat has to be read again.
 */
export function matchSaved(conversation: Conversation, target: PageTarget): { message: Message; passage?: string } | null {
  const message = target.domMessageId
    ? conversation.messages.find((m) => m.id === target.domMessageId && m.role === target.role)
    : undefined;
  if (!message) return null;
  if (target.quote !== undefined) {
    const passage = findPassage(message.content, target.quote);
    return passage ? { message, passage } : null;
  }
  return loosen(target.text).chars === loosen(message.content).chars ? { message } : null;
}

/** Finds the saved message (and passage) a page selection or a right-clicked message points to. */
export function matchTarget(conversation: Conversation, target: PageTarget): TargetMatch {
  const list = candidates(conversation, target);
  if (target.quote !== undefined) {
    for (const { message } of list) {
      const passage = findPassage(message.content, target.quote);
      if (passage) return { ok: true, message, passage };
    }
    return {
      ok: false,
      error: 'That passage could not be found in the saved copy of this chat. Select text inside one message or highlight the whole message.',
    };
  }
  const byId = list.find((c) => c.byId);
  if (byId) return { ok: true, message: byId.message };
  const prefix = loosen(target.text).chars.slice(0, PREFIX);
  if (prefix) {
    const hit = list.find(({ message }) => loosen(message.content).chars.includes(prefix));
    if (hit) return { ok: true, message: hit.message };
  }
  return { ok: false, error: 'That message could not be found in the saved copy of this chat. Save the chat again and retry.' };
}
