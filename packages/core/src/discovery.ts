import type { LibraryHit } from './search';
import type { LibrarySnapshot } from './snapshot';
import type { Prompt } from './model';
import type { Conversation } from './schema';

// Seed related vocabulary for small English libraries. Other languages still learn from context.
const groups = [
  'trip trips travel vacation holiday itinerary journey tourism',
  'cost costs budget price prices pricing expense expenses spending finances money',
  'buy purchase shopping order',
  'vehicle car cars automobile auto',
  'home house housing apartment',
  'job jobs career hiring employment resume interview',
  'bug bugs issue error errors failure exception crash debugging fix',
  'performance latency speed slow optimize optimization faster',
  'database sql storage persistence sqlite postgres',
  'ui ux design layout interface typography',
  'deadline schedule date calendar timeline planning',
  'launch release ship deployment deploy',
  'exercise fitness workout training gym running run',
  'food recipe cooking meal meals dinner',
  'health medical wellness healthcare',
  'study studying learn learning education school',
  'summary summarize summarise overview recap brief',
  'meeting notes minutes agenda',
  'password login authentication signin credentials',
  'privacy private confidential confidentiality',
  'security safe safety secure protection',
  'test tests testing qa regression',
  'decision decisions choice choices choose compare alternatives options tradeoffs',
  'image images pictures photo photos picture',
  'write writing rewrite edit draft polish',
  'email mail letter correspondence',
  'team colleagues coworkers staff',
];
const concepts = new Map(groups.flatMap((g) => g.split(' ').map((word) => [word, g.split(' ')[0]!] as const)));
const ignored = new Set(
  'the a an of to in is for that on or it and from about what when why was you how this my i with as are by more can could would should please have has do does your our we me be not will at all'.split(
    ' ',
  ),
);
function tokens(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => !ignored.has(t)).map((t) => concepts.get(t) ?? t);
}
type Vector = Map<string, number>;
function add(v: Vector, key: string, weight: number) {
  v.set(key, (v.get(key) ?? 0) + weight);
}
function norm(v: Vector) {
  let n = 0;
  for (const x of v.values()) n += x * x;
  return Math.sqrt(n) || 1;
}
function cosine(a: Vector, b: Vector) {
  let sum = 0;
  for (const [t, w] of a) sum += w * (b.get(t) ?? 0);
  return sum / (norm(a) * norm(b));
}
/** Sparse distributional embeddings. Learn term contexts locally, then project queries into the same space. */
export function meaningIndex(snapshot: LibrarySnapshot) {
  const docs: { hit: LibraryHit; words: string[]; projects: string[] }[] = [];
  const projects = new Map<string, string[]>();
  for (const link of snapshot.projectConversations) {
    const ids = projects.get(link.conversationId) ?? [];
    ids.push(link.projectId);
    projects.set(link.conversationId, ids);
  }
  for (const c of snapshot.conversations) {
    for (const m of c.messages) {
      docs.push({
        hit: {
          kind: 'message',
          id: c.id + '#' + m.id,
          conversationId: c.id,
          messageId: m.id,
          title: c.title,
          provider: c.provider,
          terms: [],
          score: 0,
          snippet: m.content.slice(0, 220),
        },
        words: tokens(c.title + ' ' + m.content),
        projects: projects.get(c.id) ?? [],
      });
    }
  }
  const providers = new Map(snapshot.conversations.map((c) => [c.id, c.provider]));
  for (const k of snapshot.items) {
    if (k.review === 'rejected') continue;
    docs.push({
      hit: {
        kind: 'item',
        id: k.id,
        itemId: k.id,
        itemType: k.type,
        title: k.title,
        terms: [],
        score: 0,
        snippet: k.content.slice(0, 220),
        provider: providers.get(k.conversationId ?? ''),
      },
      words: tokens(k.title + ' ' + k.content),
      projects: [k.projectId ?? '', ...(projects.get(k.conversationId ?? '') ?? [])],
    });
  }
  const freq: Vector = new Map();
  const contexts = new Map<string, Vector>();
  for (const { words } of docs) {
    for (const w of new Set(words)) add(freq, w, 1);
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!;
      const v = contexts.get(word) ?? new Map<string, number>();
      for (let j = Math.max(0, i - 3); j <= Math.min(i + 3, words.length - 1); j++) {
        const t = words[j]!;
        if (word !== t && (v.size < 48 || v.has(t))) add(v, t, 1 / Math.abs(j - i));
      }
      contexts.set(word, v);
    }
  }
  function vector(words: string[]) {
    const v: Vector = new Map();
    for (const word of new Set(words)) {
      const idf = Math.log(1 + docs.length / (freq.get(word) ?? 1));
      add(v, word, idf);
      const neighbors = contexts.get(word);
      if (neighbors) {
        const length = norm(neighbors);
        for (const [t, w] of neighbors) add(v, t, (0.42 * idf * w) / length);
      }
    }
    return v;
  }
  const vectors = docs.map((d) => vector(d.words));
  return (q: string, provider = '', project = '', limit = 60) => {
    const query = vector(tokens(q));
    const hits: LibraryHit[] = [];
    docs.forEach(({ hit, projects }, i) => {
      if ((provider && provider !== hit.provider) || (project && !projects.includes(project))) return;
      const score = cosine(query, vectors[i]!);
      if (score >= 0.075) hits.push({ ...hit, score });
    });
    return { total: hits.length, hits: hits.sort((a, b) => b.score - a.score).slice(0, limit) };
  };
}

function shingles(text: string) {
  const words = text.toLowerCase().trim().split(/\s+/);
  return new Set(words.length < 6 ? [words.join(' ')] : words.slice(2).map((_, i) => words.slice(i, i + 3).join(' ')));
}
/** Inverted index over word triples, scoring only candidates that share text. */
export function overlaps(rows: readonly (Conversation | Prompt)[]) {
  const index = new Map<string, number[]>();
  const sizes: number[] = [];
  const pairs: { a: number; b: number; score: number }[] = [];
  rows.forEach((row, b) => {
    const terms = shingles('body' in row ? row.body : row.messages.map((m) => m.content).join(' '));
    sizes.push(terms.size);
    const counts = new Map<number, number>();
    for (const term of terms) {
      const seen = index.get(term) ?? [];
      for (const a of seen) counts.set(a, (counts.get(a) ?? 0) + 1);
      seen.push(b);
      index.set(term, seen);
    }
    for (const [a, count] of counts) {
      const score = count / (terms.size + sizes[a]! - count);
      if (score >= 0.55) pairs.push({ a, b, score });
    }
  });
  return pairs.sort((a, b) => b.score - a.score);
}
export function relevantDecisions(snapshot: LibrarySnapshot, projectId: string) {
  const ids = new Set(snapshot.projectConversations.filter((l) => l.projectId === projectId).map((l) => l.conversationId));
  const project = snapshot.projects.find((p) => p.id === projectId);
  const words = new Set(
    tokens(
      [
        project?.name,
        project?.description,
        project?.memory,
        ...snapshot.conversations.filter((c) => ids.has(c.id)).map((c) => c.title),
      ].join(' '),
    ),
  );
  return snapshot.items
    .filter(
      (k) =>
        k.type === 'decision' &&
        k.review === 'approved' &&
        !k.supersededBy &&
        k.projectId !== projectId &&
        !ids.has(k.conversationId ?? ''),
    )
    .map((item) => ({
      item,
      shared: [...new Set(tokens(item.title + ' ' + item.content))].filter((t) => t.length > 2 && words.has(t)),
    }))
    .filter((r) => r.shared.length)
    .sort((a, b) => b.shared.length - a.shared.length || b.item.updatedAt - a.item.updatedAt)
    .slice(0, 4);
}
