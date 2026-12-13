import type { Conversation } from './schema';

/**
 * Decides whether an incoming copy of a conversation should replace the stored one.
 * A newer provider timestamp wins; with no timestamps to compare, the copy with more
 * messages wins, and a tie goes to the incoming copy (it is the latest save).
 */
export function shouldReplace(existing: Conversation | undefined, incoming: Conversation): boolean {
  if (!existing) return true;
  if (existing.updatedAt !== undefined && incoming.updatedAt !== undefined) {
    if (incoming.updatedAt !== existing.updatedAt) return incoming.updatedAt > existing.updatedAt;
    return incoming.messages.length >= existing.messages.length;
  }
  return incoming.messages.length >= existing.messages.length;
}

/** True when two copies hold the same conversation, ignoring when and how they were saved. */
export function sameContent(a: Conversation, b: Conversation): boolean {
  return (
    a.title === b.title &&
    a.url === b.url &&
    a.updatedAt === b.updatedAt &&
    a.messages.length === b.messages.length &&
    a.messages.every((m, i) => {
      const n = b.messages[i]!;
      return m.id === n.id && m.role === n.role && m.content === n.content && m.model === n.model;
    })
  );
}
