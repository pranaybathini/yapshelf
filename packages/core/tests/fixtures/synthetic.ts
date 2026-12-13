/**
 * A seeded, deterministic synthetic library for tests and benchmarks. Same options and seed,
 * same snapshot, byte for byte. The text is made up but varied: prose, questions, decisions,
 * fenced code, links, several providers, projects with links, highlights with anchors and
 * decision chains (supersedes / supersededBy).
 */
import { makeAnchor } from '../../src/anchors';
import {
  KNOWLEDGE_TYPES,
  deriveTitle,
  itemContentHash,
  type KnowledgeItem,
  type KnowledgeType,
  type Project,
  type ProjectConversation,
} from '../../src/model';
import { PROVIDERS, conversationId, type Conversation, type Message, type Provider } from '../../src/schema';
import type { LibrarySnapshot } from '../../src/snapshot';

export interface SyntheticOptions {
  conversations: number;
  messagesPerConversation: number;
  items: number;
  projects: number;
  seed?: number;
}

/** mulberry32: a tiny, fast, well-distributed 32-bit PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_TIME = Date.UTC(2026, 0, 5, 9, 0, 0);
const HOUR = 3_600_000;

const TOPICS = [
  { name: 'Postgres migration', nouns: ['index', 'vacuum', 'replica', 'schema', 'query planner', 'connection pool'], options: ['Postgres', 'SQLite', 'MySQL'] },
  { name: 'React performance', nouns: ['memo', 'render', 'suspense', 'hydration', 'bundle', 'virtual list'], options: ['React Query', 'Redux', 'Zustand'] },
  { name: 'Rust borrow checker', nouns: ['lifetime', 'ownership', 'borrow', 'trait', 'iterator', 'Arc'], options: ['Rc', 'Arc', 'Box'] },
  { name: 'Trip to Lisbon', nouns: ['tram', 'Alfama', 'pastel de nata', 'Belém', 'ferry', 'miradouro'], options: ['Airbnb', 'hotel', 'hostel'] },
  { name: 'Kubernetes rollout', nouns: ['deployment', 'readiness probe', 'helm chart', 'ingress', 'autoscaler', 'secret'], options: ['Helm', 'Kustomize', 'Argo CD'] },
  { name: 'Marathon training', nouns: ['tempo run', 'long run', 'cadence', 'taper', 'zone two', 'recovery'], options: ['Hansons', 'Pfitzinger', 'Higdon'] },
  { name: 'Pricing page', nouns: ['annual plan', 'trial', 'checkout', 'coupon', 'tier', 'churn'], options: ['Stripe', 'Paddle', 'Lemon Squeezy'] },
  { name: 'Garden planning', nouns: ['monstera', 'compost', 'tomato', 'mulch', 'drip line', 'seedling'], options: ['raised beds', 'containers', 'in-ground rows'] },
  { name: 'Search ranking', nouns: ['BM25', 'tokenizer', 'stemming', 'boost', 'fuzzy match', 'posting list'], options: ['MiniSearch', 'Lunr', 'FlexSearch'] },
  { name: 'Mobile release', nouns: ['TestFlight', 'crash report', 'feature flag', 'App Review', 'deep link', 'push token'], options: ['Expo', 'Fastlane', 'Bitrise'] },
] as const;

const VERBS = ['tune', 'measure', 'refactor', 'cache', 'split', 'document', 'test', 'monitor', 'simplify', 'replace'];
const ADJ = ['slow', 'flaky', 'surprising', 'expensive', 'fragile', 'noisy', 'stale', 'large', 'subtle', 'confusing'];
const LANGS = ['ts', 'python', 'rust', 'sql', 'bash'];
const HOSTS = ['developer.mozilla.org', 'docs.rs', 'www.postgresql.org', 'react.dev', 'kubernetes.io', 'en.wikipedia.org'];

type Rng = () => number;
const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;
const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
const hex = (rng: Rng, n: number): string => Array.from({ length: n }, () => Math.floor(rng() * 16).toString(16)).join('');
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

type Topic = (typeof TOPICS)[number];

function sentence(rng: Rng, topic: Topic): string {
  const n = pick(rng, topic.nouns);
  const m = pick(rng, topic.nouns);
  const forms = [
    `The ${n} looks ${pick(rng, ADJ)} when we ${pick(rng, VERBS)} the ${m}.`,
    `We should ${pick(rng, VERBS)} the ${n} before touching the ${m}.`,
    `In my experience the ${n} matters more than the ${m} here.`,
    `A ${pick(rng, ADJ)} ${n} usually means the ${m} needs attention.`,
    `Try to ${pick(rng, VERBS)} the ${n} first, then check the ${m} again.`,
    `It is worth noting that ${pick(rng, topic.options)} handles the ${n} differently.`,
  ];
  return pick(rng, forms);
}

function codeBlock(rng: Rng, topic: Topic): string {
  const lang = pick(rng, LANGS);
  const name = `${pick(rng, VERBS)}${cap(pick(rng, topic.nouns).replace(/[^a-z]/gi, ''))}`;
  const bodies: Record<string, string> = {
    ts: `export function ${name}(input: string[]): number {\n  return input.filter((s) => s.length > ${int(rng, 1, 9)}).length;\n}`,
    python: `def ${name}(rows):\n    return [r for r in rows if r.get("score", 0) > ${int(rng, 1, 99)}]`,
    rust: `fn ${name}(v: &[u32]) -> u32 {\n    v.iter().copied().filter(|x| *x > ${int(rng, 1, 50)}).sum()\n}`,
    sql: `SELECT id, created_at FROM events\nWHERE kind = '${name}'\nORDER BY created_at DESC\nLIMIT ${int(rng, 10, 500)};`,
    bash: `set -euo pipefail\nfor f in ./logs/*.log; do grep -c "${name}" "$f"; done`,
  };
  return `\`\`\`${lang}\n${bodies[lang]}\n\`\`\``;
}

function userMessage(rng: Rng, topic: Topic): string {
  const n = pick(rng, topic.nouns);
  const forms = [
    `How should we handle the ${n} for ${topic.name.toLowerCase()}?`,
    `${sentence(rng, topic)} What would you change about the ${n}?`,
    `Can you compare ${topic.options[0]} and ${topic.options[1]} for the ${n}?`,
    `I tried to ${pick(rng, VERBS)} the ${n} but it is still ${pick(rng, ADJ)}. Why does that happen?`,
    `${sentence(rng, topic)} ${sentence(rng, topic)}`,
    `Here is what I have so far:\n\n${codeBlock(rng, topic)}\n\nIs the ${n} handled correctly?`,
  ];
  return pick(rng, forms);
}

function assistantMessage(rng: Rng, topic: Topic): string {
  const parts: string[] = [];
  for (let i = int(rng, 1, 3); i > 0; i--) parts.push(Array.from({ length: int(rng, 2, 4) }, () => sentence(rng, topic)).join(' '));
  const roll = rng();
  if (roll < 0.25) parts.push(`Here is the fix:\n\n${codeBlock(rng, topic)}`);
  else if (roll < 0.35) parts.push(`Decision: use ${pick(rng, topic.options)} for the ${pick(rng, topic.nouns)}.`);
  else if (roll < 0.45) parts.push(`Next steps:\n- ${cap(pick(rng, VERBS))} the ${pick(rng, topic.nouns)}\n- ${cap(pick(rng, VERBS))} the ${pick(rng, topic.nouns)}`);
  else if (roll < 0.55) parts.push(`See [the reference](https://${pick(rng, HOSTS)}/docs/${hex(rng, 6)}) for details.`);
  return parts.join('\n\n');
}

function makeConversation(rng: Rng, index: number, messages: number): Conversation {
  const topic = TOPICS[index % TOPICS.length]!;
  const provider: Provider = PROVIDERS[index % PROVIDERS.length]!;
  const sourceId = `syn-${String(index).padStart(5, '0')}-${hex(rng, 8)}`;
  const created = BASE_TIME + index * 7 * HOUR;
  const msgs: Message[] = [];
  for (let m = 0; m < messages; m++) {
    const role = m % 2 === 0 ? 'user' : 'assistant';
    msgs.push({
      id: `msg-${index}-${m}`,
      role,
      content: role === 'user' ? userMessage(rng, topic) : assistantMessage(rng, topic),
      createdAt: created + m * 60_000,
      ...(role === 'assistant' ? { model: provider === 'chatgpt' ? 'gpt-4o' : 'claude-sonnet' } : {}),
    });
  }
  return {
    id: conversationId(provider, sourceId),
    provider,
    sourceId,
    kind: 'conversation',
    title: `${topic.name}: ${pick(rng, topic.nouns)} ${pick(rng, ['notes', 'questions', 'deep dive', 'follow-up', 'plan', 'debugging'])} #${index}`,
    url: provider === 'chatgpt' ? `https://chatgpt.com/c/${sourceId}` : `https://claude.ai/chat/${sourceId}`,
    createdAt: created,
    updatedAt: created + messages * 60_000,
    savedAt: created + messages * 60_000 + 1000,
    capturedVia: 'export',
    messages: msgs,
    schemaVersion: 1,
  };
}

/** Builds a deterministic library. Ids are stable for a given seed. */
export function syntheticLibrary(opts: SyntheticOptions): LibrarySnapshot {
  const rng = mulberry32(opts.seed ?? 42);
  const conversations = Array.from({ length: opts.conversations }, (_, i) => makeConversation(rng, i, Math.max(1, opts.messagesPerConversation)));

  const projects: Project[] = Array.from({ length: opts.projects }, (_, p) => {
    const topic = TOPICS[p % TOPICS.length]!;
    const at = BASE_TIME + p * HOUR;
    return {
      id: `proj-${String(p).padStart(4, '0')}-${hex(rng, 8)}`,
      name: `${topic.name}${p >= TOPICS.length ? ` ${Math.floor(p / TOPICS.length) + 1}` : ''}`,
      description: `Everything about ${topic.name.toLowerCase()}.`,
      ...(rng() < 0.5 ? { memory: `## Goal\n\n${sentence(rng, topic)}\n\n## Constraints\n\n- ${sentence(rng, topic)}` } : {}),
      color: pick(rng, ['ink', 'moss', 'clay', 'sky', 'plum', 'sand'] as const),
      createdAt: at,
      updatedAt: at,
    };
  });

  // Conversation c goes to the project of its topic (when there is one), and sometimes a second.
  const projectConversations: ProjectConversation[] = [];
  const projectsOf = new Map<string, string[]>();
  if (projects.length > 0) {
    conversations.forEach((c, i) => {
      if (rng() < 0.15) return; // some conversations stay unfiled
      const ids = new Set<string>([projects[(i % TOPICS.length) % projects.length]!.id]);
      if (rng() < 0.1) ids.add(pick(rng, projects).id);
      for (const projectId of ids) projectConversations.push({ projectId, conversationId: c.id, addedAt: c.savedAt });
      projectsOf.set(c.id, [...ids]);
    });
  }

  const items: KnowledgeItem[] = [];
  const seenHashes = new Set<string>();
  const lastDecisionByProject = new Map<string, KnowledgeItem>();
  for (let n = 0, guard = 0; n < opts.items && conversations.length > 0 && guard < opts.items * 4; guard++) {
    const conv = pick(rng, conversations);
    const message = pick(rng, conv.messages);
    const type: KnowledgeType = rng() < 0.3 ? 'decision' : pick(rng, KNOWLEDGE_TYPES);
    const topicIndex = conversations.indexOf(conv) % TOPICS.length;
    const topic = TOPICS[topicIndex]!;
    const highlight = rng() < 0.4;
    const passage = highlight ? (message.content.split(/(?<=[.!?])\s+/).find((s) => s.length > 20) ?? message.content) : undefined;
    const content = passage
      ? passage
      : type === 'decision'
        ? `Use ${pick(rng, topic.options)} for the ${pick(rng, topic.nouns)} (${hex(rng, 4)}).`
        : type === 'reference'
          ? `https://${pick(rng, HOSTS)}/${hex(rng, 8)}`
          : `${sentence(rng, topic)} ${sentence(rng, topic)}`;
    const contentHash = itemContentHash(type, content, conv.id);
    if (seenHashes.has(contentHash)) continue;
    seenHashes.add(contentHash);
    const at = (conv.savedAt ?? BASE_TIME) + int(rng, 1, 48) * HOUR;
    const projectId = projectsOf.get(conv.id)?.[0];
    const roll = rng();
    const item: KnowledgeItem = {
      id: `item-${String(n).padStart(6, '0')}-${hex(rng, 6)}`,
      type,
      title: deriveTitle(content),
      content,
      ...(rng() < 0.15 ? { comment: `Remember the ${pick(rng, topic.nouns)} detail.` } : {}),
      ...(projectId && rng() < 0.5 ? { projectId } : {}),
      conversationId: conv.id,
      ...(passage ? { anchor: makeAnchor(message, passage) } : {}),
      origin: passage ? 'highlight' : roll < 0.5 ? 'extractor' : 'user',
      ...(passage || roll >= 0.5
        ? { extractor: { kind: 'manual' as const, name: 'user', version: '1' } }
        : { extractor: { kind: 'rules' as const, name: 'yapshelf-rules', version: '1' }, confidence: Math.round(rng() * 100) / 100 }),
      review: passage || roll >= 0.5 ? 'approved' : roll < 0.4 ? 'suggested' : roll < 0.45 ? 'rejected' : 'approved',
      ...(type === 'task' || type === 'question' ? { status: rng() < 0.7 ? ('open' as const) : ('done' as const) } : {}),
      ...(rng() < 0.3 ? { tags: [pick(rng, topic.nouns).replace(/\s+/g, '-').slice(0, 40)] } : {}),
      contentHash,
      createdAt: at,
      updatedAt: at,
    };
    // Chain some decisions: a newer decision in the same project replaces the previous one.
    const chainKey = projectId ?? conv.id;
    const prev = type === 'decision' && item.review === 'approved' ? lastDecisionByProject.get(chainKey) : undefined;
    if (prev && !prev.supersededBy && rng() < 0.35 && prev.createdAt <= item.createdAt) {
      prev.supersededBy = item.id;
      item.supersedes = prev.id;
    }
    if (type === 'decision' && item.review === 'approved') lastDecisionByProject.set(chainKey, item);
    items.push(item);
    n++;
  }

  return { conversations, projects, projectConversations, items, memoryRevisions: [], activity: [] };
}
