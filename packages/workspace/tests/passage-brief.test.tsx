import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { href } from '../src/router';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

it('collects passages across readers and copies the full text in selection order', async () => {
  sessionStorage.clear();
  const repo = newRepo();
  const [a, b] = await seedFixtures(repo);
  const backend = makeBackend(repo);
  const user = userEvent.setup();
  await renderApp(backend);
  for (const c of [a!, b!]) {
    await go(href({ name: 'conversations', id: c.id, messageId: c.messages[0]!.id }));
    await user.click((await screen.findAllByRole('button', { name: 'Add to brief' }))[0]!);
  }
  await user.click(screen.getByRole('button', { name: 'Brief (2)' }));
  const brief = await screen.findByRole('dialog', { name: 'Passage brief' });
  expect(within(brief).getAllByRole('link').map((a) => a.textContent)).toEqual([a!.title, b!.title]);
  await user.click(within(brief).getByRole('button', { name: 'Copy brief' }));
  expect(backend.copies[0]).toContain(a!.messages[0]!.content);
  expect(backend.copies[0]).toContain(b!.messages[0]!.content);
  await user.click(within(brief).getByRole('button', { name: `Remove passage from ${a!.title}` }));
  expect(within(brief).getAllByRole('link')).toHaveLength(1);
});
