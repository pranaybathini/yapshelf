import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Conversation } from '@yapshelf/core/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, vi } from './helpers';

/** Pictures an answer took from the web: shown from this device, or offered for download. */

const web = (n: number) => `https://images.openai.com/static-rsc-4/${n}?purpose=inline`;
const png = { bytes: new Uint8Array([137, 80, 78, 71]), type: 'image/png' };
const chat: Conversation = {
  id: 'chatgpt:maps', provider: 'chatgpt', sourceId: 'maps', kind: 'conversation', title: 'Island maps', savedAt: 1, capturedVia: 'page-dom', schemaVersion: 1,
  messages: [
    { id: 'q', role: 'user', content: 'Show me maps' },
    { id: 'a', role: 'assistant', content: `![First map](${web(1)})\n\n![Second map](${web(2)})\n\n![Elsewhere](https://example.com/x.png)` },
  ],
};
const open = '#/conversations/' + encodeURIComponent(chat.id);

describe('web pictures in the reader', () => {
  beforeEach(() => {
    let n = 0;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:test/${++n}`, revokeObjectURL: () => undefined }));
  });

  it('offers to load the missing ones, then shows them from this device', async () => {
    const repo = newRepo();
    await repo.save([chat]);
    const kept = new Set<string>();
    const loadPictures = vi.fn(async () => {
      kept.add(web(1)).add(web(2));
      return { loaded: 2, failed: 0 };
    });
    await renderApp(makeBackend(repo, { getImage: async (_id, url) => (kept.has(url) ? png : null), loadPictures }), open);
    expect(await screen.findByText(/2 pictures are not stored on this device/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Load pictures' }));
    expect(loadPictures).toHaveBeenCalledTimes(1);
    expect((await screen.findByRole('img', { name: 'First map' })).getAttribute('src')).toMatch(/^blob:/);
    expect(screen.getByRole('img', { name: 'Second map' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load pictures' })).toBeNull());
    // A picture on any other site is never fetched.
    expect(screen.getByText(/Image not loaded: Elsewhere/)).toBeTruthy();
  });

  it('says so when access was refused or a picture could not be read', async () => {
    const repo = newRepo();
    await repo.save([chat]);
    const loadPictures = vi.fn<() => Promise<{ loaded: number; failed: number } | null>>(async () => null);
    await renderApp(makeBackend(repo, { getImage: async () => null, loadPictures }), open);
    await userEvent.click(await screen.findByRole('button', { name: 'Load pictures' }));
    expect(await screen.findByText(/Access was not allowed/)).toBeTruthy();
    loadPictures.mockResolvedValue({ loaded: 0, failed: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Load pictures' }));
    expect(await screen.findByText(/2 pictures could not be downloaded/)).toBeTruthy();
  });

  it('offers nothing when all are stored, or where the app cannot download them', async () => {
    const repo = newRepo();
    await repo.save([chat]);
    const all = await renderApp(makeBackend(repo, { getImage: async () => png, loadPictures: async () => null }), open);
    await screen.findByRole('img', { name: 'First map' });
    expect(screen.queryByRole('button', { name: 'Load pictures' })).toBeNull();
    all.unmount();
    await renderApp(makeBackend(repo, { getImage: async () => null }), open);
    await screen.findByText(/Image not loaded: First map/);
    expect(screen.queryByRole('button', { name: 'Load pictures' })).toBeNull();
  });
});
