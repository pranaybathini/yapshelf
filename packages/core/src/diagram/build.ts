import { clusterTitle, type KnowledgeGraph } from '../graph';
import { PROVIDER_LABELS, type Conversation } from '../schema';
import type { Diagram, DiagramGroup, DiagramNode } from './types';

/** What a graph does not know about itself. */
export interface DiagramSource {
  title: string;
  /** Where a node is on the map. */
  placeOf: (id: string) => { x: number; y: number } | undefined;
  /** The colour of a cluster on the map, if it has one. */
  colourOf: (cluster: number) => string | undefined;
  chats: ReadonlyMap<string, Pick<Conversation, 'provider' | 'createdAt' | 'savedAt'>>;
}

const MIDDLE = { x: 0, y: 0 };

function groupsOf(graph: KnowledgeGraph, source: DiagramSource): DiagramGroup[] {
  return graph.clusters.map((c) => {
    const colour = source.colourOf(c.index);
    return { index: c.index, label: clusterTitle(c), ...(colour && { colour }) };
  });
}

/** Every dot of the graph, or only some of them, with the links between them. */
export function diagramOf(graph: KnowledgeGraph, source: DiagramSource, only?: ReadonlySet<string>): Diagram {
  const nodes = graph.nodes
    .filter((n) => !only || only.has(n.id))
    .map((n): DiagramNode => {
      const chat = n.kind === 'conversation' ? source.chats.get(n.ref) : undefined;
      return {
        id: n.id,
        label: n.label,
        kind: n.kind === 'conversation' ? 'chat' : n.kind,
        ...(source.placeOf(n.id) ?? MIDDLE),
        ...(n.cluster >= 0 && { group: n.cluster }),
        ...(chat && { app: PROVIDER_LABELS[chat.provider], date: chat.createdAt ?? chat.savedAt }),
      };
    });
  const ids = new Set(nodes.map((n) => n.id));
  const used = new Set(nodes.map((n) => n.group));
  return {
    title: source.title,
    nodes,
    links: graph.edges.filter((e) => ids.has(e.a) && ids.has(e.b)).map((e) => ({ a: e.a, b: e.b, reason: e.kind, weight: e.weight })),
    groups: groupsOf(graph, source).filter((g) => used.has(g.index)),
  };
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** More boxes than this are no overview. All links between them still fit in Mermaid. */
const MOST_TOPICS = 30;
const OTHERS = -1;

/** One box per topic, app or group, with how many links there are between each two. Readable for a library of any size: small topics share a box. */
export function topicsDiagram(graph: KnowledgeGraph, source: DiagramSource): Diagram {
  const present = new Map<number, number>();
  for (const n of graph.nodes) if (n.kind === 'conversation') present.set(n.cluster, (present.get(n.cluster) ?? 0) + 1);
  const largest = graph.clusters.filter((c) => present.has(c.index)).sort((a, b) => +!!b.own - +!!a.own || present.get(b.index)! - present.get(a.index)! || a.index - b.index);
  const fits = largest.length + +present.has(OTHERS) <= MOST_TOPICS;
  const named = new Set(largest.slice(0, fits ? MOST_TOPICS : MOST_TOPICS - 1).map((c) => c.index));
  const boxOf = (cluster: number) => (named.has(cluster) ? cluster : OTHERS);
  const boxes = new Map<number, { x: number; y: number; dots: number; chats: number }>();
  const clusterOf = new Map(graph.nodes.map((n) => [n.id, boxOf(n.cluster)]));
  for (const n of graph.nodes) {
    const index = boxOf(n.cluster);
    const box = boxes.get(index) ?? { x: 0, y: 0, dots: 0, chats: 0 };
    const { x, y } = source.placeOf(n.id) ?? MIDDLE;
    boxes.set(index, { x: box.x + x, y: box.y + y, dots: box.dots + 1, chats: box.chats + +(n.kind === 'conversation') });
  }
  const between = new Map<string, { a: number; b: number; links: number }>();
  for (const e of graph.edges) {
    const [a, b] = [clusterOf.get(e.a)!, clusterOf.get(e.b)!].sort((x, y) => y - x);
    // The other chats have nothing in common, so what they are linked to says nothing.
    if (a === b || a === OTHERS || b === OTHERS) continue;
    const key = `${a} ${b}`;
    between.set(key, { a: a!, b: b!, links: (between.get(key)?.links ?? 0) + 1 });
  }
  const groups = groupsOf(graph, source);
  const names = new Map(groups.map((g) => [g.index, g.label]));
  const shown = [...boxes].filter(([, box]) => box.chats).sort(([a], [b]) => (a < 0 ? 1 : b < 0 ? -1 : a - b));
  const ids = new Set(shown.map(([index]) => index));
  const most = Math.max(1, ...[...between.values()].map((l) => l.links));
  return {
    title: source.title,
    nodes: shown.map(([index, box]) => ({
      id: `topic:${index}`,
      label: `${names.get(index) ?? 'Other chats'} (${count(box.chats, 'chat')})`,
      kind: 'topic',
      x: box.x / box.dots,
      y: box.y / box.dots,
      ...(index >= 0 && { group: index }),
    })),
    links: [...between.values()]
      .filter((l) => ids.has(l.a) && ids.has(l.b))
      .map((l) => ({ a: `topic:${l.a}`, b: `topic:${l.b}`, reason: 'topics', weight: l.links / most, label: count(l.links, 'link') })),
    groups: groups.filter((g) => ids.has(g.index)),
  };
}
