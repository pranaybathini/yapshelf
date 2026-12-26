import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

describe('the shell and its navigation', () => {
  it('groups the destinations by what you are doing, and has no separate Search link', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    await renderApp(makeBackend(repo));
    const nav = screen.getByRole('navigation', { name: 'Workspace' });

    // Three groups; the first has no heading.
    expect(within(nav).getByText('Explore')).toBeTruthy();
    expect(within(nav).getByText('Tools')).toBeTruthy();
    const understand = within(nav).getByRole('list', { name: 'Explore' });
    expect(within(understand).getAllByRole('link').map((a) => a.textContent?.replace(/\d+waiting for review$/, '').trim())).toEqual(['Knowledge', 'Graph', 'Insights']);
    const reuse = within(nav).getByRole('list', { name: 'Tools' });
    expect(within(reuse).getAllByRole('link').map((a) => a.textContent)).toEqual(['Prompts', 'Studio', 'Diagrams', 'Export']);

    // Search lives in the launcher (and `/`), not in the list of places.
    expect(within(nav).queryByRole('link', { name: /^Search/ })).toBeNull();
    expect(within(nav).getByRole('button', { name: /^Search everything/ }).textContent).toContain('Search everything');
  });

  it('the launcher opens one search that also finds text inside conversations', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo));
    await user.click(screen.getByRole('button', { name: /^Search everything/ }));
    const box = await screen.findByRole('combobox', { name: /Search everything/ });
    await user.type(box, 'borrow');
    // Titles are listed, and one entry runs the full-text search.
    const full = await screen.findByRole('option', { name: /Search all text for “borrow”/ });
    fireEvent.click(full);
    await waitFor(() => expect(location.hash).toBe('#/search?q=borrow'));
  });

  it('folds the sidebar to a rail while you read, and opens it again on request', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo));
    const nav = () => screen.getByRole('navigation', { name: 'Workspace' });
    expect(nav().className).not.toContain('is-collapsed');

    await go('#/conversations');
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    fireEvent.click(within(list).getByText('Rust borrow checker help'));
    await screen.findByRole('heading', { level: 1, name: 'Rust borrow checker help' });
    expect(nav().className).toContain('is-collapsed');
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Library' })).toBeTruthy();

    // Remember the reader preference separately from the library.
    await user.click(within(nav()).getByRole('button', { name: 'Expand sidebar' }));
    expect(JSON.parse(localStorage.getItem('yapshelf.appearance')!).readerSidebarExpanded).toBe(true);
    expect(nav().className).not.toContain('is-collapsed');

    await go('#/');
    await waitFor(() => expect(nav().className).not.toContain('is-collapsed'));
  });
});

it('changes the theme directly from the top bar and keeps it on navigation', async () => {
  const user = userEvent.setup();
  await renderApp(makeBackend(newRepo()));
  const pick = (name: string) => within(screen.getByRole('group', { name: 'Appearance' })).getByRole('button', { name });
  await user.click(pick('Sepia Reading theme'));
  expect(document.documentElement.dataset.ysTheme).toBe('sepia');
  await go('#/graph');
  expect(pick('Sepia Reading theme').getAttribute('aria-pressed')).toBe('true');
  // The phone button steps to the next theme, which after the last is "system".
  await user.click(screen.getByRole('button', { name: /^Change theme/ }));
  expect(document.documentElement.dataset.ysTheme).toBeUndefined();
  expect(screen.queryByRole('combobox', { name: 'Theme' })).toBeNull();
});

it('keeps the dock and theme buttons usable with the sidebar fully hidden', async () => {
  const user = userEvent.setup();
  await renderApp(makeBackend(newRepo()));
  await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
  const dock = screen.getByRole('navigation', { name: 'Quick access' });
  await user.click(within(dock).getByRole('link', { name: 'Go to Settings' }));
  await screen.findByRole('heading', { name: 'Settings', level: 1 });
  expect(screen.getByRole('group', { name: 'Appearance' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Show sidebar' }));
  expect(screen.queryByRole('button', { name: 'Show sidebar' })).toBeNull();
});

it('resumes a specific message and lets you revisit another chat without losing your place', async () => {
  const repo = newRepo();
  const [chat] = await seedFixtures(repo);
  const message = chat!.messages[1]!;
  await repo.toggleBookmark(chat!.id, message.id);
  const user = userEvent.setup();
  const path = '#/conversations/' + encodeURIComponent(chat!.id) + '?m=' + encodeURIComponent(message.id);
  await renderApp(makeBackend(repo), path);
  await go('#/');
  const target = screen.getByRole('link', { name: 'Resume' }).getAttribute('href');
  expect(target).toBe(path);
  await user.click(screen.getByRole('button', { name: 'Rediscover' }));
  expect(screen.getByRole('link', { name: 'Read chat' }).getAttribute('href')).not.toBe(path);
  await user.click(screen.getByRole('button', { name: 'Back to latest' }));
  expect(screen.getByRole('link', { name: 'Resume' }).getAttribute('href')).toBe(target);
  await user.click(screen.getByRole('button', { name: 'Bookmarks' }));
  expect(screen.getByRole('link', { name: new RegExp(chat!.title) }).getAttribute('href')).toBe(target);
});

it('magnifies nearby dock icons and resets when the pointer leaves', async () => {
  await renderApp(makeBackend(newRepo()));
  const dock = screen.getByRole('navigation', { name: 'Quick access' });
  const items = within(dock).getAllByRole('link');
  items[0]!.getBoundingClientRect = () => new DOMRect(0, 0, 56, 48);
  fireEvent.pointerMove(dock, { clientX: 308, pointerType: 'mouse' });
  expect(within(dock).getByRole('link', { name: 'Go to Prompts' }).style.getPropertyValue('--lift')).toBe('1');
  expect(items[4]!.style.getPropertyValue('--lift')).toBe('0.25');
  expect(items[0]!.style.getPropertyValue('--lift')).toBe('0');
  fireEvent.pointerLeave(dock);
  expect(items[4]!.style.getPropertyValue('--lift')).toBe('');
});

it('finds project names and prompt bodies from the keyboard launcher',async()=>{
 const repo=newRepo();await repo.createPrompt({title:'Review code',body:'Review the Alpine build'});await repo.createProject({name:'Alpine trail'});
 const user=userEvent.setup();await renderApp(makeBackend(repo));
 await user.click(screen.getByRole('button',{name:/^Search everything/}));
 await user.type(screen.getByRole('combobox',{name:/Search everything/}),'alpine');
 expect(screen.getByRole('option',{name:/Alpine trail/})).toBeTruthy();
 await user.click(screen.getByRole('option',{name:/Review code/}));
 expect(await screen.findByRole('button',{name:'Copy prompt'})).toBeTruthy();
});
