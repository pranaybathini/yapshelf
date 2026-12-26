import { emptyScene } from '@yapshelf/core/sketches';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { holdUnsaved, recoverUnsaved } from '../src/data/unsaved';
import { makeBackend, newRepo, renderApp } from './helpers';

const held = () => Object.keys(localStorage).filter((k) => k.startsWith('yapshelf.unsaved.'));
const notes = async (repo: ReturnType<typeof newRepo>) => (await repo.listItems({ type: 'note' })).map((i) => [i.title, i.content]);

vi.mock('../src/views/diagrams/Board', () => ({ Board: () => null }));
beforeEach(() => localStorage.clear());

it('brings back what you wrote right before the tab closed', async () => {
  const repo = newRepo();
  const backend = makeBackend(repo);
  const user = userEvent.setup();
  await renderApp(backend, '#/notes/new');
  // The tab is gone before the database answers.
  const save = vi.spyOn(repo, 'createItem').mockReturnValue(new Promise(() => {}));
  await user.click(await screen.findByLabelText('Note text'));
  await user.keyboard('Quick thought');
  act(() => void window.dispatchEvent(new Event('pagehide')));
  expect(held()).toHaveLength(1);
  await waitFor(() => expect(save).toHaveBeenCalled());
  cleanup();
  save.mockRestore();

  await renderApp(backend, '#/notes');
  expect(await within(await screen.findByRole('region', { name: 'Your notes' })).findByRole('link', { name: /Quick thought/ })).toBeTruthy();
  expect(await notes(repo)).toEqual([['Quick thought', 'Quick thought']]);
  expect(held()).toEqual([]);
});

it('keeps no copy when the database was fast enough', async () => {
  const repo = newRepo();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/notes/new');
  await user.click(await screen.findByLabelText('Note text'));
  await user.keyboard('Quick thought');
  act(() => void window.dispatchEvent(new Event('pagehide')));
  await waitFor(async () => expect(await notes(repo)).toHaveLength(1));
  await waitFor(() => expect(held()).toEqual([]));
});

it('keeps no copy of a diagram either, when only its name was changed', async () => {
  const repo = newRepo();
  const sketch = await repo.createSketch({ title: 'Plan' });
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), `#/diagrams/${sketch.id}`);
  await user.type(await screen.findByLabelText('Diagram title'), ' B');
  act(() => void window.dispatchEvent(new Event('pagehide')));
  expect(held()).toHaveLength(1);
  await waitFor(async () => expect((await repo.listSketches())[0]!.title).toBe('Plan B'));
  await waitFor(() => expect(held()).toEqual([]));
});

it('takes over a note and a diagram, and does it only once', async () => {
  const repo = newRepo();
  const { item } = await repo.createItem({ type: 'note', title: 'Shed', content: 'Paint' });
  const sketch = await repo.createSketch({ title: 'Plan' });
  const scene = emptyScene().replace('"elements":[]', '"elements":[{"id":"a","type":"text","text":"Well"}]');
  await new Promise((r) => setTimeout(r, 5));
  holdUnsaved({ note: item.id, patch: { title: 'Shed', content: 'Paint it green' } });
  holdUnsaved({ diagram: sketch.id, patch: { scene } });
  holdUnsaved({ note: null, patch: { title: 'New', content: 'Bulbs' } });
  const again = Object.fromEntries(held().map((k) => [k, localStorage.getItem(k)!]));
  await recoverUnsaved(repo);
  expect((await notes(repo)).sort()).toEqual([['New', 'Bulbs'], ['Shed', 'Paint it green']]);
  expect((await repo.listSketches())[0]).toMatchObject({ title: 'Plan', scene });
  // As when the write had arrived after all, and the copy was still there.
  for (const [k, v] of Object.entries(again)) localStorage.setItem(k, v);
  await repo.updateItem(item.id, { content: 'Paint it blue' });
  await recoverUnsaved(repo);
  expect((await notes(repo)).sort()).toEqual([['New', 'Bulbs'], ['Shed', 'Paint it blue']]);
  expect(held()).toEqual([]);
});

it('leaves alone what was deleted, and is not stopped by something it cannot read', async () => {
  const repo = newRepo();
  localStorage.setItem('yapshelf.unsaved.x', '{');
  localStorage.setItem('yapshelf.unsaved.y', '{"at":1,"note":7}');
  holdUnsaved({ note: 'gone', patch: { title: 'A', content: 'B' } });
  holdUnsaved({ diagram: 'gone', patch: { title: 'A' } });
  await recoverUnsaved(repo);
  expect(await repo.listItems()).toEqual([]);
  expect(await repo.listSketches()).toEqual([]);
  expect(held()).toEqual([]);
});
