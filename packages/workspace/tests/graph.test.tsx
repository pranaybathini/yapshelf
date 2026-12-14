import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

describe('Graph', () => {
  it('lists topics, finds nodes, and opens the selected one', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    await repo.addTags(seeded.map((c) => c.id).slice(0, 2), ['shared']);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/graph');
    expect(await screen.findByRole('heading', { level: 1, name: 'Graph' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Map of \d+ conversations?/ })).toBeTruthy();

    const topics = await screen.findByRole('heading', { name: 'Topics' });
    expect(topics.parentElement!.querySelectorAll('li').length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText('Find in graph'), 'shared');
    const matches = await screen.findByRole('region', { name: 'Matches' });
    await user.click(within(matches).getByRole('button', { name: '#shared' }));
    const selected = await screen.findByRole('region', { name: 'Selected' });
    const open = within(selected).getByRole('link', { name: 'Open' });
    expect(open.getAttribute('href')).toBe('#/conversations?tag=shared');
  });

  it('hides tags when asked', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    await repo.addTags([seeded[0]!.id], ['solo-tag']);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/graph');
    await user.type(await screen.findByLabelText('Find in graph'), 'solo-tag');
    expect(await screen.findByRole('region', { name: 'Matches' })).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'Tags' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Matches' })).toBeNull());
  });

  it('explains itself on an empty library', async () => {
    await renderApp(makeBackend(newRepo()));
    await go('#/graph');
    expect(await screen.findByText('Nothing to map yet')).toBeTruthy();
  });
});
