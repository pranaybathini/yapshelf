// @vitest-environment happy-dom
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { bytesToBase64 } from '@yapshelf/core/images';
import type { Conversation } from '@yapshelf/core/schema';
import { fetchChatImages } from '../../src/adapters/fetch-images';
import { handlePageRequest, saveTab, type ServiceDeps } from '../../src/core/service';

const png = new Uint8Array([137, 80, 78, 71, 9, 9]);
const reply = (body: Uint8Array | string, type = 'image/png', ok = true) =>
  ({ ok, headers: new Headers({ 'content-type': type }), arrayBuffer: async () => (typeof body === 'string' ? new TextEncoder().encode(body) : body).buffer }) as unknown as Response;

describe('fetchChatImages', () => {
  it('reads pictures from the chat sites with the page session and no referrer', async () => {
    const seen: RequestInit[] = [];
    const f = (async (_u: string, init: RequestInit) => (seen.push(init), reply(png))) as unknown as typeof fetch;
    const r = await fetchChatImages(['https://chatgpt.com/backend-api/estuary/content?id=file-1', 'https://images.openai.com/static/a.png'], f, 'https://chatgpt.com');
    expect(r.failed).toBe(0);
    expect(r.images.map((i) => i.url)).toEqual(['https://chatgpt.com/backend-api/estuary/content?id=file-1', 'https://images.openai.com/static/a.png']);
    expect(r.images[0]).toMatchObject({ type: 'image/png', data: bytesToBase64(png) });
    // The session goes only to the page's own site.
    expect(seen[0]).toMatchObject({ credentials: 'include', referrerPolicy: 'no-referrer' });
    expect(seen[1]).toMatchObject({ credentials: 'omit' });
  });

  it('never contacts other sites, and counts what it could not read', async () => {
    const f = vi.fn(async () => reply('<html>', 'text/html'));
    const r = await fetchChatImages(['https://evil.example/a.png', 'http://chatgpt.com/a.png', 'https://claude.ai/x'], f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1); // only the https claude.ai link, which answered with HTML
    expect(r).toEqual({ images: [], failed: 3 });
  });

  it('survives a network error', async () => {
    const f = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await fetchChatImages(['https://claude.ai/a.png'], f)).toEqual({ images: [], failed: 1 });
  });
});

const url = 'https://claude.ai/api/org/files/1/preview';
const chat: Conversation = {
  id: 'claude:11111111-1111-1111-1111-111111111111',
  provider: 'claude',
  sourceId: '11111111-1111-1111-1111-111111111111',
  kind: 'conversation',
  title: 'Pic',
  savedAt: 1,
  capturedVia: 'page-dom',
  schemaVersion: 1,
  messages: [{ id: 'a', role: 'user', content: `look ![x](${url})` }, { id: 'b', role: 'assistant', content: 'ok' }],
};
const deps = (response: unknown): ServiceDeps => ({
  repo: new Repository(new YapShelfDB(`svc-img-${Math.random()}`)),
  sendToTab: async <T,>(_t: number, m: { type: string }) => (m.type === 'tk:probe' ? ({ provider: 'claude', conversationId: chat.sourceId, title: 'Pic' } as T) : (response as T)),
  tabUrl: async () => `https://claude.ai/chat/${chat.sourceId}`,
  now: () => 5,
  randomId: () => 'r',
});

describe('saving a chat with pictures', () => {
  it('keeps the pictures the page sent and says nothing when all were kept', async () => {
    const d = deps({ ok: true, conversation: chat, images: [{ url, type: 'image/png', data: bytesToBase64(png) }], imagesFailed: 0 });
    const r = await saveTab(d, 1);
    expect(r).toMatchObject({ ok: true, complete: true, warnings: [] });
    expect(r.ok && r.imageNote).toBeFalsy();
    expect((await d.repo.getImage(chat.id, url))?.size).toBe(png.length);
  });

  it('saves the chat even if pictures fail, and reports it', async () => {
    const d = deps({ ok: true, conversation: chat, images: [{ url: 'https://evil.example/x.png', type: 'image/png', data: bytesToBase64(png) }], imagesFailed: 1 });
    const r = await saveTab(d, 1);
    // The text is complete; only the pictures are reported, separately from missing messages.
    expect(r).toMatchObject({ ok: true, complete: true, warnings: [] });
    expect(r.ok && r.imageNote).toMatch(/2 pictures could not be saved/);
    expect(await d.repo.count()).toBe(1);
    expect(await d.repo.getImage(chat.id, 'https://evil.example/x.png')).toBeNull();
  });
});

it('retries missing static ChatGPT pictures only once access was allowed and stores them offline', async () => {
  const asset = 'https://images.openai.com/static-rsc-4/example?purpose=inline';
  const c = { ...chat, id: 'chatgpt:' + chat.sourceId, provider: 'chatgpt',
    messages: [{ id: 'a', role: 'assistant', content: `![Social Agent](${asset})` }] };
  const d = deps(null);
  d.tabUrl = async () => 'https://chatgpt.com/c/' + chat.sourceId;
  d.sendToTab = async <T,>(_id: number, m: { type: string }) => (m.type === 'tk:probe'
    ? { provider: 'chatgpt', conversationId: chat.sourceId, title: 'Pic' }
    : { ok: true, conversation: c, imagesFailed: 1 }) as T;
  const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(png));
  try {
    d.canReadOpenAIImages = async () => false;
    expect(await saveTab(d, 1)).toMatchObject({ ok: true, requestImageRetry: true });
    expect(request).not.toHaveBeenCalled();
    d.canReadOpenAIImages = async () => true;
    const saved = await saveTab(d, 1);
    expect(request).toHaveBeenCalledWith(asset, expect.objectContaining({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }));
    expect(saved).toMatchObject({ ok: true, receipt: { local: 1, total: 1 } });
    expect(saved.ok && saved.imageNote).toBeFalsy();
    expect((await d.repo.getImage(c.id, asset))?.bytes).toEqual(png);
  } finally {
    request.mockRestore();
  }
});

it('tells the popup how many web pictures a saved chat still misses', async () => {
  const web = (n: number) => `https://images.openai.com/static-rsc-4/${n}?purpose=inline`;
  const c = { ...chat, id: 'chatgpt:' + chat.sourceId, provider: 'chatgpt' as const,
    messages: [{ id: 'a', role: 'assistant' as const, content: `![a](${web(1)}) ![b](${web(2)}) ![mine](https://chatgpt.com/backend-api/x)` }] };
  const d = deps(null);
  await d.repo.save([c]);
  const ask = () => handlePageRequest(d, { type: 'ys:conversation-state', conversationId: c.id });
  expect(await ask()).toMatchObject({ ok: true, saved: true, missingPictures: 2 });
  await d.repo.saveImages(c.id, [{ conversationId: c.id, url: web(1), type: 'image/png', bytes: png, size: png.length, savedAt: 1 }]);
  expect(await ask()).toMatchObject({ missingPictures: 1 });
  expect(await handlePageRequest(d, { type: 'ys:conversation-state', conversationId: 'chatgpt:none' })).toMatchObject({ ok: true, saved: false, missingPictures: 0 });
});
