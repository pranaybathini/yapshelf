import { validateConversation, ValidationError, type Conversation } from '@yapshelf/core/schema';
import { manualAdapter } from './manual';
import { geminiAdapter } from './gemini';
import { chatgptAdapter } from './chatgpt';
import { coverageWarning } from './coverage';
import { claudeAdapter } from './claude';
import { CaptureError, type CaptureResult, type PageContext, type ProbeResult, type ProviderAdapter, type StrategyResult } from './types';

export const ADAPTERS: ProviderAdapter[] = [chatgptAdapter, claudeAdapter, geminiAdapter,
  manualAdapter('grok'), manualAdapter('deepseek'), manualAdapter('perplexity'), manualAdapter('copilot')];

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
 * The result says whether the adapter saw signs that messages are missing.
 */
export async function capture(ctx: PageContext): Promise<CaptureResult> {
  const adapter = adapterFor(ctx.url);
  if (!adapter) throw new CaptureError('This site is not supported.', 'unsupported-page');
  if (!adapter.conversationIdFromUrl(ctx.url)) {
    throw new CaptureError('Open a saved conversation first. New chats can be saved after the first reply.', 'no-conversation');
  }
  adapter.assertReady(ctx);

  let lastValidation: ValidationError | undefined;
  for (const strategy of adapter.strategies) {
    let result: StrategyResult | null;
    try {
      result = await strategy.run(ctx);
    } catch (error) {
      if (error instanceof CaptureError) throw error;
      continue;
    }
    if (!result) continue;
    try {
      const conversation = validateConversation(result.conversation);
      const warnings = [...result.warnings];
      const first = conversation.messages.find((m) => m.role !== 'system');
      if (conversation.kind === 'conversation' && first && first.role !== 'user') {
        warnings.push('This copy starts with a reply. Scroll to the top, wait for earlier messages to load, then save again.');
      }
      // A check that needs no knowledge of the site's markup: did the copy keep what the page shows?
      if (conversation.capturedVia === 'page-dom') {
        const gap = coverageWarning(ctx.document, adapter.messageSelector, conversation);
        if (gap) warnings.push(gap);
      }
      warnings.splice(MAX_WARNINGS);
      return { conversation, complete: warnings.length === 0, warnings };
    } catch (error) {
      if (error instanceof ValidationError) lastValidation = error;
      else throw error;
    }
  }
  if (lastValidation) throw lastValidation;
  throw new CaptureError('This conversation could not be read from the page.', 'no-messages');
}

export const MAX_WARNINGS = 5;

/** Captures the open conversation; see `capture` for the result with warnings. */
export async function captureConversation(ctx: PageContext): Promise<Conversation> {
  return (await capture(ctx)).conversation;
}
