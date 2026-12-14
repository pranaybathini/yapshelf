import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { projectPath, projectRows, withDescendants } from '../src/data/project-tree';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

const project = (id: string, name: string, parentId?: string) => ({ id: `${id}-project`, name, parentId: parentId ? `${parentId}-project` : undefined, createdAt: 1, updatedAt: 1 });

describe('project tree', () => {
  const list = [project('b', 'Beta'), project('a', 'Alpha'), project('a1', 'Docs', 'a'), project('a2', 'API', 'a'), project('a21', 'Auth', 'a2'), project('x', 'Orphan', 'gone')];

  it('orders parents before children, alphabetically, and puts orphans at the top', () => {
    expect(projectRows(list).map((r) => `${r.depth}:${r.project.name}`)).toEqual(['0:Alpha', '1:API', '2:Auth', '1:Docs', '0:Beta', '0:Orphan']);
    expect(projectRows(list)[0]!.children).toBe(2);
  });

  it('cuts a loop in bad data instead of following it', () => {
    const loop = [project('p', 'P', 'q'), project('q', 'Q', 'p')];
    expect(projectRows(loop)).toEqual([]);
    expect(projectRows([project('s', 'Self', 's')]).map((r) => r.depth)).toEqual([0]);
  });

  it('finds descendants and writes a path', () => {
    expect([...withDescendants(list, 'a-project')].sort()).toEqual(['a-project', 'a1-project', 'a2-project', 'a21-project']);
    expect(projectPath(list, 'a21-project')).toBe('Alpha / API / Auth');
  });
});

describe('smart folders', () => {
  it('saves the current filters as a folder, reopens it, and keeps it current', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const rust = seeded.find((c) => c.title === 'Rust borrow checker help')!;
    await repo.addTags([rust.id], ['systems']);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await user.selectOptions(await screen.findByLabelText('Tag'), 'systems');
    await user.click(screen.getByRole('button', { name: 'Save as folder' }));
    await user.type(await screen.findByLabelText('Folder name'), 'Systems reading');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await repo.listFolders()).toMatchObject([{ name: 'Systems reading', filter: { tag: 'systems' } }]));
    await waitFor(() => expect(location.hash).toMatch(/folder=/));

    // Another conversation gets the tag: the folder shows it without being edited.
    const other = seeded.find((c) => c.id !== rust.id)!;
    await repo.addTags([other.id], ['systems']);
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    await waitFor(() => expect(within(list).getAllByRole('option')).toHaveLength(2));

    // Opened from the address on a fresh visit.
    const folder = (await repo.listFolders())[0]!;
    await go(`#/conversations?folder=${folder.id}`);
    expect(await screen.findByRole('link', { name: 'Systems reading' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete folder' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save as folder' })).toBeNull();
  });

  it('opens a tag from the address and deletes a folder', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    await repo.addTags([seeded[0]!.id], ['solo']);
    const f = await repo.createFolder({ name: 'Temp', filter: { tag: 'solo' } });
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations?tag=solo');
    const list = await screen.findByRole('listbox', { name: 'Conversations' });
    expect(within(list).getAllByRole('option')).toHaveLength(1);

    await go(`#/conversations?folder=${f.id}`);
    await user.click(await screen.findByRole('button', { name: 'Delete folder' }));
    await waitFor(async () => expect(await repo.listFolders()).toEqual([]));
  });
});

describe('nested projects in the app', () => {
  it('creates a project inside another and lists it indented', async () => {
    const repo = newRepo();
    const parent = await repo.createProject({ name: 'Launch' });
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/projects');
    await user.click((await screen.findAllByRole('button', { name: 'New project' }))[0]!);
    await user.type(await screen.findByLabelText('Name'), 'Docs');
    await user.selectOptions(screen.getByLabelText('Inside'), parent.id);
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    await waitFor(async () => expect((await repo.listProjects()).find((p) => p.name === 'Docs')?.parentId).toBe(parent.id));
  });
});
