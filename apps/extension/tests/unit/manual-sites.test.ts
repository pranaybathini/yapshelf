// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { sourceKey } from '@yapshelf/core/recovery';
import { manualConversation, providerForUrl, SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import { imageLinks } from '@yapshelf/core/images';
import { displayedPictures } from '../../src/adapters/media';
import { adapterFor } from '../../src/adapters/capture';
import { captureLoaded } from '../../src/adapters/capture-loaded';
import { findMessageElement } from '../../src/adapters/locate';
import { autoSaveWatcher } from '../../src/adapters/auto-save';

const examples = [
  [
    'grok',
    'grok.com/c',
    '<div data-testid="user-message">Plan?</div>',
    '<div data-testid="assistant-message"><div class="thinking-container">private</div>Grow peas</div>',
  ],
  [
    'deepseek',
    'chat.deepseek.com/a/chat/s',
    '<div class="ds-message"><div class="ds-collapsible-text">Plan?</div></div>',
    '<div class="ds-message"><div class="ds-markdown">Grow peas</div></div>',
  ],
  [
    'perplexity',
    'www.perplexity.ai/search',
    '<h1 class="group/query"><span class="select-text">Plan?</span></h1>',
    '<div class="prose text-pretty">Grow peas</div>',
  ],
  [
    'copilot',
    'copilot.microsoft.com/chats',
    '<div data-content="user">Plan?</div>',
    '<div data-content="assistant">Grow peas<button>Copy</button></div>',
  ],
] as const;
it('knows both Copilot addresses, and treats a chat as the same one on either', () => {
  for (const host of ['copilot.microsoft.com', 'copilot.com']) {
    const url = new URL(`https://${host}/chats/garden-123?token=omit`);
    expect(manualConversation(url)).toEqual({ provider: 'copilot', sourceId: 'garden-123' });
    expect(providerForUrl(url)).toBe('copilot');
    expect(SUPPORTED_MATCHES).toContain(`https://${host}/*`);
  }
  expect(providerForUrl(new URL('https://copilot.com.example.org/chats/garden-123'))).toBeUndefined();
});
it('knows both kinds of Perplexity chat address', () => {
  for (const path of ['search', 'session']) {
    const url = new URL(`https://www.perplexity.ai/${path}/garden-123?token=omit`);
    expect(manualConversation(url)).toEqual({ provider: 'perplexity', sourceId: 'garden-123' });
  }
});
it('leaves out the speaker names Grok hides in each message, but keeps headings in the answer', async () => {
  const turn = (who: string, id: string, html: string) =>
    `<div role="article" data-testid="${id}"><h2 id="turn-heading-1" data-no-copy="true">${who}</h2>${html}</div>`;
  const document = new DOMParser().parseFromString(
    `<main>${turn('You', 'user-message', '<span data-bubble-text="">Three fruits?</span><div role="toolbar"><button>Edit</button></div>')}` +
      `${turn('Grok', 'assistant-message', '<div data-response-markdown="true"><h2>Fruits</h2><ul><li>Apple</li></ul></div>')}</main>`,
    'text/html',
  );
  const { conversation } = await captureLoaded({ url: new URL('https://grok.com/c/garden-123'), document, now: () => 123, fetch: vi.fn() });
  expect(conversation.messages.map((m) => m.content.replace(/\s+/g, ' '))).toEqual(['Three fruits?', '## Fruits - Apple']);
});
it('reads the current Perplexity layout without its times, step labels or suggestions', async () => {
  const question = (text: string) =>
    `<div data-workflow-entry="0"><div class="group/user-bubble"><div><span>17:14</span></div><div data-message-bubble="right"><div data-renderer="lm"><p>${text}</p></div></div></div></div>`;
  const answer = (html: string) =>
    `<div class="group/final-text" data-workflow-final-text=""><div class="group/step-header"><div title="Finished">Finished</div></div>${html}</div>`;
  const prose = (html: string) => `<div class="prose inline" data-renderer="lm">${html}</div>`;
  const document = new DOMParser().parseFromString(
    `<main><div role="tab">Answer</div>${question('Three fruits?')}${answer(prose('<ul><li><p>Apple</p></li><li><p>Banana</p></li></ul>') + '<div>Table options</div>' + prose('<p>Enjoy!</p>'))}` +
      `${question('Which is yellow?')}${answer(prose('<p>Banana is the yellow one.</p>'))}<div><label>Which one grows underground</label></div></main>`,
    'text/html',
  );
  const { conversation } = await captureLoaded({ url: new URL('https://www.perplexity.ai/session/garden-123'), document, now: () => 123, fetch: vi.fn() });
  expect(conversation.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  expect(conversation.messages.map((m) => m.content.replace(/\s+/g, ' '))).toEqual(['Three fruits?', '- Apple - Banana Enjoy!', 'Which is yellow?', 'Banana is the yellow one.']);
});
for (const [provider, path, user, reply] of examples) {
  const url = new URL('https://' + path + '/garden-123?token=omit#hash');
  function page(html: string) {
    const document = new DOMParser().parseFromString('<aside>' + user + '</aside><main>' + html + '</main>', 'text/html');
    return { url, document, now: () => 123, fetch: vi.fn() };
  }
  it(provider + ' keeps embedded images tied to their original page elements', async () => {
    const image = '<button><img alt="Peas" src="data:image/png;base64,iVBORw0KGgo="></button>';
    const ctx = page(user + reply.replace('Grow peas', 'Grow peas' + image));
    const { conversation } = await captureLoaded(ctx);
    const links = imageLinks(conversation.messages);
    expect(links).toHaveLength(1);
    expect(displayedPictures(ctx.document, links, 0)).toEqual([
      { url: links[0], type: 'image/png', data: 'iVBORw0KGgo=' },
    ]);
    expect(ctx.fetch).not.toHaveBeenCalled();
  });
  it(provider + ' captures only loaded turns, resolves repeated messages and saves on its own once the reply has settled', async () => {
    const ctx = page((user + reply).repeat(2));
    const adapter = adapterFor(url)!;
    const result = await captureLoaded(ctx);
    expect(result.complete).toBe(false);
    const c = result.conversation;
    expect(c.provider).toBe(provider);
    expect(c.id).toBe(sourceKey(url.href));
    expect(c.url).toBe(url.origin + url.pathname);
    expect(c.messages.map((m) => m.content)).toEqual(['Plan?', 'Grow peas', 'Plan?', 'Grow peas']);
    expect(findMessageElement(adapter, ctx.document, c.messages[3]!.id, c.sourceId)).toBe(
      ctx.document.querySelector('main')!.lastElementChild,
    );
    const save = vi.fn(async () => true);
    const tick = autoSaveWatcher(adapter, save);
    await tick(ctx);
    expect(save).not.toHaveBeenCalled();
    await tick(ctx);
    await tick(ctx);
    expect(save).toHaveBeenCalledExactlyOnceWith(c.sourceId);
    // The next question has no reply yet, and then one that is still being written.
    const main = ctx.document.querySelector('main')!;
    main.insertAdjacentHTML('beforeend', user);
    for (let i = 0; i < 3; i++) await tick(ctx);
    main.insertAdjacentHTML('beforeend', reply + '<button aria-label="Stop generating"></button>');
    for (let i = 0; i < 3; i++) await tick(ctx);
    expect(save).toHaveBeenCalledOnce();
    main.lastElementChild!.remove();
    for (let i = 0; i < 3; i++) await tick(ctx);
    expect(save).toHaveBeenCalledTimes(2);
    expect(ctx.fetch).not.toHaveBeenCalled();
  });
  it(provider + ' rejects streaming, missing replies, unrelated paths and lookalike domains', async () => {
    await expect(captureLoaded(page(user + reply + '<button aria-label="Stop generating"></button>'))).rejects.toMatchObject({
      code: 'still-writing',
    });
    await expect(captureLoaded(page(user))).rejects.toMatchObject({ code: 'still-writing' });
    await expect(captureLoaded({ ...page(user + reply), url: new URL('/settings', url) })).rejects.toMatchObject({
      code: 'no-conversation',
    });
    expect(adapterFor(new URL('https://' + url.hostname + '.example.org' + url.pathname))).toBeUndefined();
  });
}
