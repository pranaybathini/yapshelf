import { LIMITS, validateConversation, type Message } from '@yapshelf/core/schema';
import { adapterFor, capture, MAX_WARNINGS } from './capture';
import { chatgptAdapter, chatgptAtStart, messageIdOf, readMessages, SELECTORS, TURN_NUMBER } from './chatgpt';
import { coverageWarning } from './coverage';
import { outermost } from './dom';
import { loadWholeChat, scrollerOf } from './load-all';
import { CaptureError, type CaptureResult, type PageContext } from './types';

const incomplete = 'YapShelf could not verify every message from start to finish. Check the saved copy or import your ChatGPT export.';
const busy = (doc: Document) => !!doc.querySelector('main[aria-busy="true"], main [aria-busy="true"]');
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function partial(result: CaptureResult): CaptureResult {
  return { ...result, complete: false, warnings: [incomplete, ...result.warnings].slice(0, MAX_WARNINGS) };
}

function mounted(doc: Document) {
  return outermost(Array.from(doc.querySelectorAll(SELECTORS.message)));
}

function checkPage(ctx: PageContext) {
  const current = ctx.document.location;
  if (current && current.pathname !== ctx.url.pathname) {
    throw new CaptureError('The conversation changed during capture. Save again.', 'page-changed');
  }
  chatgptAdapter.assertReady(ctx);
}

/** Read each overlapping window before its nodes can be recycled by the site. */
async function scan(ctx: PageContext, scroller: HTMLElement, deadline: number, expected: Set<string>, first: CaptureResult) {
  const doc = ctx.document;
  const ordered = new Map<string, Message>();
  const turns = new Set<number>();
  let highest = 0;
  let uncertain = false;
  const positions = new Map<string, number>();
  let previous = new Set<string>();
  let stalledSince = 0;
  let lastSignature = '';
  let finished = false;
  scroller.scrollTop = 0;
  for (let step = 0; step < 5000 && Date.now() < deadline; step++) {
    // At the end, give lazy replies time to mount before converting the same
    // window again. A changed tail restarts this wait.
    await pause(lastSignature ? 3000 : 100);
    checkPage(ctx);
    const nodes = mounted(doc);
    if (!nodes.length || busy(doc)) {
      lastSignature = '';
      stalledSince ||= Date.now();
      if (Date.now() - stalledSince >= 3000) break;
      continue;
    }
    stalledSince = 0;
    const ids = nodes.map(messageIdOf);
    if (ids.some(id => !id)) {
      // Position-based ids repeat in every window. Never merge unrelated replies by position.
      throw new CaptureError('ChatGPT hid message IDs while scrolling. Import your ChatGPT export for a complete copy.', 'page-changed');
    }
    const { messages } = readMessages(doc, ctx.url.href, nodes);
    if (coverageWarning(doc, SELECTORS.message, { ...first.conversation, messages })) uncertain = true;
    const windowIds = new Set(messages.map(m => m.id));
    if (windowIds.size !== messages.length) uncertain = true;
    if (!ordered.size && messages[0]?.id !== first.conversation.messages[0]?.id) uncertain = true;
    const overlaps = messages.some(m => previous.has(m.id));
    if (previous.size && !overlaps) uncertain = true;
    let position = -1;
    for (const message of messages) {
      const old = ordered.get(message.id);
      if (!old) positions.set(message.id, ordered.size);
      const next = positions.get(message.id)!;
      if (next <= position || (old && old.role !== message.role)) uncertain = true;
      if (old && old.content !== message.content && !message.content.startsWith(old.content)) {
        uncertain = true;
        if (old.content.startsWith(message.content)) continue;
      }
      position = next;
      ordered.set(message.id, message);
      expected.delete(message.id);
    }
    previous = windowIds;
    if (ordered.size > LIMITS.messagesPerConversation) break;
    let priorNumber = -1;
    for (const turn of doc.querySelectorAll(SELECTORS.turn)) {
      const number = TURN_NUMBER.exec(turn.getAttribute('data-testid') ?? '')?.[1];
      if (!number) {
        if (!turn.matches(SELECTORS.message) && !turn.querySelector(SELECTORS.message)) uncertain = true;
        continue;
      }
      const n = Number(number);
      if (n <= priorNumber) uncertain = true;
      priorNumber = n;
      highest = Math.max(highest, n);
      if (turn.matches(SELECTORS.message) || turn.querySelector(SELECTORS.message)) turns.add(n);
    }
    const end = scroller.scrollHeight - scroller.clientHeight;
    if (scroller.scrollTop >= end - 1) {
      // Wait for late mounts even if scrollHeight and the number of nodes are constant.
      const signature = JSON.stringify([end, ids, messages.at(-1)?.content]);
      if (signature === lastSignature) {
        finished = true;
        break;
      }
      lastSignature = signature;
    } else {
      lastSignature = '';
      scroller.scrollTop += Math.max(1, Math.floor(scroller.clientHeight * 0.7));
    }
  }
  if (!ordered.size) return partial(first);
  const conversation = validateConversation({ ...first.conversation, messages: [...ordered.values()] });
  const numberedGap = highest > turns.size - Number(turns.has(0));
  const result: CaptureResult = { conversation, warnings: [], complete: true };
  return !finished || uncertain || numberedGap || expected.size || conversation.messages[0]?.role !== 'user' ||
    conversation.messages.at(-1)?.role !== 'assistant' ? partial(result) : result;
}

export async function captureLoaded(ctx: PageContext): Promise<CaptureResult> {
  const adapter = adapterFor(ctx.url);
  if (!adapter || !adapter.conversationIdFromUrl(ctx.url)) return capture(ctx);
  adapter.assertReady(ctx);
  const doc = ctx.document;
  const messageSelector = adapter.messageSelector;
  if (adapter.provider !== 'claude' && adapter !== chatgptAdapter) return capture(ctx);
  if (adapter !== chatgptAdapter) {
    const load = await loadWholeChat(doc, { messageSelector, isAtStart: () => !!adapter.isAtStart?.(doc) });
    const result = await capture(ctx);
    return load.stopped === 'done' || result.conversation.capturedVia === 'page-data' ? result : partial(result);
  }
  const initial = mounted(doc);
  const scroller = scrollerOf(initial[0] ?? null);
  if (!scroller) return partial(await capture(ctx));
  const expected = new Set(initial.map(messageIdOf).filter((id): id is string => !!id));
  const fromBottom = scroller.scrollHeight - scroller.scrollTop;
  const deadline = Date.now() + 180_000;
  try {
    const load = await loadWholeChat(doc, { messageSelector, isAtStart: () => chatgptAtStart(doc), keepAtTop: true });
    checkPage(ctx);
    const first = await capture(ctx);
    if (load.stopped !== 'done' || Date.now() >= deadline) return partial(first);
    const top = first.conversation.messages;
    const topIds = new Set(top.map(m => m.id));
    const recycled = [...expected].some(id => !topIds.has(id));
    for (const m of top) expected.add(m.id);
    if (recycled && scroller.scrollHeight > scroller.clientHeight) {
      return await scan(ctx, scroller, deadline, expected, first);
    }
    // Most pages retain the entire transcript. Probe the end before doing a full sweep.
    const moved = scroller.scrollTop < scroller.scrollHeight - scroller.clientHeight - 1;
    if (moved) scroller.scrollTop = scroller.scrollHeight;
    // Allow delayed scroll handlers to append the next batch. A reply still
    // pending or a busy indicator warrants the same patience as lazy history.
    await pause(moved || top.at(-1)?.role !== 'assistant' || busy(doc) ? 3000 : 150);
    checkPage(ctx);
    const last = await capture(ctx);
    const messages = last.conversation.messages;
    const present = new Set(messages.map(m => m.id));
    const retainsAll = [...expected].every(id => present.has(id)) &&
      top.every((m, i) => messages[i]?.id === m.id && messages[i]?.content === m.content);
    if (retainsAll && present.size === messages.length && last.complete && messages.at(-1)?.role === 'assistant' &&
      scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 1 && !busy(doc)) {
      return last;
    }
    if (scroller.scrollHeight <= scroller.clientHeight ||
        (retainsAll && !last.complete && !doc.querySelector(SELECTORS.turn))) {
      return last.complete ? partial(last) : last;
    }
    for (const m of messages) expected.add(m.id);
    return await scan(ctx, scroller, deadline, expected, first);
  } finally {
    scroller.scrollTop = Math.max(0, scroller.scrollHeight - fromBottom);
  }
}
