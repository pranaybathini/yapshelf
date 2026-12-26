// @vitest-environment happy-dom
import { capture } from '../../src/adapters/capture';
import { chatgptAdapter, chatgptGaps } from '../../src/adapters/chatgpt';
import { claudeAdapter, claudeDomGaps } from '../../src/adapters/claude';
import { findMessageElement, liveMessageUrl, locateMessage, messageIdFromHash, selectionTarget } from '../../src/adapters/locate';
import type { PageContext } from '../../src/adapters/types';
import { createHighlighter } from '../../src/highlights/inline';
import { jumpToMessage } from '../../src/highlights/jump';
import { findPassage, loosen, matchTarget } from '../../src/highlights/match';
import { claudeConversationToModel, type ClaudeConversation } from '@yapshelf/core/import/claude';
import {
  chatgptPageHtml,
  CLAUDE_ORG,
  CLAUDE_PAGE_ID,
  claudeOrganizations,
  claudePageConversation,
  claudePageHtml,
} from '@yapshelf/core/testing/data';

const CHATGPT_URL = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
const CLAUDE_URL = `https://claude.ai/chat/${CLAUDE_PAGE_ID}`;

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function ctx(url: string, html: string, fetchImpl?: typeof fetch): PageContext {
  return { url: new URL(url), document: parse(html), fetch: fetchImpl ?? (async () => new Response('', { status: 404 })), now: () => 1 };
}

describe('partial-capture detection', () => {
  it('reports a complete ChatGPT page as complete', async () => {
    const r = await capture(ctx(CHATGPT_URL, chatgptPageHtml()));
    expect(r).toMatchObject({ complete: true, warnings: [] });
  });

  it('notices ChatGPT turns that were never loaded and turns with no readable text', async () => {
    const html = chatgptPageHtml()
      .replace('conversation-turn-2', 'conversation-turn-5')
      .replace('</main>', '<article data-testid="conversation-turn-6"><div><img alt="chart" src="https://x.test/a.png"></div></article></main>');
    const r = await capture(ctx(CHATGPT_URL, html));
    expect(r.complete).toBe(false);
    expect(r.warnings).toEqual([expect.stringMatching(/^3 parts of this chat were not loaded/), expect.stringMatching(/^1 part of this chat had no text/)]);
    expect(r.conversation.messages).toHaveLength(2);
    expect(chatgptGaps(parse(chatgptPageHtml()))).toEqual([]);
  });

  it('notices a missing Claude reply in the page layout', async () => {
    const page = claudePageHtml();
    const start = page.indexOf('<div data-test-render-count="1"><div data-is-streaming="false" class="group relative">');
    const end = page.indexOf('</div></div>', page.indexOf('Retry</button>')) + '</div></div>'.length;
    const html = page.slice(0, start) + page.slice(end);
    const r = await capture(ctx(CLAUDE_URL, html));
    expect(r.conversation.capturedVia).toBe('page-dom');
    expect(r.conversation.messages.map((m) => m.role)).toEqual(['user', 'user', 'assistant']);
    expect(r).toMatchObject({ complete: false, warnings: [expect.stringMatching(/^1 message seems to be missing/)] });
    expect(claudeDomGaps([{ role: 'user' }, { role: 'assistant' }])).toEqual([]);
  });

  it('notices Claude page-data messages that had no text', async () => {
    const data = structuredClone(claudePageConversation) as ClaudeConversation & { chat_messages: Record<string, unknown>[] };
    data.chat_messages.push({ uuid: 'p-file', parent_message_uuid: 'p-a1', index: 2, sender: 'human', text: '', content: [], created_at: '2026-12-01T09:05:00Z' });
    data.chat_messages.find((m) => m.uuid === 'p-u2')!.parent_message_uuid = 'p-file';
    const routes: Record<string, unknown> = {
      '/api/organizations': claudeOrganizations,
      [`/api/organizations/${CLAUDE_ORG}/chat_conversations/${CLAUDE_PAGE_ID}`]: data,
    };
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const body = routes[new URL(String(input)).pathname];
      return body === undefined ? new Response('{}', { status: 404 }) : Response.json(body);
    }) as typeof fetch;
    const r = await capture(ctx(CLAUDE_URL, claudePageHtml(), fetchImpl));
    expect(r.conversation.capturedVia).toBe('page-data');
    expect(r.conversation.messages).toHaveLength(4);
    expect(r).toMatchObject({ complete: false, warnings: [expect.stringMatching(/^1 message had no text/)] });
  });
});

describe('matching a page selection to saved Markdown', () => {
  const conversation = claudeConversationToModel(claudePageConversation as ClaudeConversation, 1, 'page-data')!;

  it('compares letters and digits only', () => {
    expect(loosen('Use a **HashMap**: O(1)!').chars).toBe('useahashmapo1');
    expect(findPassage('Use a **HashMap**:\n\n- Fast lookups', 'HashMap: Fast')).toBe('HashMap**:\n\n- Fast');
    expect(findPassage('| Op | Cost |\n| get | O(1) |', 'Cost get O(1)')).toBe('Cost |\n| get | O(1)');
    expect(findPassage('Café 😀 time', '😀 time')).toBe('😀 time');
    expect(findPassage('anything', '***')).toBeUndefined();
    expect(findPassage('anything', 'missing')).toBeUndefined();
  });

  it('keeps the punctuation that was selected at either end, and nothing more', () => {
    expect(findPassage('Pick the mango tree. Water it.', 'Pick the mango tree.')).toBe('Pick the mango tree.');
    expect(findPassage('Pick the mango tree. Water it.', 'the mango tree')).toBe('the mango tree');
    expect(findPassage('It is yellow (when ripe). Yes.', '(when ripe).')).toBe('(when ripe).');
    expect(findPassage('She said “go now!” twice', '“go now!”')).toBe('“go now!”');
    // Markdown marks opened inside the passage are closed; others stay out.
    expect(findPassage('We will use **quartz**.', 'use quartz.')).toBe('use **quartz**.');
    expect(findPassage('We will **use quartz**.', 'use quartz')).toBe('use quartz');
    expect(findPassage('Run `pnpm test` now', 'Run pnpm test')).toBe('Run `pnpm test`');
  });

  it('prefers the same message id, then the same position and author, then any message', () => {
    expect(matchTarget(conversation, { index: 0, role: 'user', text: '', quote: 'slow' })).toMatchObject({ ok: true, message: { id: 'p-u1' }, passage: 'slow' });
    // Same quote in two messages: the position decides.
    const twice = { ...conversation, messages: [...conversation.messages, { id: 'dup', role: 'user' as const, content: 'My query is slow' }] };
    expect(matchTarget(twice, { index: 4, role: 'user', text: '', quote: 'query is slow' })).toMatchObject({ message: { id: 'dup' } });
    expect(matchTarget(twice, { index: 4, role: 'user', domMessageId: 'p-u1', text: '', quote: 'query is slow' })).toMatchObject({ message: { id: 'p-u1' } });
  });

  it('finds a whole message by id or by its opening text', () => {
    expect(matchTarget(conversation, { index: 9, role: 'assistant', domMessageId: 'p-a2', text: 'zzz' })).toMatchObject({ ok: true, message: { id: 'p-a2' } });
    expect(matchTarget(conversation, { index: 9, role: 'assistant', text: 'Great. Check the plan with EXPLAIN ANALYZE.' })).toMatchObject({
      ok: true,
      message: { id: 'p-a2' },
    });
    expect(matchTarget(conversation, { index: 0, role: 'user', text: 'Something else entirely' })).toMatchObject({ ok: false });
  });
});

describe('finding messages on the live page', () => {
  it('describes the message under a selection, and refuses selections across messages', () => {
    const doc = parse(chatgptPageHtml());
    const user = doc.querySelector('[data-message-author-role="user"] div')!.firstChild!;
    const reply = doc.querySelector('.markdown strong')!.firstChild!;
    const selection = (anchor: Node, focus: Node, text: string) =>
      ({ rangeCount: 1, isCollapsed: false, anchorNode: anchor, focusNode: focus, toString: () => text }) as unknown as Selection;
    expect(selectionTarget(chatgptAdapter, doc, selection(reply, reply, ' HashMap '))).toEqual({
      index: 1,
      role: 'assistant',
      domMessageId: 'bbb-2',
      text: expect.stringContaining('Use a HashMap'),
      quote: 'HashMap',
    });
    expect(selectionTarget(chatgptAdapter, doc, selection(user, reply, 'count words … HashMap'))).toBeNull();
    expect(selectionTarget(chatgptAdapter, doc, selection(doc.body, doc.body, 'x'))).toBeNull();
    expect(locateMessage(chatgptAdapter, doc, user)).toMatchObject({ index: 0 });
  });

  it('finds a saved message by id, or by position for ids made from the page', () => {
    const doc = parse(chatgptPageHtml());
    expect(findMessageElement(chatgptAdapter, doc, 'bbb-2', null)?.getAttribute('data-message-id')).toBe('bbb-2');
    expect(findMessageElement(chatgptAdapter, doc, 'nope', null)).toBeNull();
    const claude = parse(claudePageHtml());
    expect(findMessageElement(claudeAdapter, claude, `${CLAUDE_PAGE_ID}-3`, CLAUDE_PAGE_ID)?.textContent).toContain('Thanks, it is fast now');
    expect(findMessageElement(claudeAdapter, claude, 'p-u2', CLAUDE_PAGE_ID)).toBeNull();
  });

  it('reads and builds #yapshelf-msg links', () => {
    expect(messageIdFromHash('#yapshelf-msg=bbb-2')).toBe('bbb-2');
    expect(messageIdFromHash('#x=1&yapshelf-msg=a%20b')).toBe('a b');
    expect(messageIdFromHash('#yapshelf-msg=%E0%A4%A')).toBeNull();
    expect(messageIdFromHash('#other')).toBeNull();
    expect(liveMessageUrl('https://chatgpt.com/c/abc', 'm 1')).toBe('https://chatgpt.com/c/abc#yapshelf-msg=m%201');
  });

  it('scrolls to the message when it appears, and gives up quietly', async () => {
    const doc = parse('<main></main>');
    let slept = 0;
    const sleep = async () => {
      slept++;
      if (slept === 2) doc.querySelector('main')!.innerHTML = '<div data-message-author-role="user" data-message-id="late">hi</div>';
    };
    expect(await jumpToMessage({ adapter: chatgptAdapter, doc, messageId: 'late', sourceId: null, sleep })).toBe(true);
    expect((doc.querySelector('[data-message-id="late"]') as HTMLElement).style.outline).toContain('solid');
    expect(await jumpToMessage({ adapter: chatgptAdapter, doc, messageId: 'never', sourceId: null, attempts: 3, sleep: async () => {} })).toBe(false);
  });
});

describe('the inline highlight panel', () => {
  it('opens for a selection inside a message and ignores input a page script could fake', async () => {
    document.body.innerHTML = chatgptPageHtml().replace(/^[\s\S]*<body>|<\/body>[\s\S]*$/g, '');
    const strong = document.querySelector('.markdown strong')!;
    const range = document.createRange();
    range.selectNodeContents(strong);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    const save = vi.fn(async () => ({ ok: true, message: 'Saved as Idea.' }));
    const h = createHighlighter({ adapter: chatgptAdapter, doc: document, save });
    expect(h.openPanel()).toBe(true);
    expect(h.root.querySelector('blockquote')?.textContent).toBe(strong.textContent);
    const radios = Array.from(h.root.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(radios.map((r) => r.textContent)).toEqual(['Decision', 'Idea', 'Question', 'Note']);
    // Synthetic clicks (as a page script could send) are ignored.
    radios[1]!.click();
    expect(radios[3]!.getAttribute('aria-checked')).toBe('true');
    // So are synthetic keys; real arrow keys move the choice in the browser.
    radios[3]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(radios[3]!.getAttribute('aria-checked')).toBe('true');
    expect(h.root.querySelector('textarea')).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
    h.destroy();
    expect(document.querySelector('[data-yapshelf]')).toBeNull();
  });

  it('does nothing without a selection inside a message', () => {
    document.body.innerHTML = '<p>outside</p>';
    const h = createHighlighter({ adapter: chatgptAdapter, doc: document, save: async () => ({ ok: true, message: '' }) });
    expect(h.openPanel()).toBe(false);
    h.refresh();
    expect(document.querySelector('[data-yapshelf]')).toBeNull();
    h.destroy();
  });
});
