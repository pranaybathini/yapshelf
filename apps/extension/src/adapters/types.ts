import type { Conversation, Provider } from '@yapshelf/core/schema';

export class CaptureError extends Error {
  override name = 'CaptureError';
  constructor(
    message: string,
    readonly code:
      | 'no-conversation'
      | 'still-writing'
      | 'empty-message'
      | 'no-messages'
      | 'unsupported-page'
      | 'page-changed',
  ) {
    super(message);
  }
}

export interface PageContext {
  url: URL;
  document: Document;
  fetch: typeof fetch;
  now: () => number;
}

export interface ProbeResult {
  provider: Provider;
  conversationId: string | null;
  title: string;
}

export interface ProviderAdapter {
  provider: Provider;
  /** True when this adapter handles the page's host. */
  matches(url: URL): boolean;
  /** The conversation id in the URL, or null on a new or non-chat page. */
  conversationIdFromUrl(url: URL): string | null;
  /** Page title without the provider suffix. */
  title(ctx: PageContext): string;
  /** Throws a CaptureError when the page is not ready, for example while a reply is being written. */
  assertReady(ctx: PageContext): void;
  /**
   * Strategies, most stable first. Each returns a conversation, returns null when it
   * does not apply, or throws a CaptureError that should stop the capture.
   */
  strategies: { name: Conversation['capturedVia']; run(ctx: PageContext): Promise<StrategyResult | null> }[];
  /** Matches every message element on the page (outermost matches are the messages). */
  messageSelector: string;
  /** True when the page already shows the start of the chat, so older turns need not be loaded. */
  isAtStart?: (doc: Document) => boolean;
  /** The attribute holding the provider's own message id, when the page shows one. */
  messageIdAttribute?: string;
  /** Reads the provider's message id from a message element, for pages where it is not one plain attribute. */
  messageIdOf?(element: Element): string | null;
  /** DOM-only sources share filtering and content-based IDs with live jumps. */
  messageElements?(doc: Document): Element[];
  findLoadedMessage?(doc: Document, id: string): Element | null;
  /** Who wrote a message element (one matched by `messageSelector`). */
  messageRole(element: Element): 'user' | 'assistant';
}

/** What a capture strategy found, with any signs that part of the chat is missing. */
export interface StrategyResult {
  conversation: Conversation;
  /** Plain-language notes about messages that could not be read. Empty when nothing is missing. */
  warnings: string[];
}

/** A validated capture. `complete` is false when the adapter saw signs of missing messages. */
export interface CaptureResult {
  conversation: Conversation;
  complete: boolean;
  warnings: string[];
}
