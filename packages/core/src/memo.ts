/**
 * Per-conversation caches for work that depends only on a conversation's content.
 *
 * The library is re-read from the database whenever anything changes, which gives new objects for
 * every conversation, so caching by object does not help. These caches key on the conversation id
 * and a cheap fingerprint of its content instead: when one chat gains a message, only that chat is
 * worked out again and the other thousands are reused.
 */

interface Fingerprinted {
  id: string;
  title: string;
  savedAt?: number;
  updatedAt?: number;
  messages: readonly { id?: string; content: string }[];
}

/** A small hash of a message: its length and a few characters from the start, middle and end. */
function sample(text: string): number {
  const n = text.length;
  let h = n | 0;
  const mid = n >> 1;
  for (const [from, to] of [[0, 12], [mid - 6, mid + 6], [n - 12, n]] as const) {
    for (let i = Math.max(0, from); i < Math.min(n, to); i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Changes whenever a saved copy changes. Every save sets a new `savedAt`, so that is the main
 * signal; for the rare copy that keeps its save time (a restored backup, say) the title, message
 * count and a hash over every message's length and a few of its characters guard the rest. It
 * reads about 36 characters per message, never the whole text, so it stays cheap on large libraries.
 */
export function fingerprint(c: Fingerprinted): string {
  let h = 0;
  for (const m of c.messages) h = (Math.imul(h, 16777619) ^ sample(m.content) ^ (m.id ? m.id.length : 0)) | 0;
  return `${c.savedAt ?? ''}|${c.updatedAt ?? ''}|${c.messages.length}|${c.title}|${(h >>> 0).toString(36)}`;
}

export class ConversationCache<T> {
  private readonly entries = new Map<string, { print: string; value: T }>();

  constructor(private readonly tag = '') {}

  /** The cached value for this conversation, computed on first use or after the chat changed. */
  get(c: Fingerprinted, compute: (c: Fingerprinted) => T): T {
    // Without a save time the fingerprint is too weak to trust (plain objects in tests, say), so compute.
    if (c.savedAt === undefined) return compute(c);
    const print = this.tag + fingerprint(c);
    const hit = this.entries.get(c.id);
    if (hit && hit.print === print) return hit.value;
    const value = compute(c);
    this.entries.set(c.id, { print, value });
    return value;
  }

  /** Forgets every conversation not in `keep`, so deleted chats do not stay in memory. */
  retain(keep: ReadonlySet<string>): void {
    for (const id of this.entries.keys()) if (!keep.has(id)) this.entries.delete(id);
  }

  get size(): number {
    return this.entries.size;
  }
}
