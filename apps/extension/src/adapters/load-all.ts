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
  /** How long the page must stay unchanged after new messages appear before the next scroll. Default 150 ms. */
  settleMs?: number;
  /**
   * How long to keep waiting at the top for older messages to arrive before deciding there are
   * none. Fetching them can take seconds on a slow connection, so this is generous. Default 3,000 ms.
   */
  patienceMs?: number;
  /**
   * True when the page already shows the very start of the chat, so no waiting is needed. Without
   * it the loop cannot tell a finished chat from one that is still fetching, and waits `patienceMs`.
   */
  isAtStart?: () => boolean;
  /** Leave the first window mounted for a caller that will scan downward. */
  keepAtTop?: boolean;
  maxRounds?: number;
  /** The longest the whole load may take. Default 3 minutes; it stops sooner when nothing more arrives. */
  maxMs?: number;
  signal?: AbortSignal;
  onProgress?: (messages: number) => void;
  /** For tests: replaces the real waits. Called with the number of ms to wait. */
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

const POLL_MS = 100;

export async function loadWholeChat(doc: Document, opts: LoadAllOptions): Promise<LoadAllResult> {
  const { messageSelector, settleMs = 150, patienceMs = 3_000, maxRounds = 5_000, maxMs = 180_000 } = opts;
  const now = opts.now ?? (() => Date.now());
  const wait = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const count = () => doc.querySelectorAll(messageSelector).length;
  const before = count();
  const scroller = scrollerOf(doc.querySelector(messageSelector));
  if (!scroller) return { before, after: before, rounds: 0, stopped: 'no-scroller' };

  const startedAt = now();
  const fromBottom = scroller.scrollHeight - scroller.scrollTop;
  let last = before;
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
      if (opts.isAtStart?.()) break;
      rounds++;
      // Step off the top and back so a page that only reacts to a scroll event sees one every round.
      if (scroller.scrollTop <= 1) scroller.scrollTop = 2;
      scroller.scrollTop = 0;
      // Older turns come from the network, so keep waiting while the page is still at the top.
      const height = scroller.scrollHeight;
      let waited = 0;
      while (waited < patienceMs && !opts.isAtStart?.() && count() <= last && scroller.scrollHeight === height && !opts.signal?.aborted) {
        await wait(POLL_MS);
        waited += POLL_MS;
      }
      if (!opts.isAtStart?.() && count() <= last && scroller.scrollHeight === height) break; // nothing arrived in time: this is the top
      // Something arrived: let the whole batch land before counting.
      await wait(settleMs);
      if (opts.isAtStart?.()) {
        opts.onProgress?.(count());
        break;
      }
      const n = count();
      opts.onProgress?.(n);
      if (n > last) last = n;
    }
  } finally {
    // Back to where the reader was, measured from the bottom because older turns were added above.
    if (!opts.keepAtTop) scroller.scrollTop = Math.max(0, scroller.scrollHeight - fromBottom);
  }
  return { before, after: count(), rounds, stopped };
}
