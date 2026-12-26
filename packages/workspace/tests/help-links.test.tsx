import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp } from './helpers';

const PLACES = [
  ['Support', 'https://yapshelf.pranaybathini.com/support/'],
  ['GitHub', 'https://github.com/pranaybathini/yapshelf'],
  ['Blog', 'https://yapshelf.pranaybathini.com/blog/'],
];

const placesIn = (list: HTMLElement) =>
  within(list)
    .getAllByRole('link')
    .map((a) => {
      expect([a.getAttribute('target'), a.getAttribute('rel')]).toEqual(['_blank', 'noreferrer']);
      return [a.textContent, a.getAttribute('href')];
    });

it('keeps the support, GitHub and blog links in the sidebar on every page', async () => {
  const repo = newRepo();
  await renderApp(makeBackend(repo), '#/');
  const nav = screen.getByRole('navigation', { name: 'Workspace' });
  for (const hash of ['#/', '#/notes', '#/settings']) {
    await go(hash);
    expect(placesIn(await within(nav).findByRole('list', { name: 'YapShelf on the web' }))).toEqual(PLACES);
  }
});

it('has the same links in Settings, for a sidebar that is folded', async () => {
  await renderApp(makeBackend(newRepo()), '#/settings');
  expect(placesIn(await screen.findByRole('list', { name: 'Help and links' }))).toEqual(PLACES);
  await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
  expect(screen.queryByRole('list', { name: 'YapShelf on the web' })).toBeNull();
  expect(screen.getByRole('list', { name: 'Help and links' })).toBeTruthy();
});
