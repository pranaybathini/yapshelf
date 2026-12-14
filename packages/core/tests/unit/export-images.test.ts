import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { exportConversationWithImages, imageUrls } from '../../src/export-images';
import type { Conversation } from '../../src/schema';

const conversation: Conversation = {
  id: 'chatgpt:abcdefgh',
  provider: 'chatgpt',
  sourceId: 'abcdefgh',
  kind: 'conversation',
  title: 'Charts',
  savedAt: 1,
  capturedVia: 'page-dom',
  schemaVersion: 1,
  messages: [
    { id: 'a', role: 'user', content: 'Draw it' },
    { id: 'b', role: 'assistant', content: '![A chart](https://images.openai.com/a.png)\n\nand ![Again](https://images.openai.com/a.png) and ![Gone](https://images.openai.com/b.png)' },
  ],
} as Conversation;

describe('exportConversationWithImages', () => {
  it('lists each image once', () => {
    expect(imageUrls(conversation)).toEqual(['https://images.openai.com/a.png', 'https://images.openai.com/b.png']);
  });

  it('puts fetched images in the zip and keeps links for the ones that failed', async () => {
    const r = await exportConversationWithImages(conversation, async (url) =>
      url.endsWith('a.png') ? { bytes: new Uint8Array([1, 2, 3]), type: 'image/png' } : null,
    );
    expect(r).toMatchObject({ saved: 1, failed: 1, fileName: 'Charts.zip' });
    const files = unzipSync(r.zip);
    expect(Array.from(files['Charts/images/image-1.png']!)).toEqual([1, 2, 3]);
    const md = strFromU8(Object.entries(files).find(([k]) => k.endsWith('.md'))![1]);
    expect(md).toContain('![A chart](images/image-1.png)');
    expect(md).toContain('![Again](images/image-1.png)');
    expect(md).toContain('![Gone](https://images.openai.com/b.png)');
  });

  it('survives a fetcher that throws', async () => {
    const r = await exportConversationWithImages(conversation, async () => {
      throw new Error('blocked');
    });
    expect(r).toMatchObject({ saved: 0, failed: 2 });
  });
});
