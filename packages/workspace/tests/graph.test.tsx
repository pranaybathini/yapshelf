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

it('starts in orbit mode and switches to a flat map with matching controls', async () => {
  const repo = newRepo();
  await seedFixtures(repo);
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  expect((await screen.findByRole('button', { name: '3D' })).getAttribute('aria-pressed')).toBe('true');
  await user.click(screen.getByRole('button', { name: '2D' }));
  expect(screen.getByRole('button', { name: '2D' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/Drag or use arrow keys to pan/)).toBeTruthy();
});

it('opens the graph around a source and links to the reason for its connection', async () => {
  const repo = newRepo();
  const [chat] = await seedFixtures(repo);
  await repo.addTags([chat!.id], ['reading']);
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chat!.id));
  const selected = await screen.findByRole('region', { name: 'Selected' });
  const related = within(selected).getByRole('link', { name: /Tag membership.*reading/ });
  expect(related.getAttribute('href')).toBe('#/graph/t%3Areading');
});

it('puts the interactive map on Home and opens the full graph from it', async () => {
  const repo = newRepo();
  await seedFixtures(repo);
  await renderApp(makeBackend(repo));
  expect(await screen.findByRole('img', { name: /Map of/ })).toBeTruthy();
  expect(screen.queryByLabelText('Find in graph')).toBeNull();
  await userEvent.setup().click(screen.getByRole('link', { name: /Explore graph/ }));
  expect(await screen.findByLabelText('Find in graph')).toBeTruthy();
});

it('shows direct links and moves between nodes without leaving the focused map',async()=>{
 const repo=newRepo(); const [chat]=await seedFixtures(repo);
 await repo.addTags([chat!.id],['design']);
 const user=userEvent.setup();
 await renderApp(makeBackend(repo),'#/graph/'+encodeURIComponent('c:'+chat!.id));
 const map=within(await screen.findByRole('region',{name:'Connection map'}));
 await user.click(map.getByRole('button',{name:/design/}));
 expect(within(screen.getByRole('region',{name:'Selected'})).getByRole('link',{name:'Open'}).getAttribute('href')).toContain('tag=design');
 await user.click(screen.getByRole('button',{name:/Back$/}));
 expect(within(screen.getByRole('region',{name:'Selected'})).getByText(chat!.title)).toBeTruthy();
 await user.click(screen.getByRole('button',{name:/Overview/}));
 await waitFor(()=>expect(screen.queryByRole('region',{name:'Connection map'})).toBeNull());
});
