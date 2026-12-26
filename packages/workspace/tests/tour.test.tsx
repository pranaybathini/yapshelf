import { SITES, providerForUrl } from '@yapshelf/core/hosts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { TOUR_KEY } from '../src/data/tour';
import { fakeFolderSync, makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const tour = () => screen.findByRole('dialog', { name: /./ });
const step = async () => (await tour()).querySelector('h2')!.textContent;

async function open({ hash = '#/', chats = 0, folder = true } = {}) {
  const repo = newRepo();
  if (chats) await repo.save(syntheticConversations(chats));
  const folderSync = fakeFolderSync();
  const backend = makeBackend(repo, { platform: 'extension', capabilities: { captureTabs: true, folderSync: folder }, ...(folder ? { folderSync } : {}) });
  const user = userEvent.setup();
  await renderApp(backend, hash, { tour: true });
  return { user, folderSync, backend, repo };
}

it('starts the first time the library is opened, walks through the parts, and does not come back', async () => {
  const { user } = await open();
  expect(await step()).toBe('Welcome to YapShelf');
  const seen = [await step()];
  for (let i = 0; i < 20 && screen.queryByRole('button', { name: /^(Start|Next|Not now)$/ }); i++) {
    await user.click(screen.getByRole('button', { name: /^(Start|Next|Not now)$/ }));
    seen.push(await step());
  }
  // Every part of the app is named, and the page behind it is that part.
  expect(seen.join('\n')).toMatch(/backup folder[\s\S]*Save[\s\S]*Library[\s\S]*Knowledge[\s\S]*Notes[\s\S]*Diagrams[\s\S]*Graph[\s\S]*Insights[\s\S]*Prompts[\s\S]*AI apps/);
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(location.hash).toBe('#/');
  expect(localStorage.getItem(TOUR_KEY)).toBeTruthy();
});

it('shows each part behind the step, with keys to go on, back and out', async () => {
  const { user } = await open({ chats: 2 });
  await tour();
  await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
  expect(await step()).toMatch(/Library/);
  expect(location.hash).toBe('#/conversations');
  // The page behind cannot be used by accident.
  expect(document.querySelector('.ys-shell')!.closest('[inert]')).toBeTruthy();
  await user.keyboard('{ArrowLeft}');
  expect(await step()).toMatch(/Save/);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(localStorage.getItem(TOUR_KEY)).toBeTruthy();
  expect(document.querySelector('[inert]')).toBeNull();
});

it('lets you choose the backup folder in it, and links to that folder', async () => {
  const { user, folderSync } = await open();
  await user.click(await screen.findByRole('button', { name: 'Start' }));
  const card = within(await tour());
  expect(card.getByText(/Removing YapShelf deletes/)).toBeTruthy();
  await user.click(card.getByRole('button', { name: 'Choose a folder' }));
  await user.click(await card.findByRole('button', { name: 'Open the folder YapShelf' }));
  expect(folderSync.calls).toEqual(['choose', 'show']);
  // The button that was pressed is gone, and the keys still work.
  await user.keyboard('{ArrowRight}');
  expect(await step()).toBe('Save a chat');
});

it('names every site that chats can be saved from', async () => {
  const { user, backend } = await open();
  await tour();
  await user.keyboard('{ArrowRight}{ArrowRight}');
  const list = within(await tour()).getByRole('list', { name: 'Sites' });
  expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(['ChatGPT', 'Claude', 'Gemini', 'Grok', 'Perplexity', 'DeepSeek', 'Copilot']);
  await user.click(within(list).getByRole('button', { name: 'Gemini' }));
  expect(backend.opened).toEqual(['https://gemini.google.com/']);
  for (const site of SITES) expect(providerForUrl(new URL(site.url))).toBe(site.provider);
});

it('offers the same sites on the first screen of an empty library', async () => {
  const { user, backend } = await open();
  await user.keyboard('{Escape}');
  await user.click(within(screen.getByRole('list', { name: 'Sites' })).getByRole('button', { name: 'Perplexity' }));
  expect(backend.opened).toEqual(['https://www.perplexity.ai/']);
});

it('does not get in the way of a page that was opened on purpose, and can be taken again from Settings', async () => {
  const { user } = await open({ hash: '#/settings', folder: false });
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(await screen.findByRole('button', { name: 'Show me around' }));
  expect(await step()).toBe('Welcome to YapShelf');
  // Without folders in this browser it says how to keep a backup instead.
  await user.click(screen.getByRole('button', { name: 'Start' }));
  expect(screen.queryByRole('button', { name: 'Choose a folder' })).toBeNull();
  expect((await tour()).textContent).toContain('backup file');
});
