import type { Conversation } from '@yapshelf/core/schema';
import { withoutPictures } from '../format';

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'how', 'what', 'is', 'are', 'my', 'your', 'about', 'from', 'by', 'at', 'it', 'this', 'that']);

function words(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}

/**
 * Conversations worth reading next: those that share a project with this one (strongest), then
 * those whose titles share words, plus a bonus for how close their text is when `similar` (from
 * `similarConversations` in core) is given. Everything is worked out on this device; with no
 * overlap the list is empty.
 */
export function relatedConversations(
  c: Conversation,
  all: readonly Conversation[],
  projectIdsFor: (conversationId: string) => readonly string[],
  limit = 5,
  similar?: ReadonlyMap<string, number>,
): Conversation[] {
  const mine = new Set(projectIdsFor(c.id));
  const myWords = words(c.title);
  const scored: { c: Conversation; score: number }[] = [];
  for (const other of all) {
    if (other.id === c.id) continue;
    let score = 0;
    for (const p of projectIdsFor(other.id)) if (mine.has(p)) score += 3;
    for (const w of words(other.title)) if (myWords.has(w)) score += 1;
    score += (similar?.get(other.id) ?? 0) * 6;
    if (score > 0) scored.push({ c: other, score });
  }
  return scored.sort((a, b) => b.score - a.score || (b.c.updatedAt ?? b.c.savedAt) - (a.c.updatedAt ?? a.c.savedAt)).slice(0, limit).map((s) => s.c);
}

/** Section headings and user prompts, in order, for the reader's contents list. */
export interface OutlineEntry {
  messageId: string;
  index: number;
  label: string;
}

export function outlineOf(c: Conversation): OutlineEntry[] {
  const prompts = c.messages
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.role === 'user')
    .map(({ m, index }) => ({ messageId: m.id, index, label: firstLine(m.content) }));
  if (prompts.length) return prompts;
  // A clip has no prompts: fall back to its Markdown headings.
  const out: OutlineEntry[] = [];
  c.messages.forEach((m, index) => {
    for (const line of m.content.split('\n')) {
      const h = /^#{1,3}\s+(.+?)\s*#*$/.exec(line);
      if (h) out.push({ messageId: m.id, index, label: h[1]!.slice(0, 90) });
    }
  });
  return out.slice(0, 40);
}

function firstLine(text: string): string {
  const words = withoutPictures(text).split('\n').map((l) => l.trim()).find(Boolean);
  const line = words ?? (text.trim() ? 'Picture' : 'Untitled message');
  return line.length > 90 ? `${line.slice(0, 87)}…` : line;
}
