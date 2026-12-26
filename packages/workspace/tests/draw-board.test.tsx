import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { forgetDrawing } from '../src/views/graph/DrawBoard';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

beforeEach(forgetDrawing);

async function openBoard() {
  const repo = newRepo();
  await repo.save(syntheticConversations(4));
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await user.click(await screen.findByRole('button', { name: 'Shapes' }));
  await user.click(screen.getByRole('button', { name: 'Draw your own' }));
  const window = await screen.findByRole('dialog', { name: 'Draw with your chats' });
  return { user, window, board: within(window).getByRole('application', { name: 'Drawing board' }) };
}

const at = (x: number, y: number) => ({ clientX: x, clientY: y, button: 0, pointerId: 1 });
function drag(board: HTMLElement, ...points: [number, number][]) {
  fireEvent.pointerDown(board, at(...points[0]!));
  for (const p of points.slice(1)) fireEvent.pointerMove(board, at(...p));
  fireEvent.pointerUp(board, at(...points.at(-1)!));
}
const drawn = (board: HTMLElement) => board.querySelectorAll('[data-ink]').length;
const button = (name: string) => screen.getByRole('button', { name });

it('starts with a pen and nothing to rearrange yet', async () => {
  const { board, window } = await openBoard();
  expect(button('Pen').getAttribute('aria-pressed')).toBe('true');
  expect((button('Rearrange my chats') as HTMLButtonElement).disabled).toBe(true);
  expect(window.textContent).toContain('Write your name or draw something');
  drag(board, [100, 100], [140, 120], [200, 90]);
  expect(drawn(board)).toBe(1);
  expect((button('Rearrange my chats') as HTMLButtonElement).disabled).toBe(false);
  expect(window.textContent).not.toContain('Write your name or draw something');
});

it('undoes, brings back and clears', async () => {
  const { user, board } = await openBoard();
  drag(board, [100, 100], [200, 90]);
  drag(board, [100, 200], [200, 190]);
  await user.keyboard('{Control>}z{/Control}');
  expect(drawn(board)).toBe(1);
  await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
  expect(drawn(board)).toBe(2);
  await user.click(button('Undo'));
  expect(drawn(board)).toBe(1);
  await user.click(button('Redo'));
  await user.click(button('Clear'));
  expect(drawn(board)).toBe(0);
  // Clearing by accident is no disaster.
  await user.click(button('Undo'));
  expect(drawn(board)).toBe(2);
});

it('picks tools with a key, and a new shape can be moved, resized and deleted right away', async () => {
  const { user, board } = await openBoard();
  await user.keyboard('r');
  expect(button('Rectangle').getAttribute('aria-pressed')).toBe('true');
  drag(board, [100, 100], [200, 180], [300, 200]);
  expect(button('Select').getAttribute('aria-pressed')).toBe('true');
  const box = () => board.querySelector('[data-selection]')!;
  const sides = () => ['x', 'y', 'width', 'height'].map((name) => Number(box().getAttribute(name)));
  const before = sides();
  drag(board, [100, 150], [130, 160]);
  expect(sides()).toEqual([before[0]! + 30, before[1]! + 10, before[2], before[3]]);
  await user.keyboard('{ArrowLeft}');
  expect(sides()[0]).toBe(before[0]! + 20);
  fireEvent.pointerDown(board.querySelector('[data-handle]')!, at(320, 210));
  fireEvent.pointerMove(board, at(520, 310));
  fireEvent.pointerUp(board, at(520, 310));
  expect(sides()[2]!).toBeGreaterThan(before[2]! * 1.8);
  await user.keyboard('{Delete}');
  expect(drawn(board)).toBe(0);
});

it('writes with the keyboard alone', async () => {
  const { user, board } = await openBoard();
  await user.keyboard('t');
  board.focus();
  await user.keyboard('{Enter}');
  const field = await screen.findByRole('textbox', { name: 'Text' });
  // The letters are text now, not the names of tools.
  await user.type(field, 'Robot{Enter}');
  expect(board.textContent).toContain('Robot');
  expect(button('Select').getAttribute('aria-pressed')).toBe('true');
  // Nothing is left behind by a text without letters.
  await user.keyboard('t');
  board.focus();
  await user.keyboard('{Enter}{Escape}');
  expect(drawn(board)).toBe(1);
  expect(screen.getByRole('dialog', { name: 'Draw with your chats' })).toBeTruthy();
});

it('erases whatever the eraser passes, as one step', async () => {
  const { user, board } = await openBoard();
  drag(board, [100, 100], [100, 200]);
  drag(board, [200, 100], [200, 200]);
  drag(board, [500, 100], [500, 200]);
  await user.keyboard('e');
  drag(board, [90, 150], [101, 150], [199, 150], [260, 150]);
  expect(drawn(board)).toBe(1);
  await user.click(button('Undo'));
  expect(drawn(board)).toBe(3);
});

it('closes without a trace on the graph and still has the drawing the next time', async () => {
  const { user, board } = await openBoard();
  drag(board, [100, 100], [200, 90]);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByRole('status', { name: 'Map mode' }).textContent).toBe('');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Shapes' }));
  await user.click(screen.getByRole('button', { name: 'Shapes' }));
  await user.click(screen.getByRole('button', { name: 'Draw your own' }));
  expect(drawn(await screen.findByRole('application', { name: 'Drawing board' }))).toBe(1);
});

it('draws one line with one finger, whatever a second one does', async () => {
  const { board } = await openBoard();
  fireEvent.pointerDown(board, at(100, 100));
  fireEvent.pointerDown(board, { ...at(500, 500), pointerId: 2 });
  fireEvent.pointerMove(board, { ...at(520, 500), pointerId: 2 });
  fireEvent.pointerMove(board, at(150, 100));
  fireEvent.pointerUp(board, { ...at(520, 500), pointerId: 2 });
  fireEvent.pointerMove(board, at(200, 100));
  fireEvent.pointerUp(board, at(200, 100));
  expect(board.querySelector('[data-ink]')!.getAttribute('d')).toBe('M100 100L150 100L200 100');
});

it('does not leave for the search page while the board is open', async () => {
  const { user, board } = await openBoard();
  drag(board, [100, 100], [200, 90]);
  board.focus();
  await user.keyboard('/');
  expect(location.hash).toBe('#/graph');
  expect(screen.getByRole('dialog', { name: 'Draw with your chats' })).toBeTruthy();
});
