import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

const PLACES = [
  ['Support', 'https://yapshelf.pranaybathini.com/support/'],
  ['GitHub', 'https://github.com/pranaybathini/yapshelf'],
  ['Blog', 'https://yapshelf.pranaybathini.com/blog/'],
];

for (const [where, hash, filled] of [
  ['an empty library', '#/', false],
  ['Home', '#/', true],
  ['Settings', '#/settings', true],
] as const) {
  it(`has the support, GitHub and blog links in ${where}`, async () => {
    const repo = newRepo();
    if (filled) await seedFixtures(repo);
    await renderApp(makeBackend(repo), hash);
    const links = within(await screen.findByRole('list', { name: 'YapShelf on the web' })).getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual(PLACES);
    for (const a of links) expect([a.getAttribute('target'), a.getAttribute('rel')]).toEqual(['_blank', 'noreferrer']);
  });
}
