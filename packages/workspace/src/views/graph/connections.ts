import type { GraphEdge, GraphNode, KnowledgeGraph } from '@yapshelf/core/graph';

export interface Connection {
  node: GraphNode;
  edge: GraphEdge;
}

/** What a node is linked to: the links made by hand first, then the strongest. */
export function connectionsOf(graph: KnowledgeGraph, id: string): Connection[] {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const own = (c: Connection) => (c.edge.kind === 'link' ? 0 : 1);
  return graph.edges
    .filter((e) => e.a === id || e.b === id)
    .map((edge) => ({ edge, node: nodes.get(edge.a === id ? edge.b : edge.a)! }))
    .sort((a, b) => own(a) - own(b) || b.edge.weight - a.edge.weight || a.node.label.localeCompare(b.node.label));
}

/** Why two nodes are linked. `terms` are the words both chats use. */
export function reasonFor(edge: GraphEdge, terms: readonly string[]): string {
  if (edge.kind === 'link') return 'Linked by you';
  if (edge.kind === 'tag') return 'Has this tag';
  if (edge.kind === 'project') return edge.a.startsWith('p:') && edge.b.startsWith('p:') ? 'One project is inside the other' : 'In this project';
  return terms.length ? `Both mention ${terms.slice(0, 2).join(', ')}` : 'Similar wording';
}
