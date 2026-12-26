// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { capture, adapterFor } from '../../src/adapters/capture';
import { autoSaveWatcher } from '../../src/adapters/auto-save';
import { parseRequest } from '../../src/core/protocol';

function page(html: string, url = 'https://gemini.google.com/u/1/app/test-123?private=yes') {
  const document = new DOMParser().parseFromString(html, 'text/html');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  return { url: new URL(url), document, fetch: vi.fn(), now: () => 1 };
}
describe('Gemini', () => {
  const turn =
    '<user-query><div class="query-text">What?</div></user-query><model-response><message-content>Hello<button>Copy</button></message-content></model-response>';
  it('keeps repeated messages distinct, strips the query, warns and stays offline', async () => {
    const ctx = page(turn.repeat(2));
    const { conversation: c, complete } = await capture(ctx);
    expect(c.id).toBe('gemini:test-123');
    expect(c.url).toBe('https://gemini.google.com/u/1/app/test-123');
    expect(new Set(c.messages.map((m) => m.id)).size).toBe(4);
    expect(c.messages[1]?.content).toBe('Hello');
    expect(complete).toBe(false);
    expect(ctx.fetch).not.toHaveBeenCalled();
  });
  it('leaves out the hidden label Gemini puts in front of every question', async () => {
    const labelled = turn.replace(
      '<div class="query-text">What?</div>',
      '<div class="query-text"><h5 class="cdk-visually-hidden">You said What? And why?</h5>' +
        '<p class="query-text-line" aria-hidden="true"><span>What?</span></p><p class="query-text-line" aria-hidden="true"><span>And why?</span></p></div>',
    );
    const { conversation } = await capture(page(labelled));
    expect(conversation.messages.map((m) => m.content)).toEqual(['What?\n\nAnd why?', 'Hello']);
  });
  it('refuses new chats, unfinished replies and unrelated hosts', async () => {
    await expect(capture(page(turn, 'https://gemini.google.com/app'))).rejects.toMatchObject({ code: 'no-conversation' });
    await expect(capture(page(turn + '<button aria-label="Stop response"></button>'))).rejects.toMatchObject({ code: 'still-writing' });
    expect(adapterFor(new URL('https://gemini.google.com.example.com/app/a'))).toBeUndefined();
  });
});
it('requires a stable reply, deduplicates and skips hidden tabs', async () => {
  const ctx = page('<div data-message-id="reply" data-message-author-role="assistant">Hello</div>', 'https://chatgpt.com/c/turn-123');
  const save = vi.fn(async () => true);
  const tick = autoSaveWatcher(adapterFor(ctx.url)!, save);
  await tick(ctx);
  expect(save).not.toHaveBeenCalled();
  await tick(ctx);
  await tick(ctx);
  expect(save).toHaveBeenCalledTimes(1);
  Object.defineProperty(ctx.document, 'hidden', { value: true });
  ctx.document.body.textContent = 'hidden';
  await tick(ctx);
  await tick(ctx);
  expect(save).toHaveBeenCalledTimes(1);
});
it('accepts an automatic save only from the sending tab and rejects supplied tab ids', () => {
  const message = { type: 'ys:auto-save', sourceId: 'a' };
  const sender = { id: 'ext', frameId: 0, tab: { id: 2 }, url: 'https://chatgpt.com/c/a' };
  expect(parseRequest(message, sender, 'ext', 'chrome-extension://ext/')).toMatchObject({ kind: 'auto-save', tabId: 2 });
  expect(parseRequest({ ...message, tabId: 3 }, sender, 'ext', 'chrome-extension://ext/')).toBeNull();
});

it('auto-saves settled accessibility-labelled turns and retries failed saves', async () => {
  const ctx = page('<main><article><h5>You said:</h5>Question</article><article><h5>ChatGPT said:</h5>Answer</article></main>', 'https://chatgpt.com/c/turn-123');
  const save = vi.fn(async () => true).mockResolvedValueOnce(false);
  const tick = autoSaveWatcher(adapterFor(ctx.url)!, save);
  await tick(ctx);
  ctx.document.querySelector('article:last-child')!.append(' changed');
  await tick(ctx);
  expect(save).not.toHaveBeenCalled();
  await tick(ctx);
  await tick(ctx);
  await tick(ctx);
  expect(save).toHaveBeenCalledTimes(2);
});
