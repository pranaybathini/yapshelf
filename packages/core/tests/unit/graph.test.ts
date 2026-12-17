import { buildGraph, sharedTerms, layoutGraph, similarConversations, termsOf } from '../../src/graph';
import type { Conversation } from '../../src/schema';
import { emptySnapshot, type LibrarySnapshot } from '../../src/snapshot';

const conv = (id: string, title: string, text: string[]): Conversation =>
  ({ id: `chatgpt:${id}`, provider: 'chatgpt', kind: 'conversation', sourceId: id, title, savedAt: 1, messages: text.map((content, i) => ({ id: `${id}-${i}`, role: i % 2 ? 'assistant' : 'user', content })) }) as Conversation;

const kafka1 = conv('k1', 'Kafka consumer lag', ['How do kafka consumer groups handle partition rebalancing and lag?', 'Consumer lag grows when partitions rebalance; tune kafka session timeouts and partition assignment.']);
const kafka2 = conv('k2', 'Kafka throughput', ['Why is kafka producer throughput low with small batches?', 'Increase batch size and linger so kafka partitions fill; consumer fetch sizes matter too.']);
const lisbon1 = conv('l1', 'Lisbon trip', ['Plan three days in Lisbon with fado and tram rides through Alfama', 'Alfama has steep streets; Lisbon tram twenty eight climbs through the old quarter.']);
const lisbon2 = conv('l2', 'Lisbon food', ['Best pastries and seafood in Lisbon near Alfama?', 'Try pasteis in Belem, then grilled seafood in Alfama; Lisbon restaurants fill early.']);
const loner = conv('x', 'Tax forms', ['How do I file estimated payments?', 'Use the worksheet and pay by the deadlines.']);

function snapshot(extra: Partial<LibrarySnapshot> = {}): LibrarySnapshot {
  return { ...emptySnapshot(), conversations: [kafka1, kafka2, lisbon1, lisbon2, loner], ...extra };
}

describe('termsOf', () => {
  it('drops code, short and common words', () => {
    expect(termsOf('The kafka broker\n```js\nconst partitionSecret = 1;\n```\nand lag')).toEqual(['kafka', 'broker']);
  });
});

describe('buildGraph', () => {
  it('links conversations that talk about the same thing, and not unrelated ones', () => {
    const g = buildGraph(snapshot());
    const pairs = g.edges.filter((e) => e.kind === 'similar').map((e) => [e.a, e.b].sort().join('|'));
    expect(pairs).toContain(['c:chatgpt:k1', 'c:chatgpt:k2'].join('|'));
    expect(pairs).toContain(['c:chatgpt:l1', 'c:chatgpt:l2'].join('|'));
    expect(pairs.some((p) => p.includes('k1') && p.includes('l1'))).toBe(false);
    expect(g.edges.filter((e) => e.a.includes(':x') || e.b.includes(':x'))).toEqual([]);
  });

  it('forms one topic per group, named from its words, and leaves the loner out', () => {
    const g = buildGraph(snapshot());
    expect(g.clusters).toHaveLength(2);
    const byConv = (id: string) => g.nodes.find((n) => n.id === `c:chatgpt:${id}`)!.cluster;
    expect(byConv('k1')).toBe(byConv('k2'));
    expect(byConv('l1')).toBe(byConv('l2'));
    expect(byConv('k1')).not.toBe(byConv('l1'));
    expect(byConv('x')).toBe(-1);
    const labels = g.clusters.map((c) => c.label).join(' ');
    expect(labels).toMatch(/kafka/);
    expect(labels).toMatch(/lisbon|alfama/);
  });

  it('adds projects and tags as hubs that tie conversations together, nested projects included', () => {
    const g = buildGraph(
      snapshot({
        projects: [
          { id: 'proj-trips', name: 'Trips', createdAt: 1, updatedAt: 1 },
          { id: 'proj-food', name: 'Food', parentId: 'proj-trips', createdAt: 1, updatedAt: 1 },
          { id: 'proj-empty', name: 'Unused', createdAt: 1, updatedAt: 1 },
        ],
        projectConversations: [
          { projectId: 'proj-trips', conversationId: lisbon1.id, addedAt: 1 },
          { projectId: 'proj-food', conversationId: lisbon2.id, addedAt: 1 },
        ],
        meta: [
          { conversationId: loner.id, tags: ['Money'], updatedAt: 1 },
          { conversationId: kafka1.id, tags: ['money'], updatedAt: 1 },
        ],
      }),
      { includeSimilar: false },
    );
    expect(g.nodes.map((n) => n.id).filter((id) => !id.startsWith('c:')).sort()).toEqual(['p:proj-food', 'p:proj-trips', 't:money']);
    expect(g.edges.some((e) => e.a === 'p:proj-food' && e.b === 'p:proj-trips')).toBe(true);
    const cluster = (id: string) => g.nodes.find((n) => n.id === id)!.cluster;
    expect(cluster(`c:${loner.id}`)).toBe(cluster(`c:${kafka1.id}`));
    expect(cluster(`c:${loner.id}`)).toBeGreaterThanOrEqual(0);
    expect(g.nodes.find((n) => n.id === 't:money')!.label).toBe('#money');
  });

  it('leaves archived conversations out unless asked', () => {
    const meta = [{ conversationId: lisbon2.id, archivedAt: 5, updatedAt: 5 }];
    expect(buildGraph(snapshot({ meta })).nodes.some((n) => n.id === `c:${lisbon2.id}`)).toBe(false);
    expect(buildGraph(snapshot({ meta }), { includeArchived: true }).nodes.some((n) => n.id === `c:${lisbon2.id}`)).toBe(true);
  });

  it('gives the same answer every time and copes with an empty library', () => {
    expect(buildGraph(snapshot())).toEqual(buildGraph(snapshot()));
    expect(buildGraph(emptySnapshot())).toEqual({ nodes: [], edges: [], clusters: [] });
  });
});

describe('layoutGraph', () => {
  it('is repeatable, finite, and keeps linked nodes closer than unlinked ones', () => {
    const g = buildGraph(snapshot());
    const a = layoutGraph(g);
    expect(layoutGraph(g)).toEqual(a);
    expect(a.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    const at = (id: string) => a.find((p) => p.id === `c:chatgpt:${id}`)!;
    const dist = (p: string, q: string) => Math.hypot(at(p).x - at(q).x, at(p).y - at(q).y);
    expect(dist('k1', 'k2')).toBeLessThan(dist('k1', 'l1'));
    expect(dist('l1', 'l2')).toBeLessThan(dist('l1', 'k2'));
  });

  it('handles a large library in reasonable time', () => {
    const many = Array.from({ length: 1500 }, (_, i) => conv(`n${i}`, `Topic ${i % 40}`, [`word${i % 40} alpha${i % 7} beta${i % 13} gamma${i % 40} discussion about subject${i % 40}`, `reply mentioning word${i % 40} and subject${i % 40} again`]));
    const t = Date.now();
    const g = buildGraph({ ...emptySnapshot(), conversations: many });
    const p = layoutGraph(g);
    expect(p).toHaveLength(g.nodes.length);
    expect(Date.now() - t).toBeLessThan(15_000);
  });
});

describe('similarConversations', () => {
  it('ranks by shared subject matter and leaves out unrelated chats', () => {
    const all = [kafka1, kafka2, lisbon1, lisbon2, loner];
    const hits = similarConversations(all, kafka1.id);
    expect(hits.map((h) => h.id)).toEqual([kafka2.id]);
    expect(hits[0]!.score).toBeGreaterThan(0.12);
    expect(similarConversations(all, lisbon1.id)[0]!.id).toBe(lisbon2.id);
    expect(similarConversations(all, loner.id)).toEqual([]);
    expect(similarConversations(all, 'missing')).toEqual([]);
  });
});

it('explains a connection only with terms present in both conversations', () => {
  expect(sharedTerms(lisbon1, lisbon2, ['seafood', 'alfama'])).toEqual(['alfama', 'lisbon']);
  expect(sharedTerms(lisbon1, kafka1)).toEqual([]);
});
