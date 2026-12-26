import {
  claudeConversationToModel,
  currentBranch,
  renderClaudeContent,
  type ClaudeConversation,
  type ClaudeMessage,
} from '@yapshelf/core/import/claude';
import { cleanTitle, conversationId, type Conversation, type Message } from '@yapshelf/core/schema';
import { firstLine, outermost, stripTitleSuffix } from './dom';
import { turnMarkdown } from './html-to-markdown';
import { APPROXIMATE_WARNING, structuralMessages } from './structure';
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
  const withChat = (o: { capabilities?: unknown }) => (Array.isArray(o.capabilities) && o.capabilities.includes('chat') ? 0 : 1);
  return [...orgs]
    .sort((a, b) => withChat(a) - withChat(b))
    .map((o) => o.uuid)
    .slice(0, 10);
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
    `${missing === 1 ? '1 message seems' : `${missing} messages seem`} to be missing from the page so this copy is incomplete. Scroll through the whole chat and save again or import your Claude export for a full copy.`,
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
    if (!Array.isArray(raw.chat_messages)) continue;
    // Attach rendered sources before parsing so an image-only turn keeps its UUID.
    const branch = currentBranch(raw.chat_messages, raw.current_leaf_message_uuid ?? undefined);
    branch.forEach(showUploads);
    const turns = outermost(Array.from(ctx.document.querySelectorAll(SELECTORS.user + ', ' + SELECTORS.assistant)));
    const aligned =
      branch.length === turns.length &&
      turns.every((el, i) => branch[i]?.sender === (el.matches(SELECTORS.user) ? 'human' : 'assistant'));
    for (const [i, el] of turns.entries()) {
      if (!el.querySelector('a[href],img')) continue;
      const user = el.matches(SELECTORS.user);
      const id = el.getAttribute('data-message-id') ?? el.closest('[data-message-uuid]')?.getAttribute('data-message-uuid');
      const msg = id ? branch.find((m) => m.uuid === id) : aligned ? branch[i] : undefined;
      if (!msg || msg.sender !== (user ? 'human' : 'assistant')) continue;
      const md = turnMarkdown(el, ctx.url.href, user);
      const original = renderClaudeContent(msg);
      const links = new Map<string, string>();
      for (const match of md.matchAll(/!?\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (!original.includes(match[2]!)) links.set(match[2]!, match[0]);
      }
      // A linked thumbnail has two destinations. Keep the surrounding link too.
      for (const match of md.matchAll(/\)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (!original.includes(match[1]!)) links.set(match[1]!, '[Source](' + match[1] + ')');
      }
      if (links.size) {
        msg.text = [original, ...links.values()].filter(Boolean).join('\n\n');
        msg.content = [];
        msg.files = [];
        msg.attachments = [];
      }
    }
    const conversation = claudeConversationToModel(raw, ctx.now(), 'page-data');
    if (!conversation) return null;
    return { conversation, warnings: claudeDroppedMessages(raw, conversation.messages.length) };
  }
  return null;
}

const PREVIEW_PATH = /^\/api\/(?:organizations\/)?[\da-f-]{36}\/files\/[\da-f-]{36}\/preview$/i;

/**
 * Puts uploaded pictures into the message as image links. The page draws them outside the message
 * from a temporary address, so the chat data is the only place with a lasting one. Only Claude's
 * own preview address is accepted; any other file stays listed by name.
 */
function showUploads(msg: ClaudeMessage) {
  const isPicture = (f: NonNullable<ClaudeMessage['files']>[number] | null) =>
    f?.file_kind === 'image' && typeof f.preview_url === 'string' && PREVIEW_PATH.test(f.preview_url);
  const files = Array.isArray(msg.files) ? msg.files : [];
  const pictures = files.filter(isPicture);
  if (!pictures.length) return;
  const body = renderClaudeContent({ ...msg, files: [], attachments: [] });
  const links = pictures.map((f) => {
    const name = String(f.file_name ?? '').replace(/[[\]\\]/g, '').replace(/\s+/g, ' ').trim() || 'image';
    return `![${name}](https://${HOST}${f.preview_url})`;
  });
  msg.text = [...links, body].filter(Boolean).join('\n\n');
  msg.content = [];
  msg.files = files.filter((f) => !isPicture(f));
}

function fromPageDom(ctx: PageContext): StrategyResult | null {
  const sourceId = claudeAdapter.conversationIdFromUrl(ctx.url);
  if (!sourceId) return null;
  const elements = outermost(Array.from(ctx.document.querySelectorAll(`${SELECTORS.user}, ${SELECTORS.assistant}`)));
  if (elements.length === 0) {
    // The markup above is gone: read turns from the page's screen-reader labels instead.
    const turns = structuralMessages(ctx.document, ctx.url.href);
    if (turns.some((t) => t.role === 'user') && turns.some((t) => t.role === 'assistant')) {
      const messages: Message[] = turns.map((t, i) => ({ id: `${sourceId}-${i + 1}`, role: t.role, content: t.content }));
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
      return { conversation, warnings: [APPROXIMATE_WARNING] };
    }
    throw new CaptureError(
      'No messages were found on this page. If Claude has changed its layout, import your Claude export instead.',
      'no-messages',
    );
  }
  const messages: Message[] = elements.map((el, i) => {
    const isUser = el.matches(SELECTORS.user);
    const content = turnMarkdown(el, ctx.url.href, isUser);
    if (!content.trim()) {
      throw new CaptureError(`Message ${i + 1} came out empty so the conversation was not saved.`, 'empty-message');
    }
    return { id: `${sourceId}-${i + 1}`, role: isUser ? 'user' : 'assistant', content } satisfies Message;
  });
  if (!messages.some((m) => m.role === 'user') || !messages.some((m) => m.role === 'assistant')) {
    throw new CaptureError(
      'Only part of this conversation could be read from the page so it was not saved. Scroll to load it and try again.',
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
