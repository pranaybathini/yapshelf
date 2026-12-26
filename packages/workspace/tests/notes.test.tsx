import { linkTo } from '@yapshelf/core/notes';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

afterEach(() => vi.useRealTimers());

async function open(hash = '#/notes', fill?: (repo: ReturnType<typeof newRepo>) => Promise<unknown>) {
  const repo = newRepo();
  await repo.save(syntheticConversations(2).map((c, i) => ({ ...c, title: i ? 'Bean beds' : 'Rain barrel' })));
  await fill?.(repo);
  const backend = makeBackend(repo);
  const user = userEvent.setup();
  await renderApp(backend, hash);
  await screen.findByRole('heading', { name: 'Notes', level: 1 });
  return { repo, backend, user };
}
const text = () => screen.getByLabelText<HTMLTextAreaElement>('Note text');
const saved = async (repo: ReturnType<typeof newRepo>) => (await repo.listItems({ type: 'note' })).map((i) => [i.title, i.content]);

it('keeps a note while you write it, with its first line as the name', async () => {
  const { repo, user } = await open();
  await user.click(screen.getAllByRole('button', { name: 'New note' })[0]!);
  expect(document.activeElement).toBe(screen.getByLabelText('Note title'));
  await user.click(text());
  await user.keyboard('# Watering plan{Enter}Twice a week');
  await waitFor(async () => expect(await saved(repo)).toEqual([['Watering plan', '# Watering plan\nTwice a week']]));
  expect(await screen.findByText('Saved')).toBeTruthy();
  await waitFor(() => expect(location.hash).toMatch(/^#\/notes\/[\w-]+$/));
  expect(text().value).toBe('# Watering plan\nTwice a week');
  await user.type(screen.getByLabelText('Note title'), ' 2027');
  await waitFor(async () => expect((await saved(repo))[0]![0]).toMatch(/2027$/));
});

it('leaves nothing behind when you write nothing', async () => {
  const { repo, user } = await open('#/notes/new');
  await user.type(screen.getByLabelText('Note title'), '  ');
  await user.click(screen.getByRole('link', { name: 'Home' }));
  expect(await saved(repo)).toEqual([]);
});

it('does not lose the last words when you go to another page at once', async () => {
  const { repo, user } = await open('#/notes/new');
  await user.click(text());
  await user.keyboard('Quick thought');
  location.hash = '#/graph';
  await waitFor(async () => expect((await saved(repo))[0]?.[1]).toBe('Quick thought'));
  expect((await repo.listItems()).length).toBe(1);
});

it('puts a link to a chat in the text with [[, and follows it', async () => {
  const { repo, user } = await open('#/notes/new');
  await user.click(text());
  await user.keyboard('See [[[[bean');
  const options = await screen.findByRole('listbox', { name: 'Link to' });
  expect(within(options).getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('Bean beds')]);
  await user.keyboard('{Enter}');
  expect(text().value).toBe('See [Bean beds](yapshelf://conversations/claude%3Asynthetic-1)');
  await waitFor(async () => expect(await saved(repo)).toHaveLength(1));
  await user.click(screen.getByRole('button', { name: 'Read' }));
  const link = (await screen.findAllByRole('link', { name: 'Bean beds' }))[0]!;
  expect(link.closest('.ys-note__read')).toBeTruthy();
  expect(link.getAttribute('href')).toBe('#/conversations/claude%3Asynthetic-1');
  expect(link.getAttribute('target')).toBeNull();
});

it('opens a note you have as a page to read, and starts writing where you click', async () => {
  const { repo, user } = await open('#/notes', (r) =>
    r.createItem({ type: 'note', title: 'Shed', content: `Paint it **green**, see ${linkTo('conversations', 'claude:synthetic-1', 'Bean beds')}.` }),
  );
  await user.click(screen.getByRole('link', { name: /Shed/ }));
  const page = (await screen.findByText('green')).closest<HTMLElement>('.ys-note__read')!;
  expect(page.textContent).toBe('Paint it green, see Bean beds.');
  expect(screen.queryByLabelText('Note text')).toBeNull();
  await user.click(within(page).getByText(/Paint it/));
  expect(document.activeElement).toBe(text());
  await user.keyboard(' Twice.');
  await waitFor(async () => expect((await saved(repo))[0]![1]).toMatch(/Bean beds\]\(.+\)\. Twice\.$/));
});

it('has the text ready to type in after Write, and follows a link instead of writing', async () => {
  const { user } = await open('#/notes', (r) => r.createItem({ type: 'note', title: 'Shed', content: `See ${linkTo('conversations', 'claude:synthetic-1', 'Bean beds')}` }));
  await user.click(screen.getByRole('link', { name: /Shed/ }));
  await user.click(await screen.findByRole('button', { name: 'Write' }));
  expect(document.activeElement).toBe(text());
  await user.click(screen.getByRole('button', { name: 'Read' }));
  const page = document.querySelector<HTMLElement>('.ys-note__read')!;
  await user.click(within(page).getByRole('link', { name: 'Bean beds' }));
  await waitFor(() => expect(location.hash).toBe('#/conversations/claude%3Asynthetic-1'));
});

it('ticks a to-do while you read, and keeps it', async () => {
  const { repo, user } = await open('#/notes', (r) => r.createItem({ type: 'note', title: 'Shed', content: '- [ ] Paint\n- [ ] Sweep' }));
  await user.click(screen.getByRole('link', { name: /Shed/ }));
  await user.click(await screen.findByRole('checkbox', { name: 'Sweep' }));
  await waitFor(async () => expect((await saved(repo))[0]![1]).toBe('- [ ] Paint\n- [x] Sweep'));
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Sweep' }).checked).toBe(true);
  expect(screen.queryByLabelText('Note text')).toBeNull();
});

it('shows the start of a note in the list in plain words', async () => {
  await open('#/notes', (r) => r.createItem({ type: 'note', title: 'Spring plan', content: '# Beds\n\n- [ ] Sow beans\n* [x] Mend the **barrel**\n1. Water' }));
  const link = within(screen.getByRole('region', { name: 'Your notes' })).getByRole('link', { name: /Spring plan/ });
  expect(link.textContent).toContain('Beds Sow beans Mend the barrel 1. Water');
});

it('formats what is selected', async () => {
  const { user } = await open('#/notes/new');
  await user.click(text());
  await user.keyboard('beans');
  text().setSelectionRange(0, 5);
  await user.click(screen.getByRole('button', { name: 'Bold' }));
  expect(text().value).toBe('**beans**');
  text().setSelectionRange(0, 0);
  await user.click(screen.getByRole('button', { name: 'To-do' }));
  expect(text().value).toBe('- [ ] **beans**');
  text().setSelectionRange(6, 15);
  fireEvent.keyDown(text(), { key: 'i', metaKey: true });
  expect(text().value).toBe('- [ ] _**beans**_');
});

it('finds a note by its words and deletes one after asking', async () => {
  const { repo, user } = await open('#/notes', async (r) => {
    await r.createItem({ type: 'note', title: 'Shed', content: 'Paint it green' });
    await r.createItem({ type: 'note', title: 'Path', content: 'Gravel' });
  });
  const list = within(screen.getByRole('region', { name: 'Your notes' }));
  expect(list.getAllByRole('listitem')).toHaveLength(2);
  await user.type(list.getByLabelText('Search notes'), 'green');
  expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('Shed')]);
  await user.click(list.getByRole('link', { name: /Shed/ }));
  await user.click(await screen.findByRole('button', { name: 'Delete note' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await waitFor(async () => expect((await repo.listItems()).map((i) => i.title)).toEqual(['Path']));
  await waitFor(() => expect(location.hash).toBe('#/notes'));
});

it('starts a note about a chat, and shows it beside the chat', async () => {
  const chat = 'claude:synthetic-1';
  const { repo, user } = await open(`#/notes/new?chat=${encodeURIComponent(chat)}`);
  expect(text().value).toBe(`${linkTo('conversations', chat, 'Bean beds')}\n\n`);
  // Only looking at it keeps nothing.
  expect(await saved(repo)).toEqual([]);
  await user.click(text());
  text().setSelectionRange(9999, 9999);
  await user.keyboard('Sow in May');
  await waitFor(async () => expect(await saved(repo)).toHaveLength(1));
  expect(screen.getByRole('region', { name: 'Linked here' }).textContent).toContain('Bean beds');
});

it('can be opened with G O and from the search box', async () => {
  const { user } = await open('#/notes', (r) => r.createItem({ type: 'note', title: 'Shed', content: 'Paint it green' }));
  location.hash = '#/';
  await screen.findByRole('link', { name: 'Notes' });
  await user.keyboard('go');
  await waitFor(() => expect(location.hash).toBe('#/notes'));
  await user.keyboard('{Control>}k{/Control}');
  await user.type(await screen.findByRole('combobox'), 'green');
  await user.click(await screen.findByRole('option', { name: /Shed/ }));
  await waitFor(() => expect(location.hash).toMatch(/^#\/notes\/[\w-]+$/));
});
