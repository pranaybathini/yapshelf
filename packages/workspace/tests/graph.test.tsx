import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, loadLook } from '../src/views/graph/look';
import { go, makeBackend, newRepo, renderApp, seedFixtures, syntheticConversations } from './helpers';

describe('Graph', () => {
  it('lists topics, finds nodes, and opens the selected one', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    await repo.addTags(seeded.map((c) => c.id).slice(0, 2), ['shared']);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/graph');
    expect(await screen.findByRole('heading', { level: 1, name: 'Graph' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Map of \d+ chats?/ })).toBeTruthy();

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

it('opens the graph around a source and links to the reason for its connection', async () => {
  const repo = newRepo();
  const [chat] = await seedFixtures(repo);
  await repo.addTags([chat!.id], ['reading']);
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chat!.id));
  const selected = await screen.findByRole('region', { name: 'Selected' });
  const related = within(selected).getByRole('link', { name: /reading.*Has this tag/ });
  expect(related.getAttribute('href')).toBe('#/graph/t%3Areading');
});

it('shows a small map on Home and opens the full graph from it', async () => {
  const repo = newRepo();
  await seedFixtures(repo);
  await renderApp(makeBackend(repo));
  expect(await screen.findByRole('img', { name: /Map of/ })).toBeTruthy();
  expect(screen.queryByLabelText('Find in graph')).toBeNull();
  await userEvent.setup().click(screen.getByRole('link', { name: 'Open the graph' }));
  expect(await screen.findByLabelText('Find in graph')).toBeTruthy();
});

it('keeps the map when a node is selected and walks its connections from the list', async () => {
  const repo = newRepo();
  const [chat] = await seedFixtures(repo);
  await repo.addTags([chat!.id], ['design']);
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chat!.id));
  const selected = () => within(screen.getByRole('region', { name: 'Selected' }));
  await screen.findByRole('region', { name: 'Selected' });
  expect(screen.getByRole('img', { name: /Map of .* selected/ })).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Connection map' })).toBeNull();
  await user.click(selected().getByRole('link', { name: /design.*Has this tag/ }));
  expect(selected().getByRole('link', { name: 'Open' }).getAttribute('href')).toContain('tag=design');
  await user.click(screen.getByRole('button', { name: 'Back' }));
  expect(selected().getByRole('heading', { name: chat!.title })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Show all' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Selected' })).toBeNull());
  expect(screen.getByRole('img', { name: /Map of/ })).toBeTruthy();
});

it('lets go of the selection with Escape', async () => {
  const repo = newRepo();
  const [chat] = await seedFixtures(repo);
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.type(await screen.findByLabelText('Find in graph'), chat!.title);
  await user.click(within(await screen.findByRole('region', { name: 'Matches' })).getAllByRole('button')[0]!);
  expect(await screen.findByRole('region', { name: 'Selected' })).toBeTruthy();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Selected' })).toBeNull());
});

type User = ReturnType<typeof userEvent.setup>;

/** Finds a chat by name and clicks it in the list of matches, which works like a click on its dot. */
async function clickMatch(user: User, title: string) {
  const find = screen.getByLabelText('Find in graph');
  await user.clear(find);
  await user.type(find, title);
  await user.click(within(await screen.findByRole('region', { name: 'Matches' })).getByRole('button', { name: title }));
}

/** Chats with nothing in common, so that every connection is one made by hand. */
async function strangers() {
  const repo = newRepo();
  const topics = ['Sourdough starter', 'Tax return', 'Bicycle gears'];
  const chats = syntheticConversations(3).map((c, i) => ({ ...c, title: topics[i]!, messages: [{ id: 'q', role: 'user' as const, content: topics[i]! }] }));
  await repo.save(chats);
  return { repo, chats };
}

it('links two chats by hand and removes the link again', async () => {
  const { repo, chats } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chats[0]!.id));
  const selected = () => within(screen.getByRole('region', { name: 'Selected' }));
  await user.click(within(await screen.findByRole('region', { name: 'Selected' })).getByRole('button', { name: 'Link to a chat' }));
  expect(screen.getByRole('status', { name: 'Map mode' }).textContent).toContain('Sourdough starter');
  await user.type(screen.getByLabelText('Find a chat'), 'tax{Enter}');
  await waitFor(() => expect(selected().getByRole('link', { name: /Tax return.*Linked by you/ })).toBeTruthy());
  expect(selected().getByRole('heading', { name: 'Sourdough starter' })).toBeTruthy();
  await user.click(selected().getByRole('button', { name: 'Remove the link to Tax return' }));
  await waitFor(() => expect(selected().queryByRole('link', { name: /Tax return/ })).toBeNull());
});

it('puts picked chats in a group, renames it and takes a chat out', async () => {
  const { repo, chats } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.click(await screen.findByRole('button', { name: 'Pick chats' }));
  await clickMatch(user, 'Sourdough starter');
  await clickMatch(user, 'Bicycle gears');
  const picked = within(screen.getByRole('region', { name: 'Picked' }));
  expect(picked.getByRole('heading', { name: '2 chats picked' })).toBeTruthy();
  await user.type(picked.getByLabelText('Group name'), 'Weekend');
  await user.click(picked.getByRole('button', { name: 'Group' }));

  const groups = within(await screen.findByRole('region', { name: 'Your groups' }));
  await user.click(await groups.findByRole('button', { name: /Weekend.*2/ }));
  const name = within(await screen.findByRole('region', { name: 'In this group' })).getByLabelText('Name');
  await user.clear(name);
  await user.type(name, 'Saturday');
  await user.click(screen.getByRole('button', { name: 'Rename' }));
  await screen.findByRole('heading', { name: 'Saturday' });
  await user.click(screen.getByRole('button', { name: 'Bicycle gears' }));
  const selected = within(await screen.findByRole('region', { name: 'Selected' }));
  expect(selected.getByText('Saturday')).toBeTruthy();
  await user.click(selected.getByRole('button', { name: 'Take out' }));
  await waitFor(() => expect(selected.queryByText('Saturday')).toBeNull());
  const kept = await repo.allMeta();
  expect(kept.filter((m) => m.group).map((m) => [m.conversationId, m.group])).toEqual([[chats[0]!.id, 'Saturday']]);
});

it('links two picked chats and leaves picking with Escape', async () => {
  const { repo } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.click(await screen.findByRole('button', { name: 'Pick chats' }));
  await clickMatch(user, 'Sourdough starter');
  await clickMatch(user, 'Tax return');
  await user.click(screen.getByRole('button', { name: 'Link these two' }));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Picked' })).toBeNull());
  expect(await screen.findByText(/1 link /)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Pick chats' }));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Picked' })).toBeNull());
});

it('arranges the chats as a shape and goes back to the graph', async () => {
  const { repo } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.click(await screen.findByRole('button', { name: 'Shapes' }));
  await user.click(within(screen.getByRole('dialog', { name: 'Shapes made of your chats' })).getByRole('button', { name: 'Heart' }));
  const mode = within(screen.getByRole('status', { name: 'Map mode' }));
  expect(mode.getByText('Heart')).toBeTruthy();
  expect(mode.getByRole('checkbox', { name: 'Lines' })).toBeTruthy();
  await user.click(mode.getByRole('button', { name: 'Back to the graph' }));
  expect(screen.queryByRole('checkbox', { name: 'Lines' })).toBeNull();
});

it('remembers how the graph should look', async () => {
  const { repo } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.click(await screen.findByRole('button', { name: 'Look' }));
  await user.selectOptions(screen.getByLabelText('Colour by'), 'Only my groups');
  fireEvent.change(screen.getByRole('slider', { name: 'Dot size' }), { target: { value: '1.5' } });
  expect(loadLook()).toMatchObject({ colour: 'groups', dots: 1.5 });
  await user.click(screen.getByRole('button', { name: 'Back to normal' }));
  expect(loadLook()).toEqual(DEFAULT_LOOK);
  localStorage.setItem('yapshelf.graph', '{"dots":99,"colour":"nope","repel":"x"');
  expect(loadLook()).toEqual(DEFAULT_LOOK);
  localStorage.setItem('yapshelf.graph', '{"dots":99,"colour":"nope","lines":2}');
  expect(loadLook()).toEqual({ ...DEFAULT_LOOK, lines: 2 });
});

it('keeps a topic that was found as a group of your own', async () => {
  const repo = newRepo();
  await repo.save(
    syntheticConversations(12).map((c, i) => {
      const words = i < 4 ? 'orchard citrus pruning grafting' : `subject${i} matter${i} question${i}`;
      return { ...c, title: words.split(' ')[0]! + i, messages: [{ id: 'q', role: 'user' as const, content: words }] };
    }),
  );
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  const topics = within(await screen.findByRole('region', { name: 'Topics' }));
  await user.click(await topics.findByRole('button', { name: /citrus/i }));
  await user.click(within(screen.getByRole('region', { name: 'In this topic' })).getByRole('button', { name: 'Keep as my group' }));
  const group = within(await screen.findByRole('region', { name: 'In this group' }));
  expect(group.getAllByRole('listitem')).toHaveLength(4);
  expect((await repo.allMeta()).filter((m) => m.group)).toHaveLength(4);
});

it('links from the side panel: a name in the list links instead of opening another chat', async () => {
  const { repo, chats } = await strangers();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chats[0]!.id));
  await user.click(within(await screen.findByRole('region', { name: 'Selected' })).getByRole('button', { name: 'Link to a chat' }));
  const panel = within(await screen.findByRole('region', { name: 'Link to a chat' }));
  expect(panel.getByRole('heading', { name: /Sourdough starter/ })).toBeTruthy();
  expect(document.activeElement).toBe(panel.getByLabelText('Find a chat'));
  await user.type(panel.getByLabelText('Find a chat'), 'bicycle');
  expect(panel.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Bicycle gears')]);
  await user.click(panel.getByRole('button', { name: /Bicycle gears/ }));
  const selected = within(await screen.findByRole('region', { name: 'Selected' }));
  expect(selected.getByRole('heading', { name: 'Sourdough starter' })).toBeTruthy();
  await waitFor(() => expect(selected.getByRole('link', { name: /Bicycle gears.*Linked by you/ })).toBeTruthy());
  expect(screen.getByText('Linked')).toBeTruthy();
});

it('offers no chat that is linked already, and leaves linking with Cancel', async () => {
  const { repo, chats } = await strangers();
  await repo.linkChats(chats[0]!.id, chats[1]!.id);
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chats[0]!.id));
  await user.click(within(await screen.findByRole('region', { name: 'Selected' })).getByRole('button', { name: 'Link to a chat' }));
  const panel = within(await screen.findByRole('region', { name: 'Link to a chat' }));
  expect(panel.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Bicycle gears')]);
  await user.click(panel.getByRole('button', { name: 'Cancel' }));
  expect(await screen.findByRole('region', { name: 'Selected' })).toBeTruthy();
});

it('previews a chat in plain words and tells two chats with the same title apart', async () => {
  const repo = newRepo();
  const text = 'kafka partition rebalancing consumer lag throughput broker';
  const chats = syntheticConversations(3).map((c, i) => ({
    ...c,
    title: i ? 'Tailor my CV' : 'Start',
    createdAt: new Date(2026, 8, 6 + i).getTime(),
    updatedAt: new Date(2026, 8, 6 + i).getTime(),
    messages: [{ id: 'q', role: 'user' as const, content: `[image](https://files.example.com/secret-name.png?sig=1)\n\n**Look** at \`this\`: ${text}` }],
  }));
  await repo.save(chats);
  await renderApp(makeBackend(repo), '#/graph/' + encodeURIComponent('c:' + chats[0]!.id));
  const selected = within(await screen.findByRole('region', { name: 'Selected' }));
  expect(selected.getByText(`Look at this: ${text}`)).toBeTruthy();
  const names = selected.getAllByRole('link', { name: /Tailor my CV/ }).map((a) => a.textContent).sort();
  expect(names).toEqual([expect.stringMatching(/Sep 7|7 Sept?/), expect.stringMatching(/Sep 8|8 Sept?/)]);
});
