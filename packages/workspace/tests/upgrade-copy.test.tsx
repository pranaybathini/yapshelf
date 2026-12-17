import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp } from './helpers';

async function library() {
  const repo = newRepo();
  await repo.save([{ id: 'chatgpt:chat-1-abcdef', provider: 'chatgpt', sourceId: 'chat-1-abcdef', kind: 'conversation', title: 'Chat', savedAt: 1, capturedVia: 'export', schemaVersion: 1, messages: [{ id: 'm1', role: 'user', content: 'Hi' }] }]);
  return repo;
}

const copy = { createdAt: Date.UTC(2026, 11, 15), fromVersion: 5, conversations: 3, json: '{"format":"yapshelf-backup"}' };

describe('the copy from before a storage upgrade', () => {
  it('is offered on Home, downloaded as a backup file and then removed', async () => {
    let pending: typeof copy | null = copy;
    const backend = makeBackend(await library(), {
      getSafetyCopy: async () => pending,
      discardSafetyCopy: async () => void (pending = null),
    });
    const user = userEvent.setup();
    await renderApp(backend, '#/');
    expect(await screen.findByText('YapShelf upgraded how it stores your library.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Download the copy' }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1));
    expect(backend.downloads[0]).toMatchObject({ data: copy.json, mime: 'application/json' });
    expect(backend.downloads[0]!.fileName).toMatch(/before-upgrade-2026-12-15\.json$/);
    await waitFor(() => expect(screen.queryByText('YapShelf upgraded how it stores your library.')).toBeNull());
    expect(pending).toBeNull();
  });

  it('can be dismissed without downloading, and is absent when there is no copy', async () => {
    let pending: typeof copy | null = copy;
    const backend = makeBackend(await library(), { getSafetyCopy: async () => pending, discardSafetyCopy: async () => void (pending = null) });
    const user = userEvent.setup();
    await renderApp(backend, '#/');
    await user.click(await screen.findByRole('button', { name: 'I do not need it' }));
    await waitFor(() => expect(pending).toBeNull());
    expect(backend.downloads).toHaveLength(0);
    await renderApp(makeBackend(await library()), '#/');
    expect(screen.queryByText('YapShelf upgraded how it stores your library.')).toBeNull();
  });
});
