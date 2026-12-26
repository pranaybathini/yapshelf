import { buildGraph, clusterTitle, sharedTerms } from '@yapshelf/core/graph';
import type { Provider } from '@yapshelf/core/schema';
import type { LibrarySnapshot } from '@yapshelf/core/snapshot';
import { connectionsOf, reasonFor } from '@yapshelf/workspace/views/graph/connections';

export type Point = readonly [x: number, y: number, z: number];

export interface LiveNode {
  kind: 'chat' | 'project' | 'tag';
  name: string;
  /** Only for a chat: the app it came from, its day and how it starts. */
  app?: Provider;
  day?: string;
  start?: string;
  topic: number;
  /** Where it is on a sphere with a radius of 1. */
  at: Point;
  /** What it is connected to and why, in the order of the app. */
  near: { to: number; why: string; own?: true }[];
}

export interface LiveGraph {
  nodes: LiveNode[];
  topics: { name: string; chats: number; at: Point }[];
}

/** The most connections the list shows. */
const MOST = 7;
const START = 150;

/** The sample library as a graph to walk through. The app finds the topics, the connections and the reasons. */
export function liveGraph(snapshot: LibrarySnapshot): LiveGraph {
  const graph = buildGraph(snapshot);
  const chats = new Map(snapshot.conversations.map((c) => [c.id, c]));
  const at = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const places = onSphere(
    graph.nodes.map((n) => n.cluster),
    graph.edges.map((e) => [at.get(e.a)!, at.get(e.b)!]),
  );
  return {
    nodes: graph.nodes.map((n, i) => {
      const chat = n.kind === 'conversation' ? chats.get(n.ref) : undefined;
      const near = connectionsOf(graph, n.id)
        .slice(0, MOST)
        .map(({ node, edge }) => {
          const other = node.kind === 'conversation' ? chats.get(node.ref) : undefined;
          const words = edge.kind === 'similar' && chat && other ? sharedTerms(chat, other, graph.clusters[node.cluster]?.terms) : [];
          // From a project or a tag to a chat, the reason reads the other way round.
          const why = edge.kind === 'project' && !chat ? 'In this project' : reasonFor(edge, words);
          return { to: at.get(node.id)!, why, ...(edge.kind === 'link' ? { own: true as const } : {}) };
        });
      return {
        kind: chat ? 'chat' : n.kind === 'tag' ? 'tag' : 'project',
        name: n.kind === 'tag' ? `#${n.label.replace(/^#/, '')}` : n.label,
        ...(chat && { app: chat.provider, day: new Date(chat.createdAt ?? 0).toISOString().slice(0, 10), start: startOf(chat.messages[0]?.content ?? '') }),
        topic: n.cluster,
        at: places[i]!,
        near,
      };
    }),
    topics: graph.clusters.map((c, i) => ({ name: clusterTitle(c), chats: c.conversations, at: middle(places.filter((_, n) => graph.nodes[n]!.cluster === i)) })),
  };
}

function startOf(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= START ? line : `${line.slice(0, line.lastIndexOf(' ', START))}…`;
}

const rounded = (v: number[]): Point => {
  const size = Math.hypot(...v) || 1;
  return v.map((n) => Math.round((n / size) * 1000) / 1000) as unknown as Point;
};
const middle = (points: Point[]): Point => rounded([0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k]!, 0)));

/** Spreads `n` directions evenly over a sphere. */
const spread = (n: number, i: number) => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.399963) * r, y, Math.sin(i * 2.399963) * r];
};

/** Puts every topic in its own part of a sphere, with the same space around every dot. Always gives the same result. */
function onSphere(topicOf: number[], links: [number, number][]): Point[] {
  const topics = Math.max(...topicOf) + 1;
  const centres = Array.from({ length: topics }, (_, i) => spread(topics, i));
  const seen = new Map<number, number>();
  const spots = topicOf.map((topic, i) => {
    const n = seen.get(topic) ?? 0;
    seen.set(topic, n + 1);
    const [x, y, z] = centres[topic] ?? spread(topicOf.length, i);
    return [x! + Math.cos(n * 2.4) * 0.2, y! + Math.sin(n * 2.4) * 0.2, z! + Math.cos(n * 1.7) * 0.2];
  });
  const wanted = 3.3 / Math.sqrt(topicOf.length);
  for (let step = 0; step < 900; step++) {
    const heat = 0.5 * (1 - step / 900);
    const pull = spots.map(() => [0, 0, 0]);
    spots.forEach((a, i) => {
      spots.forEach((b, j) => {
        if (i === j) return;
        const apart = a.map((v, k) => v - b[k]!);
        const far = Math.max(0.01, Math.hypot(...apart));
        const reach = topicOf[i] === topicOf[j] ? wanted : wanted * 1.35;
        if (far < reach) apart.forEach((v, k) => (pull[i]![k]! += (v / far) * (reach - far) * 0.35));
      });
      centres[topicOf[i]!]?.forEach((v, k) => (pull[i]![k]! += (v - a[k]!) * 0.02));
    });
    for (const [a, b] of links) {
      if (topicOf[a] !== topicOf[b]) continue;
      spots[a]!.forEach((v, k) => {
        const d = (spots[b]![k]! - v) * 0.01;
        pull[a]![k]! += d;
        pull[b]![k]! -= d;
      });
    }
    spots.forEach((s, i) => {
      s.forEach((v, k) => (s[k] = v + pull[i]![k]! * heat));
      const size = Math.hypot(...s);
      s.forEach((v, k) => (s[k] = v / size));
    });
  }
  return spots.map(rounded);
}
