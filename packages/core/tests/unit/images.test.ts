import { Repository, YapShelfDB } from '../../src/db';
import { acceptImages, bytesToBase64, IMAGE_LIMITS, imageLinks } from '../../src/images';
import type { Conversation } from '../../src/schema';

let n = 0;
const repo = () => new Repository(new YapShelfDB(`img-${Date.now()}-${n++}`), () => 5_000);
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const conv = (url: string): Conversation => ({
  id: 'chatgpt:abc12345',
  provider: 'chatgpt',
  sourceId: 'abc12345',
  kind: 'conversation',
  title: 'T',
  savedAt: 1,
  capturedVia: 'page-dom',
  schemaVersion: 1,
  messages: [{ id: 'a', role: 'assistant', content: `Here: ![A chart](${url})` }],
});

describe('chat images', () => {
  it('finds https image links once each', () => {
    expect(imageLinks([{ content: '![a](https://x.test/1.png) ![b](https://x.test/1.png) ![c](http://x.test/2.png)' }])).toEqual(['https://x.test/1.png']);
  });

  it('accepts only links the chat has, real image types and sizes within limits', () => {
    const c = conv('https://x.test/a.png');
    const ok = { url: 'https://x.test/a.png', type: 'image/png', data: bytesToBase64(png) };
    const r = acceptImages(c.id, c.messages, [
      ok,
      { ...ok, url: 'https://evil.test/a.png' },
      { ...ok, type: 'image/svg+xml' },
      { ...ok, type: 'text/html' },
      { ...ok, data: '' },
    ], 9);
    expect(r.accepted.map((i) => i.url)).toEqual(['https://x.test/a.png']);
    expect(r.rejected).toBe(4);
    const big = { ...ok, data: bytesToBase64(new Uint8Array(IMAGE_LIMITS.perImage + 1)) };
    expect(acceptImages(c.id, c.messages, [big], 9).accepted).toHaveLength(0);
  });

  it('stores pictures with the chat, returns them, and removes them with the chat', async () => {
    const r = repo();
    const c = conv('https://x.test/a.png');
    await r.save([c]);
    const { accepted } = acceptImages(c.id, c.messages, [{ url: 'https://x.test/a.png', type: 'image/png', data: bytesToBase64(png) }], 7);
    await r.saveImages(c.id, accepted);
    const got = await r.getImage(c.id, 'https://x.test/a.png');
    expect(got?.type).toBe('image/png');
    expect(Array.from(got!.bytes)).toEqual(Array.from(png));
    expect(await r.getImage(c.id, 'https://x.test/other.png')).toBeNull();
    await r.delete([c.id]);
    expect(await r.getImage(c.id, 'https://x.test/a.png')).toBeNull();
  });

  it('keeps pictures when the chat is saved again, and clear removes them', async () => {
    const r = repo();
    const c = conv('https://x.test/a.png');
    await r.save([c]);
    await r.saveImages(c.id, acceptImages(c.id, c.messages, [{ url: 'https://x.test/a.png', type: 'image/png', data: bytesToBase64(png) }], 7).accepted);
    await r.save([{ ...c, savedAt: 99 }]);
    expect(await r.getImage(c.id, 'https://x.test/a.png')).not.toBeNull();
    await r.clear();
    expect(await r.getImage(c.id, 'https://x.test/a.png')).toBeNull();
  });
});
