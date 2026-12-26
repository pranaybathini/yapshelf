import type { GraphNode } from '@yapshelf/core/graph';

/** The page a dot opens. */
export function routeOf(n: GraphNode) {
  if (n.kind === 'conversation') return { name: 'conversations', id: n.ref } as const;
  if (n.kind === 'project') return { name: 'project', id: n.ref, tab: 'overview' } as const;
  return { name: 'conversations', tag: n.ref } as const;
}
