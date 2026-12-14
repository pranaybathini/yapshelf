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

/**
 * Changes whenever a saved copy changes: every save sets a new `savedAt`, and the length, title and
 * last message guard the case where two saves share a timestamp. It never reads the whole text.
 */
export function fingerprint(c: Fingerprinted): string {
  const last = c.messages[c.messages.length - 1];
  return `${c.savedAt ?? ''}|${c.updatedAt ?? ''}|${c.messages.length}|${c.title}|${last?.id ?? ''}|${last?.content.length ?? 0}`;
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
