import type { Drawing, Mark } from '@yapshelf/core/drawing';
import type { GraphEdge, GraphNode, KnowledgeGraph } from '@yapshelf/core/graph';
import { expect, it } from 'vitest';
import { lanesOf } from '../src/views/graph/lanes';
import { shapePlaces } from '../src/views/graph/shapes';
import { GraphStage } from '../src/views/graph/stage';
import { timelineShape } from '../src/views/graph/timeline';

/** Twelve chats in two topics, one a week from January 2025, each linked to the one before. */
const count = 12;
const nodes = Array.from({ length: count }, (_, i): GraphNode => ({ id: `c:${i}`, ref: `${i}`, kind: 'conversation', label: `Secret ${i}`, cluster: i % 2, degree: 2, weight: 1 }));
const edges = nodes.slice(1).map((n, i): GraphEdge => ({ a: `c:${i}`, b: n.id, weight: 1, kind: 'similar' }));
const cluster = (index: number, label: string) => ({ index, label, terms: [label], conversations: 6, size: 6 });
const graph: KnowledgeGraph = { nodes, edges, clusters: [cluster(0, 'orchard'), cluster(1, 'compost')] };
const dates = new Map(nodes.map((n, i) => [n.ref, new Date(2025, 0, 6 + i * 7, 12).getTime()]));

/** The same chats three times over, in twenty topics of about the same size. */
const many: KnowledgeGraph = {
  nodes: Array.from({ length: 60 }, (_, i): GraphNode => ({ ...nodes[i % count]!, id: `c:many ${i}`, cluster: i % 20 })),
  edges: [],
  clusters: Array.from({ length: 20 }, (_, i) => ({ ...cluster(i, `topic${i}`), conversations: 3, size: 3 })),
};

function stage() {
  const made = new GraphStage(document.createElement('canvas'));
  made.setGraph(graph, dates, false);
  return made;
}
const spots = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'spots' ? m.spots : []));
const lines = (marks: readonly Mark[]) => marks.reduce((n, m) => n + (m.kind === 'lines' ? m.ends.length / 4 : 0), 0);
const words = (marks: readonly Mark[]) => marks.flatMap((m) => (m.kind === 'text' && (m.opacity ?? 1) > 0.5 ? [m.text] : []));

it('shows the chats one by one in the order they were started, and ends with all of them', () => {
  const film = stage().filmFor({ title: 'Graph' });
  const steps = Array.from({ length: 45 }, (_, i) => spots(film.at((i / 44) * film.seconds)).length);
  expect(steps[0]).toBe(0);
  expect(steps.at(-1)).toBe(count);
  expect(new Set(steps).size).toBe(count + 1);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
  expect(lines(film.at(film.seconds))).toBe(count - 1);
  // The end stays for a moment before the video stops.
  expect(film.at(film.seconds - 1.5)).toEqual(film.at(film.seconds));
});

it('says which month it has reached and how many chats there are', () => {
  const film = stage().filmFor({ title: 'Graph' });
  expect(words(film.at(0.4))).toEqual(['January 2025', '1 chat']);
  expect(words(film.at(film.seconds))).toEqual(['March 2025', '12 chats']);
});

it('names topics once they are there, and chats only when you export a part', () => {
  const made = stage();
  const all = made.filmFor({ title: 'Graph', names: true });
  expect(words(all.at(0.4)).join()).not.toMatch(/orchard|compost/i);
  expect(words(all.at(all.seconds)).join()).toMatch(/orchard/i);
  expect(words(all.at(all.seconds)).join()).not.toContain('Secret');
  const part = made.filmFor({ title: 'Graph', names: true, rest: false, only: new Set(['c:0', 'c:3']) });
  expect(spots(part.at(part.seconds))).toHaveLength(2 * 2);
  expect(words(part.at(part.seconds))).toEqual(expect.arrayContaining(['Secret 0', 'Secret 3', '2 chats']));
});

it('names only the largest topics, because there is no time to read more', () => {
  const made = new GraphStage(document.createElement('canvas'));
  made.setGraph(many, dates, false);
  const film = made.filmFor({ title: 'Graph', names: true });
  const names = words(film.at(film.seconds)).filter((text) => /^topic/i.test(text));
  expect(names.length).toBeGreaterThan(4);
  expect(names.length).toBeLessThanOrEqual(12);
});

it('plays only the history of a part, in front of the rest in grey', () => {
  const film = stage().filmFor({ title: 'Graph', only: new Set(['c:0', 'c:2', 'c:4']) });
  const start = film.at(0);
  expect(spots(start)).toHaveLength(count - 3);
  expect(words(start)).toEqual(['January 2025', '0 chats']);
  // The part ends in February, long before the rest.
  expect(words(film.at(film.seconds))).toEqual(['February 2025', '3 chats']);
});

it('keeps the names of the rows beside the timeline, and both in the middle', () => {
  const made = new GraphStage(document.createElement('canvas'));
  made.setGraph(many, dates, false);
  made.setShape(timelineShape(many, lanesOf(many, 14), dates));
  const film = made.filmFor({ title: 'Timeline' });
  const marks = film.at(film.seconds);
  const grid = marks.flatMap((m) => (m.kind === 'lines' ? m.ends.filter((_, i) => i % 2 === 0) : []));
  const names = marks.flatMap((m) => (m.kind === 'text' && m.x < Math.min(...grid) ? [m.x] : []));
  expect(names).toHaveLength(14);
  expect(Math.min(...grid) - Math.min(...names)).toBeLessThan(140);
  expect(Math.abs(Math.min(...names) - (film.width - Math.max(...grid)))).toBeLessThan(40);
});

it('keeps every dot inside the frame and clear of the date, also in a shape', () => {
  const made = stage();
  for (const arrange of [() => undefined, () => made.setShape(shapePlaces('heart', count))]) {
    arrange();
    const film = made.filmFor({ title: 'Graph' });
    expect(film.width / film.height).toBeCloseTo(16 / 9);
    const marks = film.at(film.seconds);
    const date = Math.min(...marks.flatMap((m) => (m.kind === 'text' ? [m.y - m.size / 2] : [])));
    for (const { x, y, r } of spots(marks)) {
      expect(x - r).toBeGreaterThan(0);
      expect(x + r).toBeLessThan(film.width);
      expect(y - r).toBeGreaterThan(0);
      expect(y + r).toBeLessThan(date);
    }
  }
});

it('leaves the graph on the page as it was', () => {
  const made = stage();
  const picture = (): Drawing => made.forFile({ title: 'Graph', names: true });
  const before = picture();
  const film = made.filmFor({ title: 'Graph' });
  film.at(1);
  expect(picture()).toEqual(before);
  // Nor does a change on the page end up halfway in a video.
  const end = film.at(film.seconds);
  made.setGraph({ ...graph, nodes: nodes.slice(0, 5), edges: edges.slice(0, 4) }, dates, false);
  expect(film.at(film.seconds)).toEqual(end);
});
