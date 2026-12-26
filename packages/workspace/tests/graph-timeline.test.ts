import type { GraphNode, KnowledgeGraph } from '@yapshelf/core/graph';
import { expect, it } from 'vitest';
import { lanesOf } from '../src/views/graph/lanes';
import { timelineShape } from '../src/views/graph/timeline';

const at = (month: number, day = 1) => new Date(2025, month - 1, day).getTime();
/** Thirteen topics with 1 to 13 chats, and two chats without a topic. */
const sizes = Array.from({ length: 13 }, (_, i) => i + 1);
const nodes: GraphNode[] = [...sizes.flatMap((n, cluster) => Array.from({ length: n }, (_, i) => [cluster, i] as const)), [-1, 0] as const, [-1, 1] as const].map(([cluster, i]) => ({
  id: `c:${cluster}-${i}`, kind: 'conversation', label: `${cluster}-${i}`, ref: `${cluster}-${i}`, weight: 1, cluster, degree: 1,
}));
const graph: KnowledgeGraph = {
  nodes,
  edges: [],
  clusters: sizes.map((n, index) => ({ index, label: `#topic${index}, words, more`, conversations: n, size: n, terms: [], ...(index === 2 && { own: true as const }) })),
};
const dates = new Map(nodes.map((n, i) => [n.ref, at(1 + (i % 12), 1 + (i % 27))]));

it('gives your groups and the largest topics a lane each, and the rest one together', () => {
  const lanes = lanesOf(graph, 8);
  expect(lanes).toHaveLength(8);
  // A name you gave stays as it is; a topic is cut to two words.
  expect(lanes[0]!.label).toBe('#topic2, words, more');
  expect(lanes[1]!.label).toBe('Topic12, words');
  expect(lanes.at(-1)!.label).toBe('Other chats');
  expect(lanes.reduce((n, lane) => n + lane.nodes.length, 0)).toBe(nodes.length);
});

it('leaves out the last lane when every chat has a topic of its own lane', () => {
  const few = { ...graph, nodes: nodes.filter((n) => n.cluster >= 10), clusters: graph.clusters.slice(10) };
  expect(lanesOf(few, 8).map((l) => l.nodes.length)).toEqual([13, 12, 11]);
});

it('puts every chat at its date in its lane, without dots on top of each other', () => {
  const lanes = lanesOf(graph, 8);
  const shape = timelineShape(graph, lanes, dates)!;
  expect(shape.places).toHaveLength(nodes.length);
  const order = nodes.map((n, i) => ({ date: dates.get(n.ref)!, x: shape.places[i]!.x })).sort((a, b) => a.date - b.date);
  for (let i = 1; i < order.length; i++) expect(order[i]!.x).toBeGreaterThanOrEqual(order[i - 1]!.x);
  shape.chart!.lanes.forEach((lane, l) => {
    for (const n of lanes[l]!.nodes) {
      const { y } = shape.places[nodes.indexOf(n)]!;
      expect(y).toBeGreaterThan(lane.top);
      expect(y).toBeLessThan(lane.bottom);
    }
  });
  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < i; j++) expect(Math.hypot(shape.places[i]!.x - shape.places[j]!.x, shape.places[i]!.y - shape.places[j]!.y)).toBeGreaterThan(shape.gap * 0.9);
  }
  const ticks = shape.chart!.ticks;
  expect(ticks.length).toBeGreaterThan(5);
  expect(ticks.length).toBeLessThan(15);
});

it('also works when everything was saved on one day', () => {
  const shape = timelineShape(graph, lanesOf(graph, 8), new Map(nodes.map((n) => [n.ref, at(5, 5)])))!;
  for (const p of shape.places) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
});
