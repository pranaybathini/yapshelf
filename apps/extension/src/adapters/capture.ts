import { validateConversation, ValidationError, type Conversation } from '@yapshelf/core/schema';
import { chatgptAdapter } from './chatgpt';
import { claudeAdapter } from './claude';
import { CaptureError, type PageContext, type ProbeResult, type ProviderAdapter } from './types';

export const ADAPTERS: ProviderAdapter[] = [chatgptAdapter, claudeAdapter];

export function adapterFor(url: URL): ProviderAdapter | undefined {
  return ADAPTERS.find((a) => a.matches(url));
}

export function probe(ctx: PageContext): ProbeResult | null {
  const adapter = adapterFor(ctx.url);
  if (!adapter) return null;
  return {
    provider: adapter.provider,
    conversationId: adapter.conversationIdFromUrl(ctx.url),
    title: adapter.title(ctx),
  };
}

/**
 * Captures the open conversation with the first strategy that works, and validates
 * it. A CaptureError stops at once (the page is not in a state to save). A strategy
 * that returns nothing, or data that fails validation, falls through to the next one.
 */
export async function captureConversation(ctx: PageContext): Promise<Conversation> {
  const adapter = adapterFor(ctx.url);
  if (!adapter) throw new CaptureError('This site is not supported.', 'unsupported-page');
  if (!adapter.conversationIdFromUrl(ctx.url)) {
    throw new CaptureError('Open a saved conversation first. New chats can be saved after the first reply.', 'no-conversation');
  }
  adapter.assertReady(ctx);

  let lastValidation: ValidationError | undefined;
  for (const strategy of adapter.strategies) {
    let result: Conversation | null;
    try {
      result = await strategy.run(ctx);
    } catch (error) {
      if (error instanceof CaptureError) throw error;
      continue;
    }
    if (!result) continue;
    try {
      return validateConversation(result);
    } catch (error) {
      if (error instanceof ValidationError) lastValidation = error;
      else throw error;
    }
  }
  if (lastValidation) throw lastValidation;
  throw new CaptureError('This conversation could not be read from the page.', 'no-messages');
}
