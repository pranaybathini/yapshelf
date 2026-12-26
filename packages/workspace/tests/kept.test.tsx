import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

const rust = 'Rust borrow checker help';

async function openRust() {
  const list = await screen.findByRole('listbox', { name: 'Conversations' });
  fireEvent.click(within(list).getByText(rust));
  return screen.findByRole('heading', { level: 1, name: rust });
}

describe('stars, tags, archive, bookmarks and notes', () => {
  it('stars from the reader and keeps it in the library, not the browser', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const id = seeded.find((c) => c.title === rust)!.id;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openRust();
    await user.click(screen.getByRole('button', { name: 'Add to favourites' }));
    await waitFor(async () => expect((await repo.getMeta(id))?.favoritedAt).toBeGreaterThan(0));
    expect(localStorage.getItem('yapshelf.favorites')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Remove from favourites' })).toBeTruthy();
  });

  it('moves stars saved by an older version into the library once', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const id = seeded[0]!.id;
    localStorage.setItem('yapshelf.favorites', JSON.stringify([id, 'gone:conversation']));
    await renderApp(makeBackend(repo));
    await waitFor(async () => expect((await repo.getMeta(id))?.favoritedAt).toBeGreaterThan(0));
    await waitFor(() => expect(localStorage.getItem('yapshelf.favorites')).toBeNull());
    expect(await repo.allMeta()).toHaveLength(1);
  });

  it('tags a conversation from the panel, filters by the tag, and removes it', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const id = seeded.find((c) => c.title === rust)!.id;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openRust();
    await user.click(screen.getByRole('tab', { name: /Notes/ }));
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.type(await screen.findByLabelText('Tags'), 'Systems, rust');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(async () => expect((await repo.getMeta(id))?.tags).toEqual(['Systems', 'rust']));
    expect(await screen.findByText('#Systems')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Remove tag rust' }));
    await waitFor(async () => expect((await repo.getMeta(id))?.tags).toEqual(['Systems']));

    await go('#/conversations');
    const tagFilter = await screen.findByLabelText('Tag');
    await user.selectOptions(tagFilter, 'Systems');
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    expect(within(list).getAllByRole('option')).toHaveLength(1);
    expect(within(list).getByText(rust)).toBeTruthy();
  });

  it('archives out of the main list and restores from the archive', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const id = seeded.find((c) => c.title === rust)!.id;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await repo.archiveConversations([id], true);
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    await waitFor(() => expect(within(list).queryByText(rust)).toBeNull());
    // The header counts the shelf you are looking at, not the archived one too.
    expect(screen.getByText(`${seeded.length - 1} conversations`)).toBeTruthy();

    await user.click(screen.getByRole('checkbox', { name: /Archived \(1\)/ }));
    expect(await within(await screen.findByRole('listbox', { name: 'Conversations' })).findByText(rust)).toBeTruthy();
  });

  it('bookmarks a message, lists it in Contents, and keeps a private note', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const c = seeded.find((x) => x.title === rust)!;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openRust();
    await user.click(screen.getAllByRole('button', { name: 'Bookmark this message' })[0]!);
    await waitFor(async () => expect((await repo.getMeta(c.id))?.bookmarks).toHaveLength(1));
    await user.click(screen.getByRole('tab', { name: /Contents/ }));
    expect(await screen.findByRole('region', { name: 'Bookmarks' })).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Remove bookmark' })[0]!);
    await waitFor(async () => expect(await repo.getMeta(c.id)).toBeUndefined());

    await user.click(screen.getByRole('tab', { name: /Notes/ }));
    const note = screen.getByLabelText('Private note');
    await user.type(note, 'Check the lifetime example');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(async () => expect((await repo.getMeta(c.id))?.note).toBe('Check the lifetime example'));
  });
});
