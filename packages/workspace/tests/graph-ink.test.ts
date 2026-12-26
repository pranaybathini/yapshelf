import { expect, it } from 'vitest';
import { boxOf, fitted, inkMarks, moved, resized, touches, type Ink } from '../src/views/graph/ink';
import { asShape, spread, type Mask } from '../src/views/graph/shapes';

const ink = (part: Partial<Ink>): Ink => ({ id: 1, kind: 'box', points: [{ x: 100, y: 100 }, { x: 300, y: 200 }], width: 10, filled: false, ...part });

it('knows what the pointer is on: the edge of an open shape, all of a filled one', () => {
  for (const kind of ['box', 'diamond', 'round'] as const) {
    expect(touches(ink({ kind }), { x: 200, y: 150 }), kind).toBe(false);
    expect(touches(ink({ kind, filled: true }), { x: 200, y: 150 }), kind).toBe(true);
    expect(touches(ink({ kind }), { x: 100, y: 150 }), kind).toBe(true);
    expect(touches(ink({ kind, filled: true }), { x: 340, y: 150 }), kind).toBe(false);
  }
  const line = ink({ kind: 'line' });
  expect(touches(line, { x: 200, y: 150 })).toBe(true);
  expect(touches(line, { x: 280, y: 110 })).toBe(false);
  // Between the letters counts too, or a word would be hard to pick up.
  expect(touches(ink({ kind: 'text', text: 'Ada' }), { x: 290, y: 110 })).toBe(true);
});

it('moves and resizes everything, and never turns it inside out', () => {
  const pen = ink({ kind: 'pen', points: [{ x: 0, y: 0 }, { x: 50, y: 20 }, { x: 100, y: 0 }] });
  expect(moved(pen, 5, -3).points).toEqual([{ x: 5, y: -3 }, { x: 55, y: 17 }, { x: 105, y: -3 }]);
  const larger = boxOf(resized(pen, { x: 200, y: 40 }));
  expect([larger.right, larger.bottom]).toEqual([200, 40]);
  // The sides keep their proportions wherever the pointer goes.
  const wide = boxOf(resized(pen, { x: 260, y: 10 }));
  expect(wide.right / wide.bottom).toBeCloseTo(5);
  const tiny = boxOf(resized(pen, { x: -400, y: -400 }));
  expect(tiny.right - tiny.left).toBeGreaterThan(5);
});

it('makes a drawing smaller when the window no longer holds it, and leaves it alone when it does', () => {
  const items = [ink({ points: [{ x: 100, y: 100 }, { x: 1800, y: 900 }] })];
  expect(fitted(items, { width: 2000, height: 1000 })).toBe(items);
  const box = boxOf(fitted(items, { width: 600, height: 400 })[0]!);
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(600);
  expect(box.bottom).toBeLessThanOrEqual(400);
});

it('turns ink into the shapes a file is made of', () => {
  expect(inkMarks([ink({})])[0]).toMatchObject({ kind: 'lines', width: 10 });
  expect(inkMarks([ink({ filled: true })])[0]).toMatchObject({ kind: 'area', edge: 5 });
  // A line has no inside to fill.
  expect(inkMarks([ink({ kind: 'line', filled: true })])[0]).toMatchObject({ kind: 'lines' });
  expect(inkMarks([ink({ kind: 'text', text: 'Ada', points: [{ x: 10, y: 0 }, { x: 200, y: 120 }] })])[0]).toMatchObject({ kind: 'text', text: 'Ada', x: 10, y: 60, size: 100 });
  // The dot on an i.
  expect(inkMarks([ink({ kind: 'pen', points: [{ x: 5, y: 5 }] })])[0]).toMatchObject({ kind: 'lines', ends: [5, 5, 5, 5] });
});

/** A ring, like the letter O. */
function ring(size: number, thick: number): Mask {
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (Math.abs(Math.hypot(x - size / 2, y - size / 2) - size * 0.4) < thick / 2) data[y * size + x] = 255;
  }
  return { width: size, height: size, data };
}

it('spreads few dots as evenly over a line as many', () => {
  const mask = ring(400, 14);
  for (const n of [1, 5, 12, 60, 400, 3000]) {
    const { points, gap } = spread(mask, n)!;
    expect(points).toHaveLength(n);
    // Every dot is on the ink, also where the line bends.
    for (const p of points) expect(Math.abs(Math.hypot(p.x - 200, p.y - 200) - 160), `${n} dots`).toBeLessThan(9);
    if (n < 5) continue;
    const near = points.map((p, i) => Math.min(...points.map((q, j) => (i === j ? Infinity : Math.hypot(p.x - q.x, p.y - q.y)))));
    expect(Math.min(...near), `${n} dots`).toBeGreaterThan(gap * 0.4);
    // No part of the ring is left out.
    const angles = points.map((p) => Math.atan2(p.y - 200, p.x - 200)).sort((a, b) => a - b);
    const widest = Math.max(...angles.map((a, i) => (i ? a - angles[i - 1]! : a + Math.PI * 2 - angles.at(-1)!)));
    expect(widest, `${n} dots`).toBeLessThan(((Math.PI * 2) / Math.min(n, 60)) * 2.2);
  }
  expect(spread({ width: 4, height: 4, data: new Uint8Array(16) }, 5)).toBeUndefined();
});

it('is quick with thousands of dots', () => {
  const mask = ring(1200, 30);
  const from = performance.now();
  expect(spread(mask, 3000)!.points).toHaveLength(3000);
  // It takes about a second. A busy machine gets more.
  expect(performance.now() - from).toBeLessThan(6000);
});

it('keeps the ink under the dots', () => {
  const shape = asShape([{ x: 150, y: 100 }, { x: 250, y: 200 }], 13, { marks: inkMarks([ink({})]), corners: [{ x: 100, y: 100 }, { x: 300, y: 200 }] });
  // The ink is in the middle, wherever its few dots are.
  expect(shape.ink!.corners).toEqual([{ x: -450, y: -225 }, { x: 450, y: 225 }]);
  expect(shape.places).toEqual([{ x: -225, y: -225 }, { x: 225, y: 225 }]);
  expect(shape.gap).toBe(58.5);
  expect(shape.ink!.marks[0]).toMatchObject({ kind: 'lines', width: 45 });
  expect((shape.ink!.marks[0] as { ends: number[] }).ends.slice(0, 2)).toEqual([-450, -225]);
});
