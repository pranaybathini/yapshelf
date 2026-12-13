import { resolveAnchor } from '@yapshelf/core/anchors';
import { KNOWLEDGE_LABELS, type KnowledgeItem } from '@yapshelf/core/model';
import type { Conversation } from '@yapshelf/core/schema';
import type { MarkSpec } from '@yapshelf/ui';
import { displayQuote } from '../format';

export interface ConversationHighlights {
  /** Passage highlights to draw inline, by message id. */
  marksByMessage: Map<string, MarkSpec[]>;
  /** Whole-message highlights, by message id. */
  wholeMessage: Map<string, KnowledgeItem[]>;
  /** Anchored items whose source text is gone or changed. */
  unavailable: KnowledgeItem[];
  /** Where each anchored item resolved to. */
  messageOf: Map<string, string>;
}

/**
 * Places a conversation's anchored items: each anchor is re-resolved against the current
 * messages with core's resolveAnchor (id, then exact quote, then normalized quote).
 * Rejected items are not shown.
 */
export function placeHighlights(conversation: Conversation, items: readonly KnowledgeItem[]): ConversationHighlights {
  const out: ConversationHighlights = { marksByMessage: new Map(), wholeMessage: new Map(), unavailable: [], messageOf: new Map() };
  for (const item of items) {
    if (!item.anchor || item.review === 'rejected') continue;
    if (item.anchor.sourceStatus === 'unavailable') {
      out.unavailable.push(item);
      continue;
    }
    const { message } = resolveAnchor(item.anchor, conversation);
    if (!message) {
      out.unavailable.push(item);
      continue;
    }
    out.messageOf.set(item.id, message.id);
    if (item.anchor.scope === 'message') {
      out.wholeMessage.set(message.id, [...(out.wholeMessage.get(message.id) ?? []), item]);
    } else {
      const spec: MarkSpec = { id: item.id, quote: displayQuote(item.anchor.quote), tone: item.type, label: `${KNOWLEDGE_LABELS[item.type]} highlight` };
      out.marksByMessage.set(message.id, [...(out.marksByMessage.get(message.id) ?? []), spec]);
    }
  }
  return out;
}
