/**
 * Long chats load in pieces: the page shows the newest part and fetches older turns as you scroll
 * up. Saving at that moment would keep only what is on screen. `loadWholeChat` scrolls to the top
 * until nothing new appears, then puts the page back where the reader was.
 *
 * It only scrolls and reads the page. It can be cancelled, and it stops after a fixed number of
 * rounds or seconds so a page that never settles cannot hold the save forever.
 */

export interface LoadAllOptions {
  /** Matches every message element on the page. */
  messageSelector: string;
  /** How long the page must stay unchanged after a scroll before it counts as settled. Default 120 ms. */
  settleMs?: number;
  /** The longest to wait for one scroll to settle. Default 1,500 ms. */
  maxSettleMs?: number;
  /** Quiet rounds in a row, at the top, before it counts as fully loaded. Default 2. */
  quietRounds?: number;
  maxRounds?: number;
  maxMs?: number;
  signal?: AbortSignal;
  onProgress?: (messages: number) => void;
  /** For tests: replaces the wait for the page to settle. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface LoadAllResult {
  before: number;
  after: number;
  rounds: number;
  /** `done`: nothing more appeared at the top. `limit`: it stopped early. `cancelled`: asked to stop. */
  stopped: 'done' | 'limit' | 'cancelled' | 'no-scroller';
}

/** The nearest ancestor that scrolls, or the page itself. */
export function scrollerOf(el: Element | null): HTMLElement | null {
  for (let at: Element | null = el?.parentElement ?? null; at; at = at.parentElement) {
    const style = getComputedStyle(at);
    if (/(auto|scroll|overlay)/.test(style.overflowY) && at.scrollHeight > at.clientHeight) return at as HTMLElement;
  }
  return (el?.ownerDocument.scrollingElement as HTMLElement | null) ?? null;
}

export async function loadWholeChat(doc: Document, opts: LoadAllOptions): Promise<LoadAllResult> {
  const { messageSelector, settleMs = 120, maxSettleMs = 1_500, quietRounds = 2, maxRounds = 120, maxMs = 30_000 } = opts;
  const now = opts.now ?? (() => Date.now());
  const count = () => doc.querySelectorAll(messageSelector).length;
  const before = count();
  const scroller = scrollerOf(doc.querySelector(messageSelector));
  if (!scroller) return { before, after: before, rounds: 0, stopped: 'no-scroller' };

  const startedAt = now();
  const fromBottom = scroller.scrollHeight - scroller.scrollTop;
  let last = before;
  let quiet = 0;
  let rounds = 0;
  let stopped: LoadAllResult['stopped'] = 'done';
  try {
    while (true) {
      if (opts.signal?.aborted) {
        stopped = 'cancelled';
        break;
      }
      if (rounds >= maxRounds || now() - startedAt > maxMs) {
        stopped = 'limit';
        break;
      }
      rounds++;
      scroller.scrollTop = 0;
      const changes = opts.sleep ? (await opts.sleep(settleMs), 1) : await settled(doc, settleMs, maxSettleMs);
      const n = count();
      opts.onProgress?.(n);
      if (n > last) {
        last = n;
        quiet = 0;
      } else if (scroller.scrollTop <= 1) {
        // Nothing changed at all after the first scroll: the whole chat was already on the page.
        if (rounds === 1 && changes === 0) break;
        if (++quiet >= quietRounds) break;
      }
    }
  } finally {
    // Back to where the reader was, measured from the bottom because older turns were added above.
    scroller.scrollTop = Math.max(0, scroller.scrollHeight - fromBottom);
  }
  return { before, after: count(), rounds, stopped };
}

/**
 * Resolves once the page has had no DOM changes for `quietMs`, or after `maxMs`. Resolves with how
 * many change batches it saw, so a page that did nothing returns 0 after just `quietMs`.
 */
function settled(doc: Document, quietMs: number, maxMs: number): Promise<number> {
  return new Promise((resolve) => {
    let changes = 0;
    let quietTimer = setTimeout(done, quietMs);
    const limit = setTimeout(done, maxMs);
    const view = doc.defaultView;
    const Observer = view?.MutationObserver ?? MutationObserver;
    const observer = new Observer(() => {
      changes++;
      clearTimeout(quietTimer);
      quietTimer = setTimeout(done, quietMs);
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    function done() {
      clearTimeout(quietTimer);
      clearTimeout(limit);
      observer.disconnect();
      resolve(changes);
    }
  });
}
