import { displayedPictures } from '../adapters/media';
import { installLauncher } from '../ui/launcher';
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { adapterFor, capture, probe } from '../adapters/capture';
import { fetchChatImages } from '../adapters/fetch-images';
import { layoutReport } from '../adapters/layout-report';
import { loadWholeChat } from '../adapters/load-all';
import { imageLinks, IMAGE_LIMITS } from '@yapshelf/core/images';
import { selectionToMarkdown } from '../adapters/html-to-markdown';
import { describeMessage, locateMessage, messageIdFromHash, selectionTarget } from '../adapters/locate';
import { CaptureError, type PageContext } from '../adapters/types';
import { createHighlighter, type Highlighter } from '../highlights/inline';
import { jumpToMessage } from '../highlights/jump';
import { KNOWLEDGE_LABELS } from '@yapshelf/core/model';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import type { CaptureResponse, ContentRequest, ContentToWorker, HighlightFromPageResponse, SelectionResponse, TargetResponse } from '../core/protocol';
import { ValidationError } from '@yapshelf/core/schema';
import { PREF_KEYS, readPrefs } from '../ui/prefs';

/**
 * Runs on supported sites only. It reads the page when the extension asks (save,
 * highlight), and otherwise also listens for a slash in an empty chat composer, the text you select (to offer the
 * Highlight button), the element you right-click (for "Save this message to YapShelf"),
 * and a `#yapshelf-msg=` link (to scroll to a saved message). It never changes the
 * conversation, and it sends data only to the extension's own background worker.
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
    const adapter = adapterFor(new URL(location.href));
    if (!adapter) return;
    const setLauncher = installLauncher();

    // The element under the last right-click, for the "Save this message" menu.
    let lastRightClicked: Node | null = null;
    document.addEventListener(
      'contextmenu',
      (e) => {
        if (e.isTrusted) lastRightClicked = e.target as Node | null;
      },
      { capture: true, passive: true },
    );

    const saveHighlight = async (request: ContentToWorker): Promise<HighlightFromPageResponse> => {
      const response = (await browser.runtime.sendMessage(request)) as HighlightFromPageResponse | undefined;
      return response ?? { ok: false, error: 'No answer from YapShelf. Reload the page and try again.' };
    };

    let highlighter: Highlighter | null = null;
    const ensureHighlighter = (): Highlighter =>
      (highlighter ??= createHighlighter({
        adapter,
        doc: document,
        async save(highlightType, target, comment) {
          const r = await saveHighlight({ type: 'ys:highlight-from-page', highlightType, target, comment: comment.trim() || undefined });
          if (!r.ok) return { ok: false, message: r.error };
          const label = KNOWLEDGE_LABELS[highlightType];
          const base = r.duplicate ? `Already saved as ${label}.` : `Saved as ${label}.`;
          return { ok: true, message: r.complete ? base : `${base} Some messages may be missing from the saved chat.` };
        },
      }));

    let inlineOn = true;
    let selectionTimer: ReturnType<typeof setTimeout> | undefined;
    document.addEventListener('selectionchange', () => {
      if (!inlineOn) return;
      clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => ensureHighlighter().refresh(), 250);
    });
    void readPrefs(browser.storage.local).then(
      (prefs) => {
        setLauncher(prefs.promptLauncher);
        inlineOn = prefs.inlineHighlighter;
      },
      () => {},
    );
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[PREF_KEYS.promptLauncher]) setLauncher(changes[PREF_KEYS.promptLauncher]?.newValue !== false);
      const change = changes[PREF_KEYS.inlineHighlighter];
      if (area !== 'local' || !change) return;
      inlineOn = change.newValue !== false;
      if (!inlineOn) highlighter?.hide();
    });

    // Jump to a saved message when the page was opened from the library.
    const jumpFromHash = () => {
      const messageId = messageIdFromHash(location.hash);
      if (messageId) void jumpToMessage({ adapter, doc: document, messageId, sourceId: adapter.conversationIdFromUrl(new URL(location.href)) });
    };
    jumpFromHash();
    window.addEventListener('hashchange', jumpFromHash);

    browser.runtime.onMessage.addListener((message: ContentRequest, sender, sendResponse) => {
      if (sender.id !== browser.runtime.id || !message || typeof message !== 'object') return false;
      switch (message.type) {
        case 'tk:probe':
          sendResponse(probe(context()));
          return false;
        case 'ys:layout':
          sendResponse(
            adapter
              ? { ok: true, report: layoutReport(document, adapter.messageSelector, { host: location.hostname, version: browser.runtime.getManifest().version }) }
              : { ok: false },
          );
          return false;
        case 'tk:selection': {
          const markdown = selectionToMarkdown(window.getSelection());
          const response: SelectionResponse = markdown
            ? { ok: true, markdown, title: probe(context())?.title ?? '', url: location.href }
            : { ok: false };
          sendResponse(response);
          return false;
        }
        case 'ys:target': {
          let response: TargetResponse;
          if (message.mode === 'selection') {
            const target = selectionTarget(adapter, document, window.getSelection());
            response = target ? { ok: true, target } : { ok: false, error: 'Select text inside one message first.' };
          } else {
            const found = locateMessage(adapter, document, lastRightClicked);
            response = found
              ? { ok: true, target: describeMessage(adapter, found.element, found.index) }
              : { ok: false, error: 'Right-click on a message to save it.' };
          }
          sendResponse(response);
          return false;
        }
        case 'ys:show-highlighter':
          sendResponse(ensureHighlighter().openPanel());
          return false;
        case 'tk:capture':
          // Older turns load as you scroll up; bring them in first so the whole chat is saved.
          (adapter ? loadWholeChat(document, { messageSelector: adapter.messageSelector, isAtStart: adapter.isAtStart ? () => adapter.isAtStart!(document) : undefined }).catch(() => undefined) : Promise.resolve())
            .then(() => capture(context()))
            .then(
            async ({ conversation, complete, warnings }) => {
              // Keep the pictures too: the page's own session can read them, the reader later cannot.
              const urls=imageLinks(conversation.messages);
              const {images}=await fetchChatImages(urls).catch(()=>({images:[] as import('@yapshelf/core/images').CapturedImage[]}));
              const missing=urls.slice(0,IMAGE_LIMITS.count).filter(url=>!images.some(img=>img.url===url));
              const used=images.reduce((sum,img)=>sum+Math.ceil(img.data.length*.75),0);
              images.push(...displayedPictures(document,missing,used));
              const failed=urls.length-images.length;
              sendResponse({ ok: true, conversation, complete, warnings, images, imagesFailed: failed } satisfies CaptureResponse);
            },
            (error: unknown) => {
              const known = error instanceof CaptureError || error instanceof ValidationError;
              if (!known) console.error('YapShelf capture failed', error);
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
