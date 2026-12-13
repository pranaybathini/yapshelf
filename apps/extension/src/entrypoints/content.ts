import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { captureConversation, probe } from '../adapters/capture';
import { selectionToMarkdown } from '../adapters/html-to-markdown';
import { CaptureError, type PageContext } from '../adapters/types';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import type { CaptureResponse, ContentRequest, SelectionResponse } from '../core/protocol';
import { ValidationError } from '@yapshelf/core/schema';

/**
 * Runs on supported sites only. It does nothing until the extension asks: it never
 * watches the page, changes it, or sends anything anywhere except back to the
 * extension's own background worker.
 */
export default defineContentScript({
  matches: SUPPORTED_MATCHES,
  runAt: 'document_idle',
  main() {
    const context = (): PageContext => ({
      url: new URL(location.href),
      document,
      fetch: window.fetch.bind(window),
      now: () => Date.now(),
    });

    browser.runtime.onMessage.addListener((message: ContentRequest, sender, sendResponse) => {
      if (sender.id !== browser.runtime.id || !message || typeof message !== 'object') return false;
      switch (message.type) {
        case 'tk:probe':
          sendResponse(probe(context()));
          return false;
        case 'tk:selection': {
          const markdown = selectionToMarkdown(window.getSelection());
          const response: SelectionResponse = markdown
            ? { ok: true, markdown, title: probe(context())?.title ?? '', url: location.href }
            : { ok: false };
          sendResponse(response);
          return false;
        }
        case 'tk:capture':
          captureConversation(context()).then(
            (conversation) => sendResponse({ ok: true, conversation } satisfies CaptureResponse),
            (error: unknown) => {
              const known = error instanceof CaptureError || error instanceof ValidationError;
              if (!known) console.error('Threadkeep capture failed', error);
              sendResponse({
                ok: false,
                error: known ? error.message : 'This conversation could not be read from the page.',
                code: error instanceof CaptureError ? error.code : undefined,
              } satisfies CaptureResponse);
            },
          );
          return true;
        default:
          return false;
      }
    });
  },
});
