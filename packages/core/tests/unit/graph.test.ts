import { buildGraph, sharedTerms, similarConversations, termsOf } from '../../src/graph';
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

  it('leaves out LaTeX commands, links and tags, which are not what a chat is about', () => {
    expect(termsOf('\\begin{itemize}\n\\item \\textbf{Kubernetes} \\vspace*{-2mm} \\end{itemize}')).toEqual(['kubernetes']);
    expect(termsOf('[orchard plan](https://files.example.com/gptvetting/token-name.png?sig=abcd) and https://other.example.org/path')).toEqual(['orchard', 'plan']);
    expect(termsOf('<div class="wrapper">garden</div> where width < height and height > depth')).toEqual(['garden', 'width', 'height', 'height', 'depth']);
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

  it('draws the links made by hand, once, and only between chats on the map', () => {
    const meta = [
      { conversationId: kafka1.id, links: [loner.id, kafka2.id, 'chatgpt:gone'], updatedAt: 1 },
      { conversationId: loner.id, links: [kafka1.id], updatedAt: 1 },
    ];
    const pair = (g: ReturnType<typeof buildGraph>, x: string, y: string) =>
      g.edges.filter((e) => [e.a, e.b].sort().join() === [`c:${x}`, `c:${y}`].sort().join()).map((e) => e.kind);
    const g = buildGraph(snapshot({ meta }));
    expect(pair(g, kafka1.id, loner.id)).toEqual(['link']);
    expect(pair(g, kafka1.id, kafka2.id)).toEqual(['link']);
    expect(pair(buildGraph(snapshot({ meta }), { includeLinks: false }), kafka1.id, kafka2.id)).toEqual(['similar']);
  });

  it('lets a group made by hand decide over the topics found in the words', () => {
    const meta = [
      { conversationId: loner.id, group: 'mine', updatedAt: 1 },
      { conversationId: kafka1.id, group: 'Mine', updatedAt: 2 },
      { conversationId: lisbon1.id, group: 'Alone', updatedAt: 1 },
    ];
    const g = buildGraph(snapshot({ meta }));
    const cluster = (id: string) => g.clusters[g.nodes.find((n) => n.id === `c:${id}`)!.cluster];
    expect(cluster(loner.id)).toMatchObject({ label: 'Mine', own: true, conversations: 2 });
    expect(cluster(kafka1.id)).toBe(cluster(loner.id));
    expect(cluster(lisbon1.id)).toMatchObject({ label: 'Alone', own: true, conversations: 1 });
    // What is left of a topic is too small to be one.
    expect(cluster(kafka2.id)).toBeUndefined();
    expect(g.clusters.map((c) => c.index)).toEqual(g.clusters.map((_, i) => i));
  });

  it('calls a topic by the name of the project in it, and by its words when there is none', () => {
    const both = [lisbon1, lisbon2].map((c) => c.id);
    const meta = both.map((conversationId) => ({ conversationId, tags: ['holiday'], updatedAt: 1 }));
    const withProject = buildGraph(
      snapshot({ projects: [{ id: 'p', name: 'Spring trip', createdAt: 1, updatedAt: 1 }], projectConversations: both.map((conversationId) => ({ projectId: 'p', conversationId, addedAt: 1 })), meta }),
    );
    expect(withProject.clusters[withProject.nodes.find((n) => n.id === 'p:p')!.cluster]!.label).toBe('Spring trip');
    const without = buildGraph(snapshot({ meta }));
    expect(without.clusters[without.nodes.find((n) => n.id === `c:${lisbon1.id}`)!.cluster]!.label).toMatch(/^#holiday, \w+/);
  });

  it('never repeats a word in the name of a topic', () => {
    const g = buildGraph(
      snapshot({
        projects: [{ id: 'p', name: 'Lisbon', createdAt: 1, updatedAt: 1 }],
        projectConversations: [lisbon1, lisbon2].map((c) => ({ projectId: 'p', conversationId: c.id, addedAt: 1 })),
        meta: [lisbon1, lisbon2].map((c) => ({ conversationId: c.id, tags: ['lisbon'], updatedAt: 1 })),
      }),
    );
    const { label } = g.clusters[g.nodes.find((n) => n.id === 'p:p')!.cluster]!;
    const words = label.toLowerCase().replaceAll('#', '').split(', ');
    expect(words).toContain('lisbon');
    expect(new Set(words).size).toBe(words.length);
    const trip = buildGraph(snapshot({ meta: [lisbon1, lisbon2].map((c) => ({ conversationId: c.id, tags: ['Lisbon Alfama'], updatedAt: 1 })) }));
    const named = trip.clusters.find((c) => c.label.startsWith('#Lisbon Alfama'))!.label.toLowerCase();
    expect(named.match(/lisbon|alfama/g)).toHaveLength(2);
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

describe('a large library', () => {
  it('handles a large library in reasonable time', () => {
    const many = Array.from({ length: 1500 }, (_, i) => conv(`n${i}`, `Topic ${i % 40}`, [`word${i % 40} alpha${i % 7} beta${i % 13} gamma${i % 40} discussion about subject${i % 40}`, `reply mentioning word${i % 40} and subject${i % 40} again`]));
    const t = Date.now();
    const g = buildGraph({ ...emptySnapshot(), conversations: many });
    expect(g.nodes).toHaveLength(many.length);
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
