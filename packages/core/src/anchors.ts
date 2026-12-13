import type { Conversation, Message } from './schema';
import { normalizeText, quoteHash, type Anchor, type KnowledgeItem } from './model';

/** Builds an anchor for a whole message or a passage inside it. */
export function makeAnchor(message: Message, passage?: string): Anchor {
  const quote = passage?.trim() ? passage.trim() : message.content;
  return {
    scope: passage?.trim() ? 'passage' : 'message',
    messageId: message.id,
    quote,
    quoteHash: quoteHash(quote),
    sourceStatus: 'ok',
  };
}

export type AnchorMatch = 'id' | 'exact' | 'normalized' | 'none';

/**
 * Finds the message an anchor points to, in this order:
 * 1. the stable message id, when that message still contains the quote,
 * 2. an exact match of the quote in any message,
 * 3. a normalized match (case, whitespace, Markdown marks and smart quotes ignored).
 */
export function resolveAnchor(
  anchor: Anchor,
  conversation: Conversation,
): { message: Message | undefined; match: AnchorMatch } {
  const quote = anchor.quote;
  const nQuote = normalizeText(quote);
  if (anchor.messageId) {
    const byId = conversation.messages.find((m) => m.id === anchor.messageId);
    if (byId && (anchor.scope === 'message' || byId.content.includes(quote) || normalizeText(byId.content).includes(nQuote))) {
      return { message: byId, match: 'id' };
    }
  }
  if (quote) {
    const exact = conversation.messages.find((m) => m.content.includes(quote));
    if (exact) return { message: exact, match: 'exact' };
  }
  if (nQuote) {
    const normalized = conversation.messages.find((m) => normalizeText(m.content).includes(nQuote));
    if (normalized) return { message: normalized, match: 'normalized' };
  }
  return { message: undefined, match: 'none' };
}

/**
 * Re-points an item's anchor after its conversation was saved again or re-imported.
 * Returns the updated item, or `undefined` when nothing changed. The item is never
 * dropped: if the source cannot be found it keeps its quote and is marked unavailable.
 */
export function reanchorItem(item: KnowledgeItem, conversation: Conversation, now: number): KnowledgeItem | undefined {
  if (!item.anchor || item.conversationId !== conversation.id) return undefined;
  const { message } = resolveAnchor(item.anchor, conversation);
  const next: Anchor = message
    ? { ...item.anchor, messageId: message.id, sourceStatus: 'ok' }
    : { ...item.anchor, sourceStatus: 'unavailable' };
  if (next.messageId === item.anchor.messageId && next.sourceStatus === item.anchor.sourceStatus) return undefined;
  return { ...item, anchor: next, updatedAt: now };
}

/** Marks every anchored item of a deleted conversation as unavailable, keeping the quotes. */
export function orphanItem(item: KnowledgeItem, now: number): KnowledgeItem | undefined {
  if (!item.anchor || item.anchor.sourceStatus === 'unavailable') return undefined;
  return { ...item, anchor: { ...item.anchor, sourceStatus: 'unavailable' }, updatedAt: now };
}
