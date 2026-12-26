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

/** A question and a reply as the signed-in pages of copilot.com have them. */
const asked = (html: string) =>
  `<div data-testid="chatQuestion"><div role="article" class="fai-UserMessage"><h5 class="fai-UserMessage__accessibleHeading">You said:</h5><button aria-label="More actions"></button><div class="fai-UserMessage__topContent"></div><div class="fai-UserMessage__message"><div data-testid="chatOutput">${html}</div></div></div></div>`;
const TOOLS = '<div role="toolbar" class="fai-CopilotMessage__actions"><button aria-label="Copy Response" data-testid="CopyButtonTestId"></button><button>Like</button></div>';
const replied = (html: string, after = '', tools = TOOLS) =>
  `<div data-testid="copilot-message-div"><div role="article" class="fai-CopilotMessage"><h6 class="fai-CopilotMessage__accessibleHeading">Copilot said:</h6><div class="fai-CopilotMessage__content"><div data-testid="chat-response-message"></div><div data-testid="loading-message"><div data-testid="markdown-reply">${html}</div>${after}</div></div>${tools}</div></div>`;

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
  ['copilot', 'copilot.com/chat/conversation', asked('Plan?'), replied('<p>Grow peas</p>')],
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
it('knows the address of a chat on copilot.com when you are signed in', () => {
  const id = 'ba1e0322-7c09-4250-8d51-a3e86a4ad927';
  expect(manualConversation(new URL(`https://copilot.com/chat/conversation/${id}?auth=1`))).toEqual({ provider: 'copilot', sourceId: id });
  for (const path of ['/home', '/chat', '/chat/conversation', '/chat/conversation/', '/chat/garden-123']) expect(manualConversation(new URL('https://copilot.com' + path)), path).toBeUndefined();
});
it('reads the signed-in Copilot layout with its headings, tables and the pictures it made, without names and buttons', async () => {
  const made = '<div id="designer-host-1"><div role="presentation"><div><button role="button"><img aria-hidden="true" alt="Generated image" src="data:image/png;base64,iVBORw0KGgo="></button><div role="status"></div><button>Edit</button></div></div></div>';
  const row = (n: number, html: string) => `<div data-virtualizer-index="${n}">${html}</div>`;
  const document = new DOMParser().parseFromString(
    `<title>Draw a lighthouse</title><main><div role="feed">${row(0, asked('Draw a lighthouse') + replied('<p><strong>Here it is.</strong></p>', made))}` +
      `${row(1, asked('Two titles?') + replied('<h3>Titles</h3><table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Elias</td></tr></tbody></table>'))}</div></main>`,
    'text/html',
  );
  const { conversation } = await captureLoaded({ url: new URL('https://copilot.com/chat/conversation/garden-123'), document, now: () => 123, fetch: vi.fn() });
  expect(conversation.title).toBe('Draw a lighthouse');
  expect(conversation.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  const [first, picture, second, table] = conversation.messages.map((m) => m.content);
  expect([first, second]).toEqual(['Draw a lighthouse', 'Two titles?']);
  expect(picture).toMatch(/^\*\*Here it is\.\*\*\s+!\[Generated image\]\(https:\/\/local\.yapshelf\.invalid\/[\w-]+\)$/);
  expect(table).toMatch(/^### Titles\s+\| Name \|\n\| --- \|\n\| Elias \|$/);
  expect(displayedPictures(document, imageLinks(conversation.messages), 0)).toHaveLength(1);
});
it('waits for a Copilot reply that has no buttons below it yet', async () => {
  const page = (html: string) => ({ url: new URL('https://copilot.com/chat/conversation/garden-123'), document: new DOMParser().parseFromString(`<main>${html}</main>`, 'text/html'), now: () => 123, fetch: vi.fn() });
  await expect(captureLoaded(page(asked('Plan?') + replied('<p>Grow</p>', '', '')))).rejects.toMatchObject({ code: 'still-writing' });
  // An earlier reply that was stopped does not hold up the ones after it.
  await expect(captureLoaded(page(asked('Plan?') + replied('<p>Grow</p>', '', '') + asked('And?') + replied('<p>Peas</p>')))).resolves.toBeTruthy();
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
