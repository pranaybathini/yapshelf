// @vitest-environment happy-dom
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { bytesToBase64, imageLinks } from '@yapshelf/core/images';
import type { Conversation } from '@yapshelf/core/schema';
import { autoSaveWatcher } from '../../src/adapters/auto-save';
import { capture } from '../../src/adapters/capture';
import { chatgptAdapter } from '../../src/adapters/chatgpt';
import type { PageContext } from '../../src/adapters/types';
import type { ContentRequest } from '../../src/core/protocol';
import { saveTab, type ServiceDeps } from '../../src/core/service';

/** A reply that is only a picture, as ChatGPT shows one it made. It has no text and no reply marker of its own. */
const ID = '3fe8448e-074c-47bf-8c1d-09f2ac2d14b4';
const page = (picture = '<img alt="Generated image 1" src="blob:https://chatgpt.com/1120f119">') => `<!doctype html><title>Red lighthouse</title><main>
  <div data-talvt-turn-state="complete">
    <div><h4 data-conversation-role="user"><span>You said:</span></h4>
      <div data-accepted-prompt-id="q1"><div data-user-message-bubble="true"><div dir="auto">Draw a red lighthouse.</div></div></div></div>
    <div data-transcript-key="q1:prefix"><div data-response-body="r1" data-chatgpt-search-message-ids="r1">
      <div data-testid="generated-image-gallery"><button type="button" data-testid="generated-image-preview">${picture}</button>
        <button type="button">Edit</button><button type="button"><span></span></button></div></div></div>
  </div></main>`;
const context = (html: string): PageContext => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  return { url: new URL(`https://chatgpt.com/c/${ID}`), document, fetch: async () => new Response('', { status: 404 }), now: () => 42 };
};

describe('a reply that is only a picture', () => {
  it('is saved as a message with its picture', async () => {
    const { conversation } = await capture(context(page()));
    expect(conversation.messages.map((m) => [m.id, m.role])).toEqual([['q1', 'user'], ['r1', 'assistant']]);
    expect(conversation.messages[1]!.content).toMatch(/^!\[Generated image 1\]\(https:\/\/local\.yapshelf\.invalid\/[\w-]+\)$/);
  });

  it('is not counted twice when the reply does have the marker', async () => {
    const both = page().replace('data-transcript-key="q1:prefix"', 'data-chatgpt-assistant-response="" data-transcript-key="q1:prefix"');
    const { conversation } = await capture(context(both));
    expect(conversation.messages.map((m) => m.id)).toEqual(['q1', 'r1']);
  });

  it('is saved automatically once the picture has loaded', async () => {
    const save = vi.fn(async () => true);
    const tick = autoSaveWatcher(chatgptAdapter, save);
    const ctx = context(page());
    const img = ctx.document.querySelector('img')!;
    const loaded = (width: number) => {
      Object.defineProperty(img, 'complete', { configurable: true, value: width > 0 });
      Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
    };
    loaded(0);
    for (let i = 0; i < 3; i++) await tick(ctx);
    expect(save).not.toHaveBeenCalled();
    loaded(1254);
    for (let i = 0; i < 3; i++) await tick(ctx);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('pictures in automatic saves', () => {
  const png = new Uint8Array([137, 80, 78, 71, 9, 9]);
  const local = (key: string) => `https://local.yapshelf.invalid/${key}`;
  const web = 'https://images.openai.com/static-rsc-4/a?purpose=inline';
  const chat = (picture: string, more: Conversation['messages'] = []): Conversation => ({
    id: `chatgpt:${ID}`, provider: 'chatgpt', sourceId: ID, kind: 'conversation', title: 'Red lighthouse', savedAt: 1, capturedVia: 'page-dom', schemaVersion: 1,
    messages: [{ id: 'q1', role: 'user', content: 'Draw a red lighthouse.' }, { id: 'r1', role: 'assistant', content: `![Generated image 1](${picture})` }, ...more],
  });
  /** A tab that answers like the page does: the chat first, then only the pictures it is asked for. */
  function tab(shown: Conversation) {
    const asked: string[][] = [];
    const state = { shown };
    const deps: ServiceDeps = {
      repo: new Repository(new YapShelfDB(`auto-pics-${Math.random()}`)),
      sendToTab: async <T,>(_tab: number, m: ContentRequest) => {
        if (m.type === 'tk:probe') return { provider: 'chatgpt', conversationId: ID, title: 'x' } as T;
        if (m.type !== 'tk:pictures') return { ok: true, conversation: structuredClone(state.shown), complete: true, warnings: [] } as T;
        asked.push(m.urls);
        const own = m.urls.filter((url) => url.startsWith('https://local.') && imageLinks(state.shown.messages).includes(url));
        return { images: own.map((url) => ({ url, type: 'image/png', data: bytesToBase64(png) })) } as T;
      },
      tabUrl: async () => `https://chatgpt.com/c/${ID}`,
      now: () => 5,
      randomId: () => 'r',
    };
    const stored = async () => {
      const links = imageLinks((await deps.repo.get(`chatgpt:${ID}`))!.messages);
      return Promise.all(links.map(async (url) => !!(await deps.repo.getImage(`chatgpt:${ID}`, url))));
    };
    return { deps, asked, state, stored, reviews: () => deps.repo.database.recovery.count() };
  }

  it('stores a new picture, and does not ask for it again on the next visit', async () => {
    const t = tab(chat(local('visit-1')));
    expect(await saveTab(t.deps, 1, ID)).toMatchObject({ ok: true, status: 'added', receipt: { local: 1, total: 1 } });
    expect(await t.stored()).toEqual([true]);

    t.state.shown = chat(local('visit-2'), [{ id: 'q2', role: 'user', content: 'Thanks' }, { id: 'r2', role: 'assistant', content: 'Any time.' }]);
    expect(await saveTab(t.deps, 1, ID)).toMatchObject({ ok: true, status: 'updated', messageCount: 4 });
    expect(t.asked).toEqual([[local('visit-1')]]);
    expect(await t.stored()).toEqual([true]);
    expect(await t.reviews()).toBe(0);
  });

  it('adds the picture to a chat that was saved without it, and leaves its text alone', async () => {
    const t = tab(chat(local('today')));
    await t.deps.repo.save([chat(local('saved-as-text-only'))]);
    expect(await saveTab(t.deps, 1, ID)).toMatchObject({ ok: true, status: 'unchanged', receipt: { local: 1, total: 1 } });
    expect((await t.deps.repo.get(`chatgpt:${ID}`))!.messages[1]!.content).toContain(local('saved-as-text-only'));
    expect(t.asked).toEqual([[local('today')]]);
    expect(await t.stored()).toEqual([true]);
    expect(await t.reviews()).toBe(0);
  });

  it('downloads web pictures only after access was allowed', async () => {
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => ({ ok: true, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => png.buffer }) as unknown as Response,
    );
    try {
      const t = tab(chat(web));
      expect(await saveTab({ ...t.deps, canReadOpenAIImages: async () => false }, 1, ID)).toMatchObject({ ok: true, receipt: { local: 0, total: 1 } });
      expect(request).not.toHaveBeenCalled();
      expect(await saveTab({ ...t.deps, canReadOpenAIImages: async () => true }, 1, ID)).toMatchObject({ ok: true, receipt: { local: 1, total: 1 } });
      expect(request).toHaveBeenCalledWith(web, expect.objectContaining({ credentials: 'omit', redirect: 'error' }));
    } finally {
      request.mockRestore();
    }
  });
});
