import { ConversationCache } from './memo';
import type { LibrarySnapshot } from './snapshot';
import { withoutMarkup } from './text';

/**
 * The knowledge graph: conversations, the projects they sit in and the tags they carry, joined
 * by those memberships and by how similar their text is. Everything is computed on the device
 * from saved text with plain word statistics (TF-IDF). No model, no network.
 *
 * Archived conversations are left out unless asked for.
 */

export type GraphNodeKind = 'conversation' | 'project' | 'tag';
/** `link` is a link someone made by hand. */
export type GraphEdgeKind = 'project' | 'tag' | 'similar' | 'link';

export interface GraphNode {
  /** `c:<conversation id>`, `p:<project id>` or `t:<lower-cased tag>`. */
  id: string;
  kind: GraphNodeKind;
  label: string;
  /** The conversation id, project id or tag, for opening it. */
  ref: string;
  /** How much it has to show: words for a conversation, members for a project or tag. */
  weight: number;
  /** Index into `clusters`, or -1 for a node that belongs to no group. */
  cluster: number;
  degree: number;
}

export interface GraphEdge {
  a: string;
  b: string;
  kind: GraphEdgeKind;
  /** 0 to 1. For `similar` this is the cosine similarity. */
  weight: number;
}

export interface GraphCluster {
  index: number;
  /** The most telling words, project or tag names first. */
  label: string;
  terms: string[];
  conversations: number;
  size: number;
  /** Set when someone made this group by hand. */
  own?: true;
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
}

/** A short name for a cluster: the one you gave it, or two words that tell what it is about. */
export function clusterTitle({ label, own }: Pick<GraphCluster, 'label' | 'own'>): string {
  if (own) return label;
  const name = label.replace(/^#/, '').split(', ').slice(0, 2).join(', ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export interface GraphOptions {
  /** Neighbours kept per conversation by similarity. Default 3. */
  neighbours?: number;
  /** Lowest cosine similarity that draws an edge. Default 0.18. */
  minSimilarity?: number;
  includeArchived?: boolean;
  includeProjects?: boolean;
  includeTags?: boolean;
  includeSimilar?: boolean;
  /** Links between chats made by hand. Default true. */
  includeLinks?: boolean;
  /** Only the first this many characters of a conversation are read. Default 30,000. */
  maxChars?: number;
}

const STOP = new Set(
  (
    'the a an and or of to in on for with is are was were be been being it its this that these those as at by from but not no yes ' +
    'can could would should will just have has had do does did done i you he she we they me my your our their them us what which who ' +
    'how why when where there here then than so if into about also more most some any all one two use used using like get got make ' +
    'made need want please thanks thank hello sure okay let lets very much many other such only each both over under again out up ' +
    'down off own same too still well way new now see look check yes code example following below above first second step'
  ).split(/\s+/),
);

/** Terms and word count per conversation, kept until that conversation changes. */
const termCaches = new Map<number, ConversationCache<{ terms: string[]; words: number }>>();

function termsFor(c: { id: string; title: string; savedAt?: number; updatedAt?: number; messages: readonly { id?: string; content: string }[] }, maxChars: number) {
  let cache = termCaches.get(maxChars);
  if (!cache) termCaches.set(maxChars, (cache = new ConversationCache()));
  return cache.get(c, () => {
    const text = `${c.title}\n${c.title}\n${c.messages.map((m) => m.content).join('\n')}`;
    return { terms: termsOf(text, maxChars), words: (text.match(/\S+/g) ?? []).length };
  });
}

const WORD = /[\p{L}][\p{L}\p{N}'’-]{2,}/gu;
const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})/;

/** Words of a text, lower-cased, without code blocks and common words. */
export function termsOf(text: string, maxChars = 30_000): string[] {
  const kept: string[] = [];
  let fenced = false;
  for (const line of text.slice(0, maxChars).split('\n')) {
    if (FENCE_LINE.test(line)) fenced = !fenced;
    else if (!fenced) kept.push(line);
  }
  const out: string[] = [];
  for (const w of withoutMarkup(kept.join('\n')).toLowerCase().match(WORD) ?? []) {
    const t = w.replace(/['’]s$/, '');
    if (t.length >= 4 && !STOP.has(t)) out.push(t);
  }
  return out;
}

interface Doc {
  id: string;
  tf: Map<string, number>;
  norm: number;
}

/** TF-IDF vectors for conversations, with words kept only when they can tell two chats apart. */
function vectorize(docs: { id: string; terms: string[] }[]): { vectors: Doc[]; df: Map<string, number> } {
  const df = new Map<string, number>();
  const counts = docs.map((d) => {
    const tf = new Map<string, number>();
    for (const t of d.terms) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return tf;
  });
  const n = docs.length;
  const maxDf = Math.max(3, Math.floor(n * 0.5));
  const vectors: Doc[] = docs.map((d, i) => {
    const tf = new Map<string, number>();
    let sum = 0;
    for (const [t, c] of counts[i]!) {
      const f = df.get(t)!;
      if (f < 2 || f > maxDf) continue; // a word only one chat uses links nothing; one in every chat says nothing
      const w = (1 + Math.log(c)) * Math.log(1 + n / f);
      tf.set(t, w);
      sum += w * w;
    }
    return { id: d.id, tf, norm: Math.sqrt(sum) };
  });
  return { vectors, df };
}

/** The strongest similarity edges, found through an inverted index so a large library stays fast. */
function similarityEdges(vectors: Doc[], neighbours: number, minSimilarity: number): { a: string; b: string; weight: number }[] {
  const postings = new Map<string, { doc: number; w: number }[]>();
  vectors.forEach((v, doc) => {
    for (const [t, w] of v.tf) {
      const list = postings.get(t);
      if (list) list.push({ doc, w });
      else postings.set(t, [{ doc, w }]);
    }
  });
  const best = new Map<string, { a: string; b: string; weight: number }>();
  vectors.forEach((v, i) => {
    if (v.norm === 0) return;
    const dots = new Map<number, number>();
    for (const [t, w] of v.tf) {
      for (const p of postings.get(t) ?? []) {
        if (p.doc !== i) dots.set(p.doc, (dots.get(p.doc) ?? 0) + w * p.w);
      }
    }
    const scored = [...dots.entries()]
      .map(([j, dot]) => ({ j, sim: dot / (v.norm * vectors[j]!.norm) }))
      .filter((x) => x.sim >= minSimilarity)
      .sort((x, y) => y.sim - x.sim || x.j - y.j)
      .slice(0, neighbours);
    for (const { j, sim } of scored) {
      const [a, b] = v.id < vectors[j]!.id ? [v.id, vectors[j]!.id] : [vectors[j]!.id, v.id];
      const key = `${a}\u0000${b}`;
      const prev = best.get(key);
      if (!prev || prev.weight < sim) best.set(key, { a, b, weight: Math.min(1, sim) });
    }
  });
  return [...best.values()];
}

/**
 * Groups nodes by label propagation: each node repeatedly takes the label most of its weighted
 * neighbours have. The order is fixed, so the same library always gives the same groups.
 */
function propagate(ids: string[], edges: GraphEdge[], rounds = 12): Map<string, number> {
  const index = new Map(ids.map((id, i) => [id, i]));
  const adj: { to: number; w: number }[][] = ids.map(() => []);
  for (const e of edges) {
    const a = index.get(e.a);
    const b = index.get(e.b);
    if (a === undefined || b === undefined) continue;
    adj[a]!.push({ to: b, w: e.weight });
    adj[b]!.push({ to: a, w: e.weight });
  }
  const label = ids.map((_, i) => i);
  for (let r = 0; r < rounds; r++) {
    let changed = false;
    for (let i = 0; i < ids.length; i++) {
      if (!adj[i]!.length) continue;
      const score = new Map<number, number>();
      for (const { to, w } of adj[i]!) score.set(label[to]!, (score.get(label[to]!) ?? 0) + w);
      let bestLabel = label[i]!;
      let bestScore = score.get(bestLabel) ?? 0;
      for (const [l, s] of score) {
        if (s > bestScore + 1e-9 || (Math.abs(s - bestScore) <= 1e-9 && l < bestLabel)) {
          bestLabel = l;
          bestScore = s;
        }
      }
      if (bestLabel !== label[i]) {
        label[i] = bestLabel;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return new Map(ids.map((id, i) => [id, label[i]!]));
}

/**
 * The conversations whose text is closest to one conversation, best first. Uses the same word
 * statistics as the graph, over the whole library, so a word everyone uses counts for little. Each comes
 * with the words that bring the two together.
 */
export function similarConversations(
  conversations: readonly { id: string; title: string; messages: readonly { content: string }[] }[],
  id: string,
  opts: { limit?: number; minSimilarity?: number; maxChars?: number } = {},
): { id: string; score: number; terms: string[] }[] {
  const { limit = 5, minSimilarity = 0.12, maxChars = 30_000 } = opts;
  const { vectors } = vectorize(conversations.map((c) => ({ id: c.id, terms: termsFor(c, maxChars).terms })));
  const mine = vectors.find((v) => v.id === id);
  if (!mine || mine.norm === 0) return [];
  const out: { id: string; score: number }[] = [];
  for (const v of vectors) {
    if (v.id === id || v.norm === 0) continue;
    let dot = 0;
    for (const [t, w] of mine.tf) dot += w * (v.tf.get(t) ?? 0);
    const score = dot / (mine.norm * v.norm);
    if (score >= minSimilarity) out.push({ id: v.id, score });
  }
  const weights = new Map(vectors.map((v) => [v.id, v.tf]));
  return out
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map((near) => ({ ...near, terms: heaviestShared(mine.tf, weights.get(near.id)!) }));
}

/** The words two chats have in common that say the most. */
function heaviestShared(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>, most = 3): string[] {
  return [...a]
    .flatMap(([term, w]) => (b.has(term) ? [{ term, w: w * b.get(term)! }] : []))
    .sort((x, y) => y.w - x.w || x.term.localeCompare(y.term))
    .slice(0, most)
    .map(({ term }) => term);
}

export function buildGraph(snapshot: LibrarySnapshot, opts: GraphOptions = {}): KnowledgeGraph {
  const { neighbours = 3, minSimilarity = 0.18, includeArchived = false, includeProjects = true, includeTags = true, includeSimilar = true, includeLinks = true, maxChars = 30_000 } = opts;
  const meta = new Map((snapshot.meta ?? []).map((m) => [m.conversationId, m]));
  const conversations = snapshot.conversations.filter((c) => includeArchived || meta.get(c.id)?.archivedAt === undefined);
  const inGraph = new Set(conversations.map((c) => c.id));
  termCaches.get(maxChars)?.retain(new Set(snapshot.conversations.map((c) => c.id)));

  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const termsByConversation = new Map<string, string[]>();

  for (const c of conversations) {
    const { terms, words } = termsFor(c, maxChars);
    termsByConversation.set(c.id, terms);
    nodes.set(`c:${c.id}`, { id: `c:${c.id}`, kind: 'conversation', label: c.title, ref: c.id, weight: words, cluster: -1, degree: 0 });
  }

  if (includeProjects) {
    const members = new Map<string, number>();
    for (const l of snapshot.projectConversations) {
      if (!inGraph.has(l.conversationId)) continue;
      members.set(l.projectId, (members.get(l.projectId) ?? 0) + 1);
    }
    for (const p of snapshot.projects) {
      if (p.archivedAt || !members.has(p.id)) continue;
      nodes.set(`p:${p.id}`, { id: `p:${p.id}`, kind: 'project', label: p.name, ref: p.id, weight: members.get(p.id)!, cluster: -1, degree: 0 });
    }
    for (const l of snapshot.projectConversations) {
      if (inGraph.has(l.conversationId) && nodes.has(`p:${l.projectId}`)) edges.push({ a: `c:${l.conversationId}`, b: `p:${l.projectId}`, kind: 'project', weight: 0.8 });
    }
    // A nested project hangs from its parent, so the folder structure shows in the graph.
    for (const p of snapshot.projects) {
      if (p.parentId && nodes.has(`p:${p.id}`) && nodes.has(`p:${p.parentId}`)) edges.push({ a: `p:${p.id}`, b: `p:${p.parentId}`, kind: 'project', weight: 0.8 });
    }
  }

  if (includeTags) {
    const labels = new Map<string, string>();
    const members = new Map<string, string[]>();
    for (const c of conversations) {
      for (const tag of meta.get(c.id)?.tags ?? []) {
        const key = tag.toLowerCase();
        if (!labels.has(key)) labels.set(key, tag);
        members.set(key, [...(members.get(key) ?? []), c.id]);
      }
    }
    for (const [key, ids] of members) {
      nodes.set(`t:${key}`, { id: `t:${key}`, kind: 'tag', label: `#${labels.get(key)}`, ref: labels.get(key)!, weight: ids.length, cluster: -1, degree: 0 });
      for (const id of ids) edges.push({ a: `c:${id}`, b: `t:${key}`, kind: 'tag', weight: 0.7 });
    }
  }

  const { vectors } = vectorize(conversations.map((c) => ({ id: c.id, terms: termsByConversation.get(c.id)! })));
  const linked = new Set<string>();
  if (includeLinks) {
    for (const c of conversations) {
      for (const other of meta.get(c.id)?.links ?? []) {
        const pair = [c.id, other].sort().join('\n');
        if (!inGraph.has(other) || linked.has(pair)) continue;
        linked.add(pair);
        edges.push({ a: `c:${c.id}`, b: `c:${other}`, kind: 'link', weight: 1 });
      }
    }
  }
  if (includeSimilar) {
    for (const e of similarityEdges(vectors, neighbours, minSimilarity)) {
      if (!linked.has([e.a, e.b].sort().join('\n'))) edges.push({ a: `c:${e.a}`, b: `c:${e.b}`, kind: 'similar', weight: e.weight });
    }
  }

  for (const e of edges) {
    nodes.get(e.a)!.degree++;
    nodes.get(e.b)!.degree++;
  }

  // Groups made by hand come first, and their chats are in no other.
  const own = new Map<string, { name: string; members: string[] }>();
  const taken = new Set<string>();
  for (const c of conversations) {
    const name = meta.get(c.id)?.group;
    if (!name) continue;
    const group = own.get(name.toLowerCase()) ?? { name, members: [] };
    group.members.push(`c:${c.id}`);
    own.set(name.toLowerCase(), group);
    taken.add(`c:${c.id}`);
  }
  const ownGroups = [...own.values()].sort((a, b) => a.name.localeCompare(b.name));

  const ids = [...nodes.keys()].filter((id) => !taken.has(id)).sort();
  const labelOf = propagate(ids, edges);
  const bySize = new Map<number, string[]>();
  for (const id of ids) bySize.set(labelOf.get(id)!, [...(bySize.get(labelOf.get(id)!) ?? []), id]);
  const groups = [...bySize.values()].filter((g) => g.length >= 2).sort((a, b) => b.length - a.length || a[0]!.localeCompare(b[0]!));

  const weightOf = new Map(vectors.map((v) => [`c:${v.id}`, v.tf]));
  const clusters: GraphCluster[] = [...ownGroups.map((g) => g.members), ...groups].map((members, index) => {
    const score = new Map<string, number>();
    for (const m of members) {
      nodes.get(m)!.cluster = index;
      for (const [t, w] of weightOf.get(m) ?? []) score.set(t, (score.get(t) ?? 0) + w);
    }
    const terms = [...score.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([t]) => t);
    const named = members
      .map((m) => nodes.get(m)!)
      .filter((n) => n.kind !== 'conversation')
      .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label))
      .map((n) => n.label);
    // A project, a tag and a word are often the same word. Said once is enough.
    const conversationsIn = members.filter((m) => m.startsWith('c:')).length;
    const mine = ownGroups[index];
    if (mine) return { index, label: mine.name, terms, conversations: conversationsIn, size: members.length, own: true };
    // A project already has the name someone chose for it.
    const projects = members.map((m) => nodes.get(m)!).filter((n) => n.kind === 'project').sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label));
    if (projects.length) return { index, label: projects.slice(0, 2).map((p) => p.label).join(', '), terms, conversations: conversationsIn, size: members.length };
    const said = new Set<string>();
    const names = [...named.slice(0, 2), ...terms].filter((name) => {
      const words = name.replace(/^#/, '').toLowerCase().split(/\s+/);
      const isNew = words.some((word) => !said.has(word));
      for (const word of words) said.add(word);
      return isNew;
    });
    const label = names.slice(0, 3).join(', ') || 'Group';
    return { index, label, terms, conversations: conversationsIn, size: members.length };
  });

  return { nodes: [...nodes.values()], edges, clusters };
}

/** Words present in both chats. Prioritize the topic's terms and then the titles. */
export function sharedTerms(
  left: LibrarySnapshot['conversations'][number],
  right: LibrarySnapshot['conversations'][number],
  topic: readonly string[] = [],
): string[] {
  const a = new Set(termsFor(left, 30_000).terms);
  const b = new Set(termsFor(right, 30_000).terms);
  const matches: string[] = [];
  for (const word of new Set([...topic, ...a])) {
    if (a.has(word) && b.has(word)) matches.push(word);
    if (matches.length === 3) break;
  }
  return matches;
}
