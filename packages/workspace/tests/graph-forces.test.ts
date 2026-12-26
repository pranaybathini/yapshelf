import { expect, it } from 'vitest';
import { createForces, type ForceLink, type ForceNode } from '../src/views/graph/forces';

const settle = (f: ReturnType<typeof createForces>, steps = 300) => {
  for (let i = 0; i < steps && f.step(); i++);
};
const chain = (n: number): { nodes: ForceNode[]; links: ForceLink[] } => ({
  nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, cluster: -1, pull: 0 })),
  links: Array.from({ length: n - 1 }, (_, i) => ({ a: i, b: i + 1, weight: 1 })),
});
const apart = (f: ReturnType<typeof createForces>, i: number, j: number) => Math.hypot(f.x[i]! - f.x[j]!, f.y[i]! - f.y[j]!);

it('settles, with linked dots closer together than the rest, the same way every time', () => {
  const { nodes, links } = chain(30);
  const run = () => {
    const f = createForces(nodes, links);
    settle(f, 1000);
    return f;
  };
  const f = run();
  expect(f.step()).toBe(false);
  expect(apart(f, 3, 4)).toBeLessThan(apart(f, 3, 20));
  expect([...f.x, ...f.y].every(Number.isFinite)).toBe(true);
  expect([...run().x]).toEqual([...f.x]);
});

it('takes the neighbours along when a dot is dragged, and lets go again', () => {
  const { nodes, links } = chain(6);
  const f = createForces(nodes, links);
  settle(f);
  const before = f.x[1]!;
  const to = f.x[0]! + 600;
  f.hold(0, to, f.y[0]!);
  settle(f, 120);
  expect(f.x[0]).toBe(to);
  expect(f.x[1]! - before).toBeGreaterThan(150);
  f.release();
  settle(f, 1000);
  expect(f.step()).toBe(false);
});

it('gathers the members of a group', () => {
  const nodes = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, cluster: i % 10 === 0 ? 0 : -1, pull: i % 10 === 0 ? 0.3 : 0 }));
  const f = createForces(nodes, []);
  settle(f, 1000);
  const middle = (ids: number[]) => ({ x: ids.reduce((s, i) => s + f.x[i]!, 0) / ids.length, y: ids.reduce((s, i) => s + f.y[i]!, 0) / ids.length });
  const reach = (ids: number[]) => Math.max(...ids.map((i) => Math.hypot(f.x[i]! - middle(ids).x, f.y[i]! - middle(ids).y)));
  expect(reach([0, 10, 20, 30])).toBeLessThan(reach([1, 11, 21, 31]) * 0.6);
});

it('moves every dot to its place in a shape and back to the graph', () => {
  const { nodes, links } = chain(12);
  const f = createForces(nodes, links);
  settle(f);
  const places = nodes.map((_, i) => ({ x: i * 50, y: 7 }));
  f.arrange(places);
  settle(f, 1000);
  places.forEach((p, i) => {
    expect(f.x[i]).toBeCloseTo(p.x, 0);
    expect(f.y[i]).toBeCloseTo(p.y, 0);
  });
  f.arrange(undefined);
  settle(f, 1000);
  expect(Math.abs(f.x[11]! - f.x[0]!)).toBeLessThan(540);
});

it('starts where the dots were', () => {
  const { nodes, links } = chain(3);
  const f = createForces(nodes, links, { at: (id) => (id === 'n1' ? { x: 70, y: -20 } : undefined) });
  expect([f.x[1], f.y[1]]).toEqual([70, -20]);
});

it('keeps up with a large library', () => {
  const n = 3000;
  const nodes = Array.from({ length: n }, (_, i) => ({ id: `n${i}`, cluster: i % 200, pull: 0.03 }));
  const links = Array.from({ length: n * 2 }, (_, i) => ({ a: i % n, b: (i * 7 + 13) % n, weight: 0.5 }));
  const f = createForces(nodes, links);
  for (let i = 0; i < 10; i++) f.step();
  const start = performance.now();
  for (let i = 0; i < 20; i++) f.step();
  // About 60 frames a second leaves 16 ms. The limit allows for a slow, busy machine.
  expect((performance.now() - start) / 20).toBeLessThan(60);
});

it('stays free after dots were sent back to where they were', () => {
  const nodes = ['a', 'b', 'c'].map((id) => ({ id, cluster: 0, pull: 0 }));
  const f = createForces(nodes, [{ a: 0, b: 1, weight: 1 }]);
  while (f.step());
  const home = nodes.map((_, i) => ({ x: f.x[i]!, y: f.y[i]! }));
  f.arrange(nodes.map((_, i) => ({ x: i * 500, y: 0 })));
  while (f.step());
  f.arrange(home, true);
  while (f.step());
  expect(f.x[0]).toBeCloseTo(home[0]!.x, 3);
  // The physics is back: a neighbour follows again.
  f.hold(0, f.x[0]! + 800, f.y[0]!);
  for (let i = 0; i < 200; i++) f.step();
  expect(f.x[1]! - home[1]!.x).toBeGreaterThan(300);
});
