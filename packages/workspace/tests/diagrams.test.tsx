import { emptyScene } from '@yapshelf/core/sketches';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { expect, it, vi } from 'vitest';
import type { Drawing } from '../src/views/diagrams/useSaved';
import { makeBackend, newRepo, renderApp } from './helpers';

const sceneWith = (text: string, more: object = {}) => JSON.stringify({ type: 'excalidraw', version: 2, elements: [{ id: 't', type: 'text', text }], appState: {}, files: {}, ...more });

// The board itself needs a canvas; the browser tests draw on the real one. This one “draws” with a button.
vi.mock('../src/views/diagrams/Board', () => ({
  Board: ({ scene, onChange, ref }: { scene: string; onChange: (drawing: Drawing) => void; ref?: Ref<object> }) => {
    const gone = useRef(false);
    // As on the real one, there is nothing to read once it has left the page.
    useEffect(() => () => void (gone.current = true), []);
    const drawing: Drawing = { scene: () => (gone.current ? emptyScene() : sceneWith('Well and pump')), picture: () => Promise.resolve('data:image/webp;base64,AAAA') };
    useImperativeHandle(ref, () => ({ scene: () => sceneWith('now'), exportPicture: () => undefined }));
    return (
      <div aria-label="Board">
        <output>{scene}</output>
        <button onClick={() => onChange(drawing)}>Draw</button>
      </div>
    );
  },
}));

async function open(hash = '#/diagrams', fill?: (repo: ReturnType<typeof newRepo>) => Promise<unknown>) {
  const repo = newRepo();
  await fill?.(repo);
  const backend = makeBackend(repo);
  const user = userEvent.setup();
  await renderApp(backend, hash);
  return { repo, backend, user };
}

it('starts a diagram and keeps what you draw', async () => {
  const { repo, user } = await open();
  await user.click(await screen.findByRole('button', { name: 'New diagram' }));
  await user.click(await screen.findByRole('button', { name: 'Draw' }));
  await user.type(screen.getByLabelText('Diagram title'), 'Watering');
  await waitFor(async () => expect((await repo.listSketches())[0]).toMatchObject({ title: 'Watering', scene: sceneWith('Well and pump'), thumb: 'data:image/webp;base64,AAAA' }));
  expect(await screen.findByText('Saved')).toBeTruthy();
  await user.click(screen.getByRole('link', { name: 'All diagrams' }));
  const list = await screen.findByRole('list', { name: 'Your diagrams' });
  expect(within(list).getByRole('link', { name: /Watering/ })).toBeTruthy();
});

it('keeps the last strokes when you leave at once', async () => {
  const { repo, user } = await open();
  await user.click(await screen.findByRole('button', { name: 'New diagram' }));
  await user.click(await screen.findByRole('button', { name: 'Draw' }));
  location.hash = '#/graph';
  await waitFor(async () => expect((await repo.listSketches())[0]!.scene).toContain('Well and pump'));
});

it('finds a diagram by the words in it', async () => {
  const { user } = await open('#/diagrams', async (repo) => {
    await repo.createSketch({ title: 'One', scene: sceneWith('compost bins') });
    await repo.createSketch({ title: 'Two', scene: emptyScene() });
  });
  await user.type(await screen.findByLabelText('Search diagrams'), 'compost');
  expect(screen.getAllByRole('listitem').map((li) => li.textContent).filter((t) => /One|Two/.test(t!))).toEqual([expect.stringContaining('One')]);
});

it('opens an Excalidraw file without what would load something, and says when a file is not one', async () => {
  const { repo, user } = await open();
  const input = await screen.findByLabelText<HTMLInputElement>('Excalidraw file');
  await user.upload(input, new File(['{"a":1}'], 'other.json'));
  expect(await screen.findByText('There is no drawing in this file')).toBeTruthy();
  expect(await repo.listSketches()).toEqual([]);
  await user.upload(input, new File([sceneWith('Shed', { files: { x: { dataURL: 'https://example.com/a.png' } } })], 'Garden plan.excalidraw'));
  await screen.findByLabelText('Diagram title');
  const [made] = await repo.listSketches();
  expect(made).toMatchObject({ title: 'Garden plan' });
  expect(made!.scene).toContain('Shed');
  expect(made!.scene).not.toContain('example.com');
});

it('downloads the diagram as a file, and deletes it after asking', async () => {
  const { repo, backend, user } = await open('#/diagrams', (r) => r.createSketch({ title: 'Plan: the shed!', scene: sceneWith('x') }));
  const download = vi.spyOn(backend, 'download');
  await user.click(await screen.findByRole('link', { name: /Plan/ }));
  await user.click(await screen.findByRole('button', { name: 'Download as an Excalidraw file' }));
  expect(download).toHaveBeenCalledWith(sceneWith('now'), 'Plan-the-shed.excalidraw', 'application/json');
  await user.click(screen.getByRole('button', { name: 'Delete diagram' }));
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
  await waitFor(async () => expect(await repo.listSketches()).toEqual([]));
  expect(location.hash).toBe('#/diagrams');
});
