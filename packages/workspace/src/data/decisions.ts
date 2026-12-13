/**
 * Decision history for views that hold a plain list of items. Thin wrappers over core's
 * knowledge/decisions, which owns the rules (loop guards, rejected and replaced items).
 */
import { currentDecisions as coreCurrent, decisionChain as coreChain, type DecisionEntry } from '@yapshelf/core/knowledge/decisions';
import type { KnowledgeItem } from '@yapshelf/core/model';
import { emptySnapshot, LibraryView } from '@yapshelf/core/snapshot';

export type { DecisionEntry };

function viewOf(items: Iterable<KnowledgeItem>): LibraryView {
  return new LibraryView({ ...emptySnapshot(), items: [...items] });
}

/** The whole history `item` belongs to, oldest first. */
export function decisionChain(byId: Map<string, KnowledgeItem>, item: KnowledgeItem): KnowledgeItem[] {
  return coreChain(viewOf(byId.values()), item.id);
}

/** Current (not replaced, not rejected) decisions with their history, newest first. */
export function currentDecisions(items: KnowledgeItem[]): DecisionEntry[] {
  return coreCurrent(viewOf(items));
}
