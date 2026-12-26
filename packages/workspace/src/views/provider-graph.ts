import type { KnowledgeGraph } from '@yapshelf/core/graph';
import { PROVIDERS, PROVIDER_LABELS, type Provider } from '@yapshelf/core/schema';

/** Only the chats and the links between them. */
export function chatsOnly(graph: KnowledgeGraph): KnowledgeGraph {
  const nodes = graph.nodes.filter((n) => n.kind === 'conversation');
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, clusters: graph.clusters.filter((c) => c.conversations > 0), edges: graph.edges.filter((e) => ids.has(e.a) && ids.has(e.b)) };
}

/** Group only chats. Shared projects and tags have no single provider. */
export function providerGraph(graph: KnowledgeGraph, chats: ReadonlyMap<string, { provider: Provider }>): KnowledgeGraph {
  const groups = new Map<Provider, KnowledgeGraph['nodes']>();
  for (const node of graph.nodes) {
    if (node.kind !== 'conversation') continue;
    const provider = chats.get(node.ref)?.provider;
    if (!provider) continue;
    const group = groups.get(provider) ?? [];
    group.push(node);
    groups.set(provider, group);
  }
  const nodes: KnowledgeGraph['nodes'] = [];
  const clusters: KnowledgeGraph['clusters'] = [];
  for (const provider of PROVIDERS) {
    const group = groups.get(provider);
    if (!group) continue;
    const index = clusters.length;
    clusters.push({ index, label: PROVIDER_LABELS[provider], conversations: group.length, size: group.length, terms: [] });
    for (const node of group) nodes.push({ ...node, cluster: index });
  }
  const ids = new Set(nodes.map(n => n.id));
  return { nodes, clusters, edges: graph.edges.filter(e => ids.has(e.a) && ids.has(e.b)) };
}
