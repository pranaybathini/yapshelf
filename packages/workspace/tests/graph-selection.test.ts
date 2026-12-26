import type { GraphEdge, GraphNode, KnowledgeGraph } from '@yapshelf/core/graph';
import { expect, it } from 'vitest';
import { connectionsOf, reasonFor } from '../src/views/graph/connections';
import { namesInTheClear, placeNames, shortenTo } from '../src/views/graph/labels';
import { clusterHues, huesFor } from '../src/views/graph/look';
import { between, fitView, viewOn, zoomAt } from '../src/views/graph/view';

const node = (id: string, kind: GraphNode['kind'] = 'conversation'): GraphNode => ({ id, kind, label: id, ref: id, weight: 1, cluster: 0, degree: 1 });
const edge = (a: string, b: string, weight: number, kind: GraphEdge['kind'] = 'similar'): GraphEdge => ({ a, b, kind, weight });
const graph: KnowledgeGraph = {
  nodes: [node('a'), node('b'), node('c'), node('d'), node('t', 'tag')],
  edges: [edge('a', 'b', 0.3), edge('c', 'a', 0.9), edge('t', 'a', 0.7, 'tag'), edge('b', 'c', 1), edge('c', 'd', 1)],
  clusters: [],
};
const stage = { width: 1000, height: 600 };
const onStage = (p: { x: number; y: number }, view: { k: number; x: number; y: number }) => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y });

it('lists only what a node is linked to itself, the strongest link first', () => {
  expect(connectionsOf(graph, 'a').map((c) => c.node.id)).toEqual(['c', 't', 'b']);
  expect(connectionsOf(graph, 'd').map((c) => c.node.id)).toEqual(['c']);
  expect(connectionsOf(graph, 'missing')).toEqual([]);
  // A link made by hand comes before a stronger one that was found.
  const mine = { ...graph, edges: [...graph.edges, edge('a', 'd', 0.1, 'link')] };
  expect(connectionsOf(mine, 'a')[0]!.node.id).toBe('d');
});

it('says why two nodes are linked in plain words', () => {
  expect(reasonFor(edge('a', 'b', 1), ['oven', 'flour', 'yeast'])).toBe('Both mention oven, flour');
  expect(reasonFor(edge('a', 'b', 1), [])).toBe('Similar wording');
  expect(reasonFor(edge('a', 'b', 1, 'link'), ['oven'])).toBe('Linked by you');
  expect(reasonFor(edge('a', 't', 1, 'tag'), [])).toBe('Has this tag');
  expect(reasonFor(edge('c:a', 'p:x', 1, 'project'), [])).toBe('In this project');
  expect(reasonFor(edge('p:a', 'p:x', 1, 'project'), [])).toBe('One project is inside the other');
});

it('brings the connections into the middle with room for their names', () => {
  const points = [{ x: 90, y: 40 }, { x: 130, y: 60 }, { x: 110, y: 30 }];
  const view = viewOn(points, stage, { k: 1, x: 0, y: 0 });
  expect(view.k).toBeGreaterThan(1);
  for (const at of points.map((p) => onStage(p, view))) {
    expect(at.x).toBeGreaterThan(150);
    expect(at.x).toBeLessThan(stage.width - 150);
    expect(at.y).toBeGreaterThan(50);
    expect(at.y).toBeLessThan(stage.height - 50);
  }
});

it('stays close enough to the whole map to keep its place on it', () => {
  const whole = { k: 0.5, x: 500, y: 300 };
  const alone = viewOn([{ x: 10, y: 10 }], stage, whole);
  expect(alone.k).toBeLessThanOrEqual(whole.k * 3);
  expect(onStage({ x: 10, y: 10 }, alone)).toEqual({ x: 500, y: 300 });
  const everywhere = viewOn([{ x: -900, y: -500 }, { x: 900, y: 500 }], stage, whole);
  expect(everywhere.k).toBe(whole.k);
});

it('fits everything on the stage and zooms around the pointer', () => {
  const points = [{ x: -400, y: -900 }, { x: 700, y: 300 }];
  const view = fitView(points, stage);
  for (const at of points.map((p) => onStage(p, view))) {
    expect(at.x).toBeGreaterThan(0);
    expect(at.x).toBeLessThan(stage.width);
    expect(at.y).toBeGreaterThan(0);
    expect(at.y).toBeLessThan(stage.height);
  }
  expect(fitView([], stage)).toEqual({ k: 1, x: 500, y: 300 });
  const pointer = { x: 200, y: 100 };
  const under = { x: (pointer.x - view.x) / view.k, y: (pointer.y - view.y) / view.k };
  const closer = zoomAt(view, 1.5, pointer);
  expect(closer.k).toBeCloseTo(view.k * 1.5);
  expect(onStage(under, closer).x).toBeCloseTo(pointer.x);
  expect(onStage(under, closer).y).toBeCloseTo(pointer.y);
  expect(zoomAt(view, 1e9, pointer).k).toBeLessThan(10);
});

it('glides from one view to another', () => {
  const [from, to] = [{ k: 1, x: 0, y: 0 }, { k: 4, x: -300, y: 50 }];
  expect(between(from, to, 1, stage).x).toBeCloseTo(to.x);
  expect(between(from, to, 0.5, stage).k).toBeCloseTo(2);
});

it('puts a name beside its dot without covering another name or dot', () => {
  const room = { width: 400, height: 200 };
  const label = (id: string, x: number, y: number, width = 80) => ({ id, x, y, width, gap: 10 });
  const dot = (id: string, x: number, y: number) => ({ id, x, y, r: 8 });
  const place = (labels: ReturnType<typeof label>[], dots = labels.map((l) => dot(l.id, l.x, l.y))) => placeNames(labels, dots, room);

  expect(place([label('a', 100, 50)])).toEqual([{ id: 'a', left: 110, y: 50 }]);
  expect(place([label('a', 100, 50)], [dot('a', 100, 50), dot('b', 150, 52)])).toEqual([{ id: 'a', left: 10, y: 50 }]);
  expect(place([label('a', 360, 50)])).toEqual([{ id: 'a', left: 270, y: 50 }]);
  expect(place([label('a', 200, 50), label('b', 205, 55)]).map((l) => l.id)).toEqual(['a', 'b']);
  expect(place([label('a', 200, 50, 300), label('b', 205, 64, 300)], []).map((l) => l.id)).toEqual(['a']);
  expect(place([label('off', 100, 900)])).toEqual([]);
});

it('keeps a name off the lines when another side of its dot is free', () => {
  const room = { width: 400, height: 300 };
  const label = { id: 'a', x: 200, y: 150, width: 80, gap: 14 };
  const line = (dx: number, dy: number) => Array.from({ length: 12 }, (_, i) => ({ x: 200 + (dx * i) / 11, y: 150 + (dy * i) / 11 }));
  const right = placeNames([label], [], room, line(150, 0))[0]!;
  expect(right.left + label.width).toBeLessThan(200);
  const bothSides = placeNames([label], [], room, [...line(150, 0), ...line(-150, 0)])[0]!;
  expect(Math.abs(bothSides.y - 150)).toBeGreaterThan(10);
  expect(placeNames([label], [], room, [...line(150, 0), ...line(-150, 0), ...line(0, 100), ...line(0, -100)])).toHaveLength(1);
});

it('names the first of two dots that are too close for both names, and never writes over a dot', () => {
  const label = (id: string, x: number) => ({ id, x, y: 100, width: 80, gap: 12 });
  const room = { width: 400, height: 200 };
  const wall = [40, 60, 80, 120, 140, 160].flatMap((x) => [84, 88, 100, 112, 116].map((y) => ({ x, y, r: 4 })));
  expect(namesInTheClear([label('a', 100), label('c', 300)], [], room)).toEqual([
    { id: 'a', left: 60, y: 112 },
    { id: 'c', left: 260, y: 112 },
  ]);
  expect(namesInTheClear([label('a', 100), label('c', 300)], wall, room).map((n) => n.id)).toEqual(['c']);
  expect(namesInTheClear([label('a', 100)], [{ x: 100, y: 114, r: 4 }], room)).toEqual([{ id: 'a', left: 112, y: 100 }]);
});

it('gives each group its own colour for as long as there are enough', () => {
  const names = ['Garden', 'Work', 'Trip', 'Books', 'Money'];
  expect(new Set(huesFor(names, 5)).size).toBe(5);
  expect(huesFor([...names, 'More'], 5).slice(0, 5)).toEqual(huesFor(names, 5));
  expect(huesFor(['garden'], 5)).toEqual(huesFor(['Garden'], 5));
});

it('colours your groups and the largest topics, and never two topics alike', () => {
  const clusters = Array.from({ length: 9 }, (_, index) => ({ index, label: `t${index}`, conversations: 9 - index, size: 9 - index, terms: [], ...(index < 2 && { own: true as const }) }));
  const some = { ...graph, clusters };
  const hues = clusterHues(some, 'topics', false);
  expect([...hues.keys()]).toEqual([0, 1, 2, 3, 4]);
  expect(new Set(hues.values()).size).toBe(5);
  expect([...clusterHues(some, 'groups', false).keys()]).toEqual([0, 1]);
  expect(clusterHues(some, 'groups', true).size).toBe(9);
  expect(clusterHues(some, 'topics', false, true).size).toBe(7);
});

it('cuts a name to the width there is, and always comes to an end', () => {
  const measure = (text: string) => text.length * 7;
  const name = 'A topic with quite a long name, words';
  expect(shortenTo(name, 1000, measure)).toBe(name);
  const cut = shortenTo(name, 116, measure);
  expect(measure(cut)).toBeLessThanOrEqual(116);
  expect(cut).toBe('A topic with qu…');
  expect(shortenTo(name, 0, measure)).toBe('…');
});
