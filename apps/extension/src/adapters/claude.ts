import { claudeConversationToModel, currentBranch, type ClaudeConversation } from '@yapshelf/core/import/claude';
import { cleanTitle, conversationId, type Conversation, type Message } from '@yapshelf/core/schema';
import { firstLine, outermost, plainText, stripTitleSuffix } from './dom';
import { elementToMarkdown } from './html-to-markdown';
import { CaptureError, type PageContext, type ProviderAdapter, type StrategyResult } from './types';

/**
 * Claude adapter.
 *
 * 1. Page data: the JSON claude.ai itself loads for the open conversation, requested
 *    from the same origin with the user's existing session. Only the one open
 *    conversation is requested; cookies and tokens are never read.
 * 2. Page attributes: `data-testid="user-message"` for the user's messages and
 *    `data-is-streaming` on Claude's replies. No generated class names.
 */

const HOST = 'claude.ai';
const CONVERSATION_PATH = /^\/chat\/([0-9a-fA-F-]{36})(?:\/|$)/;

export const SELECTORS = {
  user: '[data-testid="user-message"]',
  assistant: '[data-is-streaming]',
  streaming: '[data-is-streaming="true"]',
} as const;

const REQUEST_TIMEOUT_MS = 10_000;

async function getJson(ctx: PageContext, path: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await ctx.fetch(new URL(path, ctx.url.origin).toString(), {
      credentials: 'include',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function organizationIds(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  const orgs = data.filter(
    (o): o is { uuid: string; capabilities?: unknown } =>
      !!o && typeof o === 'object' && typeof (o as { uuid?: unknown }).uuid === 'string',
  );
  // Organizations with chat first; the order is otherwise the server's.
  const withChat = (o: { capabilities?: unknown }) =>
    Array.isArray(o.capabilities) && o.capabilities.includes('chat') ? 0 : 1;
  return [...orgs].sort((a, b) => withChat(a) - withChat(b)).map((o) => o.uuid).slice(0, 10);
}

const UUID = /^[0-9a-fA-F-]{36}$/;

/** Messages on the current branch that produced no text (attachments only, tool calls). */
export function claudeDroppedMessages(raw: ClaudeConversation, kept: number): string[] {
  const onBranch = currentBranch(raw.chat_messages ?? [], raw.current_leaf_message_uuid ?? undefined).length;
  const dropped = onBranch - kept;
  if (dropped <= 0) return [];
  return [
    `${dropped === 1 ? '1 message' : `${dropped} messages`} had no text that could be saved (for example only a file or a tool call) and ${dropped === 1 ? 'was' : 'were'} left out.`,
  ];
}

/**
 * Claude's replies and your messages alternate. Two in a row from the same side means a
 * message between them was not on the page (or could not be read).
 */
export function claudeDomGaps(messages: Pick<Message, 'role'>[]): string[] {
  let missing = 0;
  for (let i = 1; i < messages.length; i++) {
    if (messages[i]!.role === messages[i - 1]!.role) missing++;
  }
  if (missing === 0) return [];
  return [
    `${missing === 1 ? '1 message seems' : `${missing} messages seem`} to be missing from the page, so this copy is incomplete. Scroll through the whole chat and save again, or import your Claude export for a full copy.`,
  ];
}

async function fromPageData(ctx: PageContext): Promise<StrategyResult | null> {
  const sourceId = claudeAdapter.conversationIdFromUrl(ctx.url);
  if (!sourceId) return null;
  const orgs = organizationIds(await getJson(ctx, '/api/organizations')).filter((id) => UUID.test(id));
  for (const org of orgs) {
    const data = await getJson(
      ctx,
      `/api/organizations/${org}/chat_conversations/${sourceId}?tree=True&rendering_mode=messages&render_all_tools=true`,
    );
    if (!data || typeof data !== 'object') continue;
    const raw = data as ClaudeConversation;
    if (raw.uuid !== sourceId) continue;
    const conversation = claudeConversationToModel(raw, ctx.now(), 'page-data');
    if (!conversation) return null;
    return { conversation, warnings: claudeDroppedMessages(raw, conversation.messages.length) };
  }
  return null;
}

function fromPageDom(ctx: PageContext): StrategyResult | null {
  const sourceId = claudeAdapter.conversationIdFromUrl(ctx.url);
  if (!sourceId) return null;
  const elements = outermost(Array.from(ctx.document.querySelectorAll(`${SELECTORS.user}, ${SELECTORS.assistant}`)));
  if (elements.length === 0) {
    throw new CaptureError(
      'No messages were found on this page. If Claude has changed its layout, import your Claude export instead.',
      'no-messages',
    );
  }
  const messages: Message[] = elements.map((el, i) => {
    const isUser = el.matches(SELECTORS.user);
    const content = isUser ? plainText(el) : elementToMarkdown(el);
    if (!content.trim()) {
      throw new CaptureError(`Message ${i + 1} came out empty, so the conversation was not saved.`, 'empty-message');
    }
    return { id: `${sourceId}-${i + 1}`, role: isUser ? 'user' : 'assistant', content } satisfies Message;
  });
  if (!messages.some((m) => m.role === 'user') || !messages.some((m) => m.role === 'assistant')) {
    throw new CaptureError(
      'Only part of this conversation could be read from the page, so it was not saved. Scroll to load it and try again.',
      'page-changed',
    );
  }
  const firstUser = messages.find((m) => m.role === 'user');
  const conversation: Conversation = {
    id: conversationId('claude', sourceId),
    provider: 'claude',
    sourceId,
    kind: 'conversation',
    title: cleanTitle(claudeAdapter.title(ctx) || (firstUser ? firstLine(firstUser.content) : '')),
    url: `https://claude.ai/chat/${sourceId}`,
    savedAt: ctx.now(),
    capturedVia: 'page-dom',
    messages,
    schemaVersion: 1,
  };
  return { conversation, warnings: claudeDomGaps(messages) };
}

export const claudeAdapter: ProviderAdapter = {
  provider: 'claude',
  matches: (url) => url.hostname === HOST,
  conversationIdFromUrl: (url) => CONVERSATION_PATH.exec(url.pathname)?.[1]?.toLowerCase() ?? null,
  title: (ctx) => stripTitleSuffix(ctx.document.title, ['Claude']),
  assertReady(ctx) {
    if (ctx.document.querySelector(SELECTORS.streaming)) {
      throw new CaptureError('Claude is still writing a reply. Save again when it finishes.', 'still-writing');
    }
  },
  strategies: [
    { name: 'page-data', run: fromPageData },
    { name: 'page-dom', run: async (ctx) => fromPageDom(ctx) },
  ],
  messageSelector: `${SELECTORS.user}, ${SELECTORS.assistant}`,
  messageRole: (el) => (el.matches(SELECTORS.user) ? 'user' : 'assistant'),
};
