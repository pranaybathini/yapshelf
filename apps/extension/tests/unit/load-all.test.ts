// @vitest-environment happy-dom
import { loadWholeChat } from '../../src/adapters/load-all';
import { capture } from '../../src/adapters/capture';
import type { PageContext } from '../../src/adapters/types';

/** A page that shows the newest 3 messages and adds 3 older ones each time it is scrolled to the top. */
function lazyPage(total: number) {
  document.body.innerHTML = '<main id="list"></main>';
  const list = document.getElementById('list')!;
  let shown = 0;
  const addOlder = () => {
    const next = Math.min(total, shown + 3);
    for (let i = total - next; i < total - shown; i++) {
      const m = document.createElement('div');
      m.className = 'msg';
      m.id = `m${i}`;
      list.prepend(m);
    }
    shown = next;
  };
  addOlder();
  const scroller = document.scrollingElement as HTMLElement;
  let top = 100;
  Object.defineProperty(scroller, 'scrollTop', {
    configurable: true,
    get: () => top,
    set: (v: number) => {
      top = v;
      if (v === 0) addOlder();
    },
  });
  Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 1000 + shown * 50 });
  return { count: () => document.querySelectorAll('.msg').length, top: () => top };
}

const instant = { sleep: async () => undefined, settleMs: 0 };

describe('loadWholeChat', () => {
  it('scrolls up until every older message has loaded, then stops', async () => {
    const page = lazyPage(14);
    const r = await loadWholeChat(document, { messageSelector: '.msg', ...instant });
    expect(r).toMatchObject({ before: 3, after: 14, stopped: 'done' });
    expect(page.count()).toBe(14);
  });

  it('puts the page back where it was, measured from the bottom', async () => {
    const page = lazyPage(9);
    const scroller = document.scrollingElement as HTMLElement;
    const fromBottomBefore = scroller.scrollHeight - page.top();
    await loadWholeChat(document, { messageSelector: '.msg', ...instant });
    expect(scroller.scrollHeight - page.top()).toBe(fromBottomBefore);
  });

  it('does nothing extra when everything is already there', async () => {
    lazyPage(2);
    const r = await loadWholeChat(document, { messageSelector: '.msg', ...instant });
    expect(r).toMatchObject({ before: 2, after: 2, stopped: 'done' });
    expect(r.rounds).toBeLessThanOrEqual(3);
  });

  it('stops at the round limit and when cancelled', async () => {
    lazyPage(500);
    expect((await loadWholeChat(document, { messageSelector: '.msg', maxRounds: 4, ...instant })).stopped).toBe('limit');
    lazyPage(500);
    const ctl = new AbortController();
    ctl.abort();
    expect((await loadWholeChat(document, { messageSelector: '.msg', signal: ctl.signal, ...instant })).stopped).toBe('cancelled');
  });

  it('reports progress', async () => {
    lazyPage(8);
    const seen: number[] = [];
    await loadWholeChat(document, { messageSelector: '.msg', onProgress: (n) => seen.push(n), ...instant });
    expect(seen[0]).toBe(6);
    expect(seen.at(-1)).toBe(8);
  });
});

describe('a chat that starts with a reply', () => {
  const ctx = (html: string): PageContext => ({
    url: new URL('https://chatgpt.com/c/6759e1a2-3b4c-8000-9d1e-0f1a2b3c4d5e'),
    document: new DOMParser().parseFromString(html, 'text/html'),
    fetch: async () => new Response('', { status: 404 }),
    now: () => 1,
  });
  const page = (turns: string) => `<html><head><title>Chat - ChatGPT</title></head><body><main>${turns}</main></body></html>`;
  const user = (id: string, text: string) => `<div data-message-author-role="user" data-message-id="${id}"><div>${text}</div></div>`;
  const bot = (id: string, text: string) => `<div data-message-author-role="assistant" data-message-id="${id}"><div class="markdown"><p>${text}</p></div></div>`;

  it('warns that the beginning was probably not loaded', async () => {
    const r = await capture(ctx(page(bot('a1', 'Sure, here is more.') + user('u2', 'Thanks') + bot('a2', 'Welcome'))));
    expect(r.complete).toBe(false);
    expect(r.warnings.join(' ')).toMatch(/starts with a reply/);
  });

  it('is quiet for a normal chat', async () => {
    const r = await capture(ctx(page(user('u1', 'Hello') + bot('a1', 'Hi'))));
    expect(r.complete).toBe(true);
  });
});

describe('loadWholeChat timing', () => {
  it('finishes quickly when the whole chat is already on the page, and still loads older parts when it is not', async () => {
    lazyPage(2);
    let t = performance.now();
    const done = await loadWholeChat(document, { messageSelector: '.msg', isAtStart: () => true });
    expect(done).toMatchObject({ before: 2, after: 2, stopped: 'done', rounds: 0 });
    expect(performance.now() - t).toBeLessThan(600);

    // A page that adds older messages after a short delay, as the real sites do.
    lazyPage(6);
    const list = document.getElementById('list')!;
    const scroller = document.scrollingElement as HTMLElement;
    const original = Object.getOwnPropertyDescriptor(scroller, 'scrollTop')!;
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: original.get,
      set(v: number) {
        original.set!.call(scroller, v);
        if (v === 0 && list.children.length < 6) {
          setTimeout(() => {
            for (let i = 0; i < 3 && list.children.length < 6; i++) {
              const m = document.createElement('div');
              m.className = 'msg';
              list.prepend(m);
            }
          }, 40);
        }
      },
    });
    t = performance.now();
    const r = await loadWholeChat(document, { messageSelector: '.msg', isAtStart: () => list.children.length >= 6 });
    expect(r.after).toBe(6);
    expect(performance.now() - t).toBeLessThan(3_000);
  });
});
