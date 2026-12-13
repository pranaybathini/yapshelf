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
  strategies: { name: Conversation['capturedVia']; run(ctx: PageContext): Promise<Conversation | null> }[];
}
