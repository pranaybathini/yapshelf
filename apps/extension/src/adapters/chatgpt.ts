import { cleanTitle, conversationId, type Conversation, type Message } from '@yapshelf/core/schema';
import { firstLine, outermost, plainText, stripTitleSuffix } from './dom';
import { elementToMarkdown } from './html-to-markdown';
import { CaptureError, type PageContext, type ProviderAdapter } from './types';

/**
 * ChatGPT adapter. It reads only stable attributes that ChatGPT puts on each message:
 * `data-message-author-role` and `data-message-id`. ChatGPT's own conversation API needs
 * a bearer token taken from the page, which this extension never touches, so there is
 * no page-data strategy here; users who want a complete archive can import the export.
 */

const HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);
const CONVERSATION_PATH = /\/c\/([A-Za-z0-9-]{8,100})(?:\/|$)/;

export const SELECTORS = {
  message: '[data-message-author-role][data-message-id]',
  stop: '[data-testid="stop-button"], button[aria-label="Stop streaming"], button[aria-label="Stop generating"]',
  streaming: '.result-streaming',
  markdown: '.markdown',
} as const;

function readMessages(doc: Document): Message[] {
  const elements = outermost(Array.from(doc.querySelectorAll(SELECTORS.message)));
  if (elements.length === 0) {
    throw new CaptureError(
      'No messages were found on this page. If ChatGPT has changed its layout, import your ChatGPT export instead.',
      'no-messages',
    );
  }
  return elements.map((el, i) => {
    const role = el.getAttribute('data-message-author-role');
    const id = el.getAttribute('data-message-id') ?? `message-${i + 1}`;
    let content: string;
    if (role === 'user') {
      content = plainText(el);
    } else {
      const body = el.querySelector(SELECTORS.markdown) ?? el;
      content = elementToMarkdown(body);
    }
    if (!content.trim()) {
      throw new CaptureError(`Message ${i + 1} came out empty, so the conversation was not saved.`, 'empty-message');
    }
    return {
      id,
      role: role === 'user' ? 'user' : role === 'system' ? 'system' : role === 'tool' ? 'tool' : 'assistant',
      content,
      model: el.getAttribute('data-message-model-slug')?.slice(0, 100) || undefined,
    } satisfies Message;
  });
}

export const chatgptAdapter: ProviderAdapter = {
  provider: 'chatgpt',
  matches: (url) => HOSTS.has(url.hostname),
  conversationIdFromUrl: (url) => CONVERSATION_PATH.exec(url.pathname)?.[1] ?? null,
  title: (ctx) => stripTitleSuffix(ctx.document.title, ['ChatGPT']),
  assertReady(ctx) {
    if (ctx.document.querySelector(SELECTORS.stop) || ctx.document.querySelector(SELECTORS.streaming)) {
      throw new CaptureError('ChatGPT is still writing a reply. Save again when it finishes.', 'still-writing');
    }
  },
  strategies: [
    {
      name: 'page-dom',
      async run(ctx: PageContext): Promise<Conversation | null> {
        const sourceId = chatgptAdapter.conversationIdFromUrl(ctx.url);
        if (!sourceId) return null;
        const messages = readMessages(ctx.document);
        const firstUser = messages.find((m) => m.role === 'user');
        return {
          id: conversationId('chatgpt', sourceId),
          provider: 'chatgpt',
          sourceId,
          kind: 'conversation',
          title: cleanTitle(chatgptAdapter.title(ctx) || (firstUser ? firstLine(firstUser.content) : '')),
          url: `https://chatgpt.com/c/${encodeURIComponent(sourceId)}`,
          savedAt: ctx.now(),
          capturedVia: 'page-dom',
          messages,
          schemaVersion: 1,
        };
      },
    },
  ],
};
