import type { KnowledgeItem } from '../model';
import type { LibraryView } from '../snapshot';

/** A decision that is in force now, with the decisions it replaced. */
export interface DecisionEntry {
  item: KnowledgeItem;
  /** Oldest → newest; the last entry is `item`. */
  history: KnowledgeItem[];
}

export interface PossibleConflict {
  a: KnowledgeItem;
  b: KnowledgeItem;
  reason: string;
}

const isDecision = (i: KnowledgeItem): boolean => i.type === 'decision';

/**
 * The whole history an item belongs to, oldest → newest, following `supersedes` back to the
 * first decision and `supersededBy` forward to the latest. Links to missing items end the
 * walk, and a loop (which the repository refuses, but a hand-edited backup could contain)
 * is cut at the first repeat. Unknown ids give an empty array.
 */
export function decisionChain(view: LibraryView, itemId: string): KnowledgeItem[] {
  const start = view.itemsById.get(itemId);
  if (!start) return [];
  const seen = new Set<string>([start.id]);
  let first = start;
  while (first.supersedes) {
    const prev = view.itemsById.get(first.supersedes);
    if (!prev || seen.has(prev.id) || prev.supersededBy !== first.id) break;
    seen.add(prev.id);
    first = prev;
  }
  const chain: KnowledgeItem[] = [first];
  const inChain = new Set<string>([first.id]);
  let cursor = first;
  while (cursor.supersededBy) {
    const next = view.itemsById.get(cursor.supersededBy);
    if (!next || inChain.has(next.id) || next.supersedes !== cursor.id) break;
    inChain.add(next.id);
    chain.push(next);
    cursor = next;
  }
  return chain;
}

/** True when the item has been replaced by a decision that still exists. */
function isReplaced(view: LibraryView, item: KnowledgeItem): boolean {
  if (!item.supersededBy) return false;
  const next = view.itemsById.get(item.supersededBy);
  return next !== undefined && next.id !== item.id;
}

/**
 * Decisions in force: not replaced, not rejected (suggested ones are included; callers
 * filter by `review` when they need only approved). Scoped to a project when given, with
 * the same rule as `LibraryView.itemsFor`. Newest first, ties broken by id.
 */
export function currentDecisions(view: LibraryView, projectId?: string): DecisionEntry[] {
  const pool = projectId === undefined ? view.snapshot.items : view.itemsFor(projectId);
  return pool
    .filter((i) => isDecision(i) && i.review !== 'rejected' && !isReplaced(view, i))
    .sort(byNewest)
    .map((item) => {
      const chain = decisionChain(view, item.id);
      const at = chain.findIndex((c) => c.id === item.id);
      return { item, history: chain.slice(0, at + 1) };
    });
}

export function byNewest(a: KnowledgeItem, b: KnowledgeItem): number {
  return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// ---------------------------------------------------------------------------- conflicts

/**
 * Words that flip a statement. "Use Redis" vs "Do not use Redis".
 * Contractions are normalised before matching (don't → dont).
 */
const NEGATIONS = new Set(['not', 'no', 'never', 'dont', 'doesnt', 'wont', 'shouldnt', 'cannot', 'cant', 'avoid', 'without', 'stop', 'drop', 'against']);

/** Pairs of words that point in opposite directions. */
const OPPOSITES: [string, string][] = [
  ['enable', 'disable'],
  ['enabled', 'disabled'],
  ['allow', 'deny'],
  ['allow', 'block'],
  ['include', 'exclude'],
  ['add', 'remove'],
  ['keep', 'remove'],
  ['keep', 'drop'],
  ['sync', 'async'],
  ['synchronous', 'asynchronous'],
  ['public', 'private'],
  ['before', 'after'],
  ['increase', 'decrease'],
  ['monthly', 'yearly'],
  ['monthly', 'annual'],
  ['client', 'server'],
  ['manual', 'automatic'],
  ['opt-in', 'opt-out'],
  ['accept', 'reject'],
  ['always', 'never'],
  ['more', 'less'],
];

/** Verbs that introduce a choice between options. */
const CHOICE_WORDS = new Set(['use', 'using', 'choose', 'chose', 'pick', 'picked', 'adopt', 'switch', 'go', 'prefer', 'store', 'host', 'deploy', 'build', 'run', 'migrate', 'move', 'keep', 'stay', 'book']);

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'we', 'will', 'should', 'is', 'are', 'be', 'it',
  'this', 'that', 'our', 'as', 'at', 'by', 'from', 'instead', 'decided', 'decision', 'lets', 'let', 'us', 'i', 'all',
]);

function tokens(item: KnowledgeItem): string[] {
  return `${item.title} ${item.content}`
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9+#.-]+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length > 0);
}

/** Numbers, versions-less hashes and ids ("2026", "8bc9", "e704") say nothing about the choice. */
function isIdLike(t: string): boolean {
  return /^[0-9][0-9a-z.-]*$/.test(t) || /^(?=[0-9a-f]*\d)[0-9a-f]{4,}$/.test(t);
}

interface Profile {
  all: Set<string>;
  content: Set<string>;
  negated: boolean;
  /** For each choice verb: the words of what is chosen ("use React Query for…" → react, query). */
  objects: Map<string, Set<string>>;
}

/** Words that end the chosen object: "use X | for the Y". */
const BOUNDARY = new Set(['for', 'in', 'on', 'with', 'to', 'as', 'at', 'by', 'from', 'instead', 'over', 'under', 'via', 'because', 'since', 'so', 'and', 'but', 'when', 'if', 'until', 'than']);
/** Words skipped right after the verb: "switch to X", "go with X", "use the X". */
const LEAD_IN = new Set(['to', 'with', 'the', 'a', 'an', 'for']);

function profile(item: KnowledgeItem): Profile {
  const all = tokens(item);
  const content = new Set(all.filter((t) => !STOP.has(t) && !NEGATIONS.has(t) && t.length > 1 && !isIdLike(t)));
  const objects = new Map<string, Set<string>>();
  all.forEach((t, i) => {
    if (!CHOICE_WORDS.has(t) || objects.has(t)) return;
    let j = i + 1;
    while (j < all.length && LEAD_IN.has(all[j]!)) j++;
    const object = new Set<string>();
    for (; j < all.length && object.size < 4 && !BOUNDARY.has(all[j]!); j++) object.add(all[j]!);
    objects.set(t, object);
  });
  return { all: new Set(all), content, negated: all.some((t) => NEGATIONS.has(t)), objects };
}

/** Minimum shared meaningful words before two decisions are compared at all. */
const MIN_SHARED = 3;
/** Shared words / words of the smaller decision. */
const MIN_OVERLAP = 0.6;

/**
 * Suggests pairs of current decisions that may contradict each other. It is a hint for the
 * user, never an automatic change. To keep false alarms rare, two decisions are only
 * compared when they are both current (not replaced, not rejected), are in the same
 * project (or, with no project, the same conversation), share at least three meaningful
 * words (numbers and id-like tokens do not count) and at least 60% of the smaller one's words. Then a pair is reported when:
 *
 * 1. exactly one of them is negated ("use Redis for sessions" / "don't use Redis for sessions"), or
 * 2. they contain opposite words (enable/disable, sync/async, monthly/yearly…) that the other lacks, or
 * 3. both make the same choice (use, pick, switch, host…) and the only word that differs
 *    is the chosen thing itself, right after the verb ("use Postgres for the event store" /
 *    "use SQLite for the event store"), not what it is for ("use raised beds for tomatoes" /
 *    "use raised beds for herbs" is not reported).
 *
 * Results are deterministic: pairs are ordered by the ids of `a` then `b`, and `a` is the
 * older decision.
 */
export function findPossibleConflicts(items: KnowledgeItem[]): PossibleConflict[] {
  const groups = new Map<string, KnowledgeItem[]>();
  for (const i of items) {
    if (!isDecision(i) || i.supersededBy || i.review === 'rejected') continue;
    const key = i.projectId ? `p:${i.projectId}` : i.conversationId ? `c:${i.conversationId}` : undefined;
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  const out: PossibleConflict[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((x, y) => x.createdAt - y.createdAt || (x.id < y.id ? -1 : 1));
    const profiles = sorted.map(profile);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const reason = conflictReason(profiles[i]!, profiles[j]!);
        if (reason) out.push({ a: sorted[i]!, b: sorted[j]!, reason });
      }
    }
  }
  return out.sort((x, y) => (x.a.id === y.a.id ? (x.b.id < y.b.id ? -1 : 1) : x.a.id < y.a.id ? -1 : 1));
}

function conflictReason(a: Profile, b: Profile): string | undefined {
  let shared = 0;
  for (const t of a.content) if (b.content.has(t)) shared++;
  const smaller = Math.min(a.content.size, b.content.size);
  if (shared < MIN_SHARED || smaller === 0 || shared / smaller < MIN_OVERLAP) return undefined;

  if (a.negated !== b.negated) return 'They say nearly the same thing, but one of them is negated.';

  for (const [x, y] of OPPOSITES) {
    if ((a.all.has(x) && b.all.has(y) && !a.all.has(y) && !b.all.has(x)) || (a.all.has(y) && b.all.has(x) && !a.all.has(x) && !b.all.has(y))) {
      return `They point in opposite directions (“${x}” vs “${y}”).`;
    }
  }

  const onlyA = [...a.content].filter((t) => !b.content.has(t));
  const onlyB = [...b.content].filter((t) => !a.content.has(t));
  if (onlyA.length !== 1 || onlyB.length !== 1) return undefined;
  const [x, y] = [onlyA[0]!, onlyB[0]!];
  // The one differing word must be what is chosen, not what it is for:
  // "use Postgres for the store" vs "use SQLite for the store" conflict,
  // "use raised beds for tomatoes" vs "use raised beds for herbs" do not.
  for (const [verb, objectA] of a.objects) {
    if (objectA.has(x) && b.objects.get(verb)?.has(y)) return `They choose different options for the same thing (“${x}” vs “${y}”).`;
  }
  return undefined;
}
