import { cleanTitle, conversationId, type Conversation, type Message } from '@yapshelf/core/schema';
import { firstLine, outermost, plainText, stripTitleSuffix } from './dom';
import { elementToMarkdown } from './html-to-markdown';
import { CaptureError, type PageContext, type ProviderAdapter, type StrategyResult } from './types';

/**
 * ChatGPT adapter. It reads only stable attributes that ChatGPT puts on each message:
 * `data-message-author-role` and `data-message-id`. ChatGPT's own conversation API needs
 * a bearer token taken from the page, which this extension never touches, so there is
 * no page-data strategy here; users who want a complete archive can import the export.
 */

const HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);
const CONVERSATION_PATH = /\/(c|share)\/([A-Za-z0-9-]{8,100})(?:\/|$)/;

/** Messages as ChatGPT marked them before its 2026 layout change. Still matched in case it is shown again. */
const LEGACY_MESSAGE = '[data-message-author-role][data-message-id]';
/** Current layout: a user turn carries `data-accepted-prompt-id`, a reply carries `data-chatgpt-assistant-response`. */
const USER_MESSAGE = '[data-accepted-prompt-id]';
const ASSISTANT_MESSAGE = '[data-chatgpt-assistant-response]';

export const SELECTORS = {
  message: `${LEGACY_MESSAGE}, ${USER_MESSAGE}, ${ASSISTANT_MESSAGE}`,
  user: USER_MESSAGE,
  assistant: ASSISTANT_MESSAGE,
  userBubble: '[data-user-message-bubble]',
  responseBody: '[data-response-body]',
  stop: '[data-testid="stop-button"], button[aria-label="Stop streaming"], button[aria-label="Stop generating"]',
  streaming: '.result-streaming',
  markdown: '.markdown',
  /** Each exchange sits in a turn numbered by ChatGPT, e.g. `conversation-turn-3`. */
  turn: '[data-testid^="conversation-turn-"]',
} as const;

const TURN_NUMBER = /^conversation-turn-(\d{1,6})$/;

/**
 * Signs that part of the chat is missing from the page: gaps in ChatGPT's turn numbers
 * (turns that were never rendered) and turns with no readable message (images, files,
 * canvas or tool output). Returns plain-language warnings; empty when nothing is missing.
 */
export function chatgptGaps(doc: Document): string[] {
  const turns = Array.from(doc.querySelectorAll(SELECTORS.turn));
  const numbers: number[] = [];
  let unreadable = 0;
  for (const turn of turns) {
    const n = TURN_NUMBER.exec(turn.getAttribute('data-testid') ?? '')?.[1];
    if (n !== undefined) numbers.push(Number(n));
    if (!turn.querySelector(SELECTORS.message) && !turn.matches(SELECTORS.message)) unreadable++;
  }
  numbers.sort((a, b) => a - b);
  let missing = 0;
  for (let i = 1; i < numbers.length; i++) {
    const gap = numbers[i]! - numbers[i - 1]! - 1;
    if (gap > 0) missing += gap;
  }
  const warnings: string[] = [];
  if (missing > 0) {
    warnings.push(
      `${missing === 1 ? '1 part' : `${missing} parts`} of this chat were not loaded on the page, so they were not saved. Scroll through the whole chat and save again, or import your ChatGPT export for a full copy.`,
    );
  }
  if (unreadable > 0) {
    warnings.push(
      `${unreadable === 1 ? '1 part' : `${unreadable} parts`} of this chat had no text that could be read (for example an image, a file or canvas output) and ${unreadable === 1 ? 'was' : 'were'} left out.`,
    );
  }
  return warnings;
}

type Role = Message['role'];

function roleOf(el: Element): Role {
  const legacy = el.getAttribute('data-message-author-role');
  if (legacy) return legacy === 'user' ? 'user' : legacy === 'system' ? 'system' : legacy === 'tool' ? 'tool' : 'assistant';
  return el.matches(SELECTORS.assistant) ? 'assistant' : 'user';
}

/** ChatGPT's id for a message. A reply can list more than one id; the first is its own. */
export function messageIdOf(el: Element): string | null {
  const direct = el.getAttribute('data-message-id') ?? el.getAttribute('data-accepted-prompt-id');
  if (direct) return direct;
  const body = el.getAttribute('data-response-body') ?? el.querySelector(SELECTORS.responseBody)?.getAttribute('data-response-body');
  if (body) return body;
  return el.getAttribute('data-chatgpt-search-message-ids')?.split(/\s+/)[0] || null;
}

function readMessages(doc: Document): Message[] {
  const elements = outermost(Array.from(doc.querySelectorAll(SELECTORS.message)));
  if (elements.length === 0) {
    throw new CaptureError(
      'No messages were found on this page. If ChatGPT has changed its layout, import your ChatGPT export instead.',
      'no-messages',
    );
  }
  return elements.map((el, i) => {
    const role = roleOf(el);
    const id = messageIdOf(el) ?? `message-${i + 1}`;
    let content: string;
    if (role === 'user') {
      content = plainText(el.querySelector(SELECTORS.userBubble) ?? el);
    } else {
      const body = el.querySelector(SELECTORS.responseBody) ?? el.querySelector(SELECTORS.markdown) ?? el;
      content = elementToMarkdown(body);
    }
    if (!content.trim()) {
      throw new CaptureError(`Message ${i + 1} came out empty, so the conversation was not saved.`, 'empty-message');
    }
    return {
      id,
      role,
      content,
      model: el.getAttribute('data-message-model-slug')?.slice(0, 100) || undefined,
    } satisfies Message;
  });
}

export const chatgptAdapter: ProviderAdapter = {
  provider: 'chatgpt',
  matches: (url) => HOSTS.has(url.hostname),
  conversationIdFromUrl: (url) => CONVERSATION_PATH.exec(url.pathname)?.[2] ?? null,
  title: (ctx) => stripTitleSuffix(ctx.document.title, ['ChatGPT']),
  assertReady(ctx) {
    if (ctx.document.querySelector(SELECTORS.stop) || ctx.document.querySelector(SELECTORS.streaming)) {
      throw new CaptureError('ChatGPT is still writing a reply. Save again when it finishes.', 'still-writing');
    }
  },
  strategies: [
    {
      name: 'page-dom',
      async run(ctx: PageContext): Promise<StrategyResult | null> {
        const sourceId = chatgptAdapter.conversationIdFromUrl(ctx.url);
        if (!sourceId) return null;
        const messages = readMessages(ctx.document);
        const firstUser = messages.find((m) => m.role === 'user');
        const conversation: Conversation = {
          id: conversationId('chatgpt', sourceId),
          provider: 'chatgpt',
          sourceId,
          kind: 'conversation',
          title: cleanTitle(chatgptAdapter.title(ctx) || (firstUser ? firstLine(firstUser.content) : '')),
          url: `https://chatgpt.com/${CONVERSATION_PATH.exec(ctx.url.pathname)?.[1] === 'share' ? 'share' : 'c'}/${encodeURIComponent(sourceId)}`,
          savedAt: ctx.now(),
          capturedVia: 'page-dom',
          messages,
          schemaVersion: 1,
        };
        return { conversation, warnings: chatgptGaps(ctx.document) };
      },
    },
  ],
  messageSelector: SELECTORS.message,
  messageIdOf,
  messageRole: (el) => (roleOf(el) === 'user' ? 'user' : 'assistant'),
};
