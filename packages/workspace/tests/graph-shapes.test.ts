import { expect, it } from 'vitest';
import { SHAPES, shapePlaces } from '../src/views/graph/shapes';

const nearest = (points: { x: number; y: number }[]) =>
  Math.min(...points.map((p, i) => Math.min(...points.map((q, j) => (i === j ? Infinity : Math.hypot(p.x - q.x, p.y - q.y))))));

it.each(SHAPES.map((s) => s.id))('has a place for every chat in the %s, none on top of another', (id) => {
  for (const n of [1, 2, 7, 90, 959]) {
    const { places, gap } = shapePlaces(id, n);
    expect(places).toHaveLength(n);
    expect(places.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    if (n > 1) expect(nearest(places)).toBeGreaterThan(gap * 0.35);
  }
});

it('draws a heart that is a heart: two bumps, a dip between them and a point below', () => {
  const { places } = shapePlaces('heart', 900);
  const top = (from: number, to: number) => Math.min(...places.filter((p) => p.x > from && p.x < to).map((p) => p.y));
  const width = Math.max(...places.map((p) => p.x));
  expect(top(-width * 0.05, width * 0.05)).toBeGreaterThan(top(width * 0.3, width * 0.6) + width * 0.1);
  const lowest = places.reduce((a, b) => (b.y > a.y ? b : a));
  expect(Math.abs(lowest.x)).toBeLessThan(width * 0.12);
});

it('draws a sphere that is a sphere: as wide as it is high, with the dots closer together towards the edge', () => {
  const { places } = shapePlaces('sphere', 900);
  const width = Math.max(...places.map((p) => p.x)) - Math.min(...places.map((p) => p.x));
  const height = Math.max(...places.map((p) => p.y)) - Math.min(...places.map((p) => p.y));
  expect(Math.abs(width / height - 1)).toBeLessThan(0.04);
  const from = places.map((p) => Math.hypot(p.x, p.y) / (width / 2));
  const perArea = (inner: number, outer: number) => from.filter((r) => r >= inner && r < outer).length / (outer ** 2 - inner ** 2);
  expect(perArea(0.85, 1)).toBeGreaterThan(perArea(0, 0.4) * 1.5);
});

it('keeps chats next to each other in the shape when they were next to each other in the list', () => {
  const { places } = shapePlaces('heart', 400);
  const step = places.slice(1).map((p, i) => Math.hypot(p.x - places[i]!.x, p.y - places[i]!.y));
  const average = step.reduce((a, b) => a + b, 0) / step.length;
  const width = Math.max(...places.map((p) => p.x)) * 2;
  expect(average).toBeLessThan(width * 0.12);
});

it('forms any shape of thousands of dots without a noticeable wait', () => {
  for (const { id } of SHAPES) {
    const from = performance.now();
    expect(shapePlaces(id, 3000).places).toHaveLength(3000);
    expect(performance.now() - from, id).toBeLessThan(300);
  }
});
