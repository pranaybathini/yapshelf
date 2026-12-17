// @vitest-environment happy-dom
import { loadWholeChat } from '../../src/adapters/load-all';

/** Older turns arrive `delay` ms after the scroll reaches the top, like a network fetch. */
function slowPage(total: number, delay: number) {
  document.body.innerHTML = '<main id="list"></main>';
  const list = document.getElementById('list')!;
  let shown = 0;
  let pending = false;
  const addOlder = () => {
    const next = Math.min(total, shown + 5);
    for (let i = total - next; i < total - shown; i++) {
      const m = document.createElement('div');
      m.className = 'msg';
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
      if (v === 0 && !pending && shown < total) {
        pending = true;
        setTimeout(() => { addOlder(); pending = false; }, delay);
      }
    },
  });
  Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 1000 + shown * 50 });
  return () => document.querySelectorAll('.msg').length;
}

it('a long chat loads completely when older turns take 400 ms to arrive', async () => {
  const count = slowPage(40, 400);
  await loadWholeChat(document, { messageSelector: '.msg' });
  expect(count()).toBe(40);
}, 60_000);
