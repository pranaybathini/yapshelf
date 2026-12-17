// @vitest-environment happy-dom
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { bytesToBase64 } from '@yapshelf/core/images';
import type { Conversation } from '@yapshelf/core/schema';
import { fetchChatImages } from '../../src/adapters/fetch-images';
import { saveTab, type ServiceDeps } from '../../src/core/service';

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
