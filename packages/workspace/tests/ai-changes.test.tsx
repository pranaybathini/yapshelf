import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AiChange } from '@yapshelf/core/ai-changes';
import { expect, it, vi } from 'vitest';
import type { FolderSyncStatus } from '../src/backend';
import { fakeFolderSync, go, makeBackend, newRepo, renderApp } from './helpers';

const change = (id: string, text: string): AiChange => ({ id, at: Date.now() - 60_000, client: 'claude-code', text, undo: { kind: 'prompt', id } });

async function open(changes: AiChange[], undo: (id: string) => Promise<FolderSyncStatus>) {
  const folderSync = { ...fakeFolderSync(), status: async () => ({ connected: true, folderName: 'Shelf', changes }), undo: vi.fn(undo) };
  renderApp(makeBackend(newRepo(), { capabilities: { captureTabs: false, folderSync: true }, folderSync }));
  await go('#/connections');
  return folderSync;
}

it('lists what AI apps did, and takes a step back', async () => {
  const sync = await open([change('one', 'Linked “Sourdough” and “Rye”'), change('two', 'Added the prompt “Review”')], async () => ({
    connected: true,
    folderName: 'Shelf',
    changes: [change('two', 'Added the prompt “Review”')],
  }));
  const row = (await screen.findByText('Linked “Sourdough” and “Rye”')).closest('li')!;
  expect(row.textContent).toContain('claude-code');
  await userEvent.click(within(row).getByRole('button', { name: 'Undo: Linked “Sourdough” and “Rye”' }));
  expect(sync.undo).toHaveBeenCalledWith('one');
  await waitFor(() => expect(screen.queryByText('Linked “Sourdough” and “Rye”')).toBeNull());
  expect(screen.getByText('Added the prompt “Review”')).toBeTruthy();
});

it('says why a step cannot be undone, and keeps it', async () => {
  await open([change('one', 'Made the project “Kitchen”')], async () => {
    throw new Error('The project has something in it, so it stays.');
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Undo: Made the project “Kitchen”' }));
  expect(await screen.findByText('The project has something in it, so it stays.')).toBeTruthy();
  expect(screen.getByText('Made the project “Kitchen”')).toBeTruthy();
});

it('says what to ask for when nothing was done yet', async () => {
  await open([], async () => ({ connected: true }));
  expect(await screen.findByText(/Ask your AI app to link two chats/)).toBeTruthy();
});
