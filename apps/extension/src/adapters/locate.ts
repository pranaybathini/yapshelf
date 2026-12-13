import { outermost, plainText } from './dom';
import type { ProviderAdapter } from './types';

/**
 * Finding messages on a live chat page, for highlights and jump-to-message. Only the
 * adapter's stable selectors are used. Nothing here changes the page.
 */

/** Longest message text sent to the worker for matching; the start is enough to identify it. */
export const TARGET_TEXT_LIMIT = 4_000;
/** Longest selected passage that can become a highlight (the model's quote limit). */
export const QUOTE_LIMIT = 20_000;

/** A message on the page, described well enough for the worker to find it in the saved copy. */
export interface MessageTarget {
  /** Position among the page's messages, counted from 0. */
  index: number;
  role: 'user' | 'assistant';
  /** The provider's own message id, when the page shows it. */
  domMessageId?: string;
  /** The start of the message's text, for matching. */
  text: string;
  /** The selected passage; absent when the whole message is meant. */
  quote?: string;
}

export function messageElements(adapter: ProviderAdapter, doc: Document): Element[] {
  return outermost(Array.from(doc.querySelectorAll(adapter.messageSelector)));
}

/** The message element that contains `node`, with its position, or null. */
export function locateMessage(adapter: ProviderAdapter, doc: Document, node: Node | null): { element: Element; index: number } | null {
  if (!node) return null;
  const start = node.nodeType === 1 ? (node as Element) : node.parentElement;
  if (!start) return null;
  const all = messageElements(adapter, doc);
  const index = all.findIndex((el) => el === start || el.contains(start));
  return index === -1 ? null : { element: all[index]!, index };
}

export function describeMessage(adapter: ProviderAdapter, element: Element, index: number): MessageTarget {
  const domMessageId = adapter.messageIdAttribute ? element.getAttribute(adapter.messageIdAttribute) || undefined : undefined;
  return {
    index,
    role: adapter.messageRole(element),
    domMessageId: domMessageId?.slice(0, 200),
    text: plainText(element).slice(0, TARGET_TEXT_LIMIT),
  };
}

/**
 * The selected passage and the message it is in. Returns null when nothing is selected,
 * or when the selection starts and ends in different messages (or outside any message).
 */
export function selectionTarget(adapter: ProviderAdapter, doc: Document, selection: Selection | null): MessageTarget | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const quote = selection.toString().trim();
  if (!quote) return null;
  const from = locateMessage(adapter, doc, selection.anchorNode);
  const to = locateMessage(adapter, doc, selection.focusNode);
  if (!from || !to || from.element !== to.element) return null;
  return { ...describeMessage(adapter, from.element, from.index), quote: quote.slice(0, QUOTE_LIMIT) };
}

/**
 * Finds the element for a saved message id on the live page: by the provider's id
 * attribute when the page has one, otherwise by position for ids made from the page
 * (`<conversation id>-<n>`). Returns null when the message is not (yet) on the page.
 */
export function findMessageElement(adapter: ProviderAdapter, doc: Document, messageId: string, sourceId: string | null): Element | null {
  const all = messageElements(adapter, doc);
  if (adapter.messageIdAttribute) {
    const byId = all.find((el) => el.getAttribute(adapter.messageIdAttribute!) === messageId);
    if (byId) return byId;
  }
  if (sourceId && messageId.startsWith(`${sourceId}-`)) {
    const n = Number(messageId.slice(sourceId.length + 1));
    if (Number.isInteger(n) && n >= 1) return all[n - 1] ?? null;
  }
  return null;
}

/** Reads `#yapshelf-msg=<id>` from a URL hash. */
export function messageIdFromHash(hash: string): string | null {
  const match = /(?:^#|&)yapshelf-msg=([^&]{1,600})/.exec(hash);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]!);
    return id.length > 0 && id.length <= 200 ? id : null;
  } catch {
    return null;
  }
}

/** Link to a message on the live site. Only https provider links are ever built. */
export function liveMessageUrl(conversationUrl: string, messageId: string): string {
  const url = new URL(conversationUrl);
  url.hash = `yapshelf-msg=${encodeURIComponent(messageId)}`;
  return url.toString();
}
