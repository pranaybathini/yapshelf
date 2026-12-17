// @vitest-environment happy-dom
import { chatgptPageHtmlV2, claudePageHtml } from '@yapshelf/core/testing/data';
import type { Conversation } from '@yapshelf/core/schema';
import { capture } from '../../src/adapters/capture';
import { coverageWarning } from '../../src/adapters/coverage';
import { layoutReport } from '../../src/adapters/layout-report';
import { structuralMessages } from '../../src/adapters/structure';
import type { PageContext } from '../../src/adapters/types';

const CHATGPT = 'https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e';
const ctx = (html: string, url = CHATGPT): PageContext => {
  document.documentElement.innerHTML = html.replace(/^[\s\S]*?<html[^>]*>|<\/html>\s*$/g, '');
  return { url: new URL(url), document, fetch: (async () => new Response('', { status: 404 })) as typeof fetch, now: () => 1 };
};
const conv = (...contents: string[]): Conversation => ({
  id: 'chatgpt:abc12345', provider: 'chatgpt', sourceId: 'abc12345', kind: 'conversation', title: 'T', savedAt: 1, capturedVia: 'page-dom', schemaVersion: 1,
  messages: contents.map((content, i) => ({ id: `m${i}`, role: i % 2 ? 'assistant' : 'user', content })),
});

describe('coverage check', () => {
  const long = 'word '.repeat(80);
  const page = `<body><main><div class="m">${long}</div><div class="m">${long}</div></main></body>`;
  it('is quiet when the copy holds what the page shows, even with Markdown added', () => {
    ctx(`<html>${page}</html>`);
    expect(coverageWarning(document, '.m', conv(long, `**${long}**`))).toBeNull();
  });
  it('warns when a large part of the page text was not saved', () => {
    ctx(`<html>${page}</html>`);
    expect(coverageWarning(document, '.m', conv(long, 'word word'))).toMatch(/only about \d+%/);
  });
  it('ignores buttons, hidden labels and short pages', () => {
    ctx('<html><body><main><div class="m">hi<button>Copy code and a lot more words here</button></div></main></body></html>');
    expect(coverageWarning(document, '.m', conv('hi'))).toBeNull();
  });
  it('is part of capture(): a message type the adapter drops makes the copy incomplete', async () => {
    const filler = 'unread '.repeat(150);
    // Two real messages, and a third block inside the same chat area that no selector recognises.
    const c = ctx(`<html><head><title>T - ChatGPT</title></head><body><main>
      <div data-message-author-role="user" data-message-id="u1"><div>Hi there</div></div>
      <div data-message-author-role="assistant" data-message-id="a1"><div class="markdown"><p>Hello</p></div></div>
      <div data-testid="conversation-turn-3"><section>${filler}</section></div>
    </main></body></html>`);
    const r = await capture(c);
    expect(r.complete).toBe(false);
    expect(r.warnings.join(' ')).toMatch(/only about \d+% of the text/);
  });
});

describe('structure-based reader', () => {
  it('reads turns from their screen-reader labels alone, with no known attributes', () => {
    ctx(`<html><body><main>
      <section><h4 class="sr-only">You said:</h4><div>How do I sort a list?</div></section>
      <section><h4 class="sr-only">ChatGPT said:</h4><div><p>Use <code>sorted()</code>.</p></div></section>
    </main></body></html>`);
    const turns = structuralMessages(document);
    expect(turns.map((t) => t.role)).toEqual(['user', 'assistant']);
    expect(turns[0]!.content).toBe('How do I sort a list?');
    expect(turns[1]!.content).toBe('Use `sorted()`.');
  });
  it('finds nothing on a page without such labels', () => {
    ctx('<html><body><main><h2>Settings</h2><p>Nothing here</p></main></body></html>');
    expect(structuralMessages(document)).toEqual([]);
  });
  it('saves a chat whose markup the adapter no longer recognises, labelled as approximate', async () => {
    const c = ctx(`<html><head><title>Sorting - ChatGPT</title></head><body><main>
      <div class="zz1"><h4 class="sr-only">You said:</h4><div>How do I sort a list?</div></div>
      <div class="zz2"><h4 class="sr-only">ChatGPT said:</h4><div><p>Use sorted().</p></div></div>
    </main></body></html>`);
    const r = await capture(c);
    expect(r.conversation.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(r.complete).toBe(false);
    expect(r.warnings.join(' ')).toMatch(/backup method/);
  });
  it('still refuses a page with no recognisable messages', async () => {
    const c = ctx('<html><body><main><p>Nothing</p></main></body></html>');
    await expect(capture(c)).rejects.toThrow(/No messages were found/);
  });
});

describe('layout report', () => {
  it('describes structure without any conversation text or ids', () => {
    ctx(chatgptPageHtmlV2());
    const report = layoutReport(document, '[data-accepted-prompt-id], [data-chatgpt-assistant-response]', { host: 'chatgpt.com', version: '0.1.0' });
    expect(report).toMatch(/message selector matched: 2 elements/);
    expect(report).toMatch(/data-conversation-role="user"/);
    expect(report).not.toMatch(/count words|HashMap|uuu-1|aaa-2|Keep it short/i);
  });
  it('works when nothing matched and collapses repeats', () => {
    ctx(`<html><body><main>${'<div data-testid="turn-1"><p>x</p></div>'.repeat(30)}</main></body></html>`);
    const report = layoutReport(document, '.nothing', { host: 'claude.ai', version: '0.1.0' });
    expect(report).toMatch(/matched: 0 elements/);
    expect(report).toMatch(/×29 more like it/);
  });
  it('ignores an invalid selector', () => {
    ctx(claudePageHtml());
    expect(layoutReport(document, '[[bad', { host: 'claude.ai', version: '0.1.0' })).toMatch(/matched: -1/);
  });
});
