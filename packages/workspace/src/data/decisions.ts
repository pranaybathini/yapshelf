import type { KnowledgeItem } from '@yapshelf/core/model';

/**
 * Decision history from the supersede links in the items table. Mirrors the
 * `currentDecisions` contract in core/knowledge/decisions, which is not in this branch yet;
 * switch to it when it lands.
 */
export interface DecisionEntry {
  item: KnowledgeItem;
  /** Oldest first, ending with `item`. */
  history: KnowledgeItem[];
}

export function decisionChain(byId: Map<string, KnowledgeItem>, item: KnowledgeItem): KnowledgeItem[] {
  const chain = [item];
  const seen = new Set([item.id]);
  let cursor = item;
  while (cursor.supersedes && !seen.has(cursor.supersedes)) {
    const prev = byId.get(cursor.supersedes);
    if (!prev) break;
    chain.unshift(prev);
    seen.add(prev.id);
    cursor = prev;
  }
  cursor = item;
  while (cursor.supersededBy && !seen.has(cursor.supersededBy)) {
    const next = byId.get(cursor.supersededBy);
    if (!next) break;
    chain.push(next);
    seen.add(next.id);
    cursor = next;
  }
  return chain;
}

/** Current (not superseded, not rejected) decisions with their history, newest first. */
export function currentDecisions(items: KnowledgeItem[]): DecisionEntry[] {
  const decisions = items.filter((i) => i.type === 'decision');
  const byId = new Map(decisions.map((d) => [d.id, d]));
  return decisions
    .filter((d) => !d.supersededBy && d.review !== 'rejected')
    .map((item) => ({ item, history: decisionChain(byId, item) }))
    .sort((a, b) => b.item.updatedAt - a.item.updatedAt);
}
