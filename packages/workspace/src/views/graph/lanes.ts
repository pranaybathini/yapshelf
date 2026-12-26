import { clusterTitle, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';

/** One row of the timeline or the heatmap: a group, a topic, an app, or all chats that have no row of their own. */
export interface Lane {
  label: string;
  /** -1 for the other chats. */
  cluster: number;
  nodes: GraphNode[];
}

/** At most `most` rows: your groups first, then the largest topics, then everything else together. */
export function lanesOf(graph: KnowledgeGraph, most: number): Lane[] {
  const chats = graph.nodes.filter((n) => n.kind === 'conversation');
  const clusters = graph.clusters.filter((c) => c.own || c.conversations > 1).sort((a, b) => +!!b.own - +!!a.own || b.conversations - a.conversations);
  const fits = clusters.length <= most && chats.every((n) => clusters.some((c) => c.index === n.cluster));
  const shown = clusters.slice(0, fits ? most : most - 1);
  const lanes = shown.map((c): Lane => ({ label: clusterTitle(c), cluster: c.index, nodes: [] }));
  const byCluster = new Map(lanes.map((lane) => [lane.cluster, lane]));
  const others: Lane = { label: 'Other chats', cluster: -1, nodes: [] };
  for (const n of chats) (byCluster.get(n.cluster) ?? others).nodes.push(n);
  return others.nodes.length ? [...lanes, others] : lanes;
}

/** Some chats with a reason to look at them together: a cell of the heatmap or something worth a look. */
export interface Listing {
  title: string;
  detail?: string;
  /** Nodes of the graph. */
  ids: string[];
}
