import { describe, expect, it } from 'vitest';
import { findsIn } from '../../src/finds';
import type { GraphEdge, KnowledgeGraph } from '../../src/graph';
import type { Conversation } from '../../src/schema';

const DAY = 86_400_000;
const now = new Date(2026, 5, 15).getTime();
type Chat = { id: string; topic: number; age: number; provider?: Conversation['provider']; ends?: 'user' | 'assistant' };

/** A small library: chats with a topic and an age in days, and the links between them. */
function library(chats: Chat[], links: [string, string, number?][] = [], topics = 3): [KnowledgeGraph, Conversation[]] {
  const conversations = chats.map(
    (c) =>
      ({
        id: c.id,
        title: c.id,
        provider: c.provider ?? 'chatgpt',
        createdAt: now - c.age * DAY,
        savedAt: now,
        messages: [
          { id: '1', role: 'user', content: 'q' },
          { id: '2', role: c.ends ?? 'assistant', content: 'a' },
        ],
      }) as unknown as Conversation,
  );
  const edges: GraphEdge[] = links.map(([a, b, weight = 0.5]) => ({ a: `c:${a}`, b: `c:${b}`, kind: 'similar', weight }));
  const degree = (id: string) => edges.filter((e) => e.a === id || e.b === id).length;
  return [
    {
      nodes: chats.map((c) => ({ id: `c:${c.id}`, kind: 'conversation', label: c.id, ref: c.id, weight: 1, cluster: c.topic, degree: degree(`c:${c.id}`) })),
      edges,
      clusters: Array.from({ length: topics }, (_, index) => {
        const n = chats.filter((c) => c.topic === index).length;
        return { index, label: `topic ${index}`, conversations: n, size: n, terms: [] };
      }),
    },
    conversations,
  ];
}
const find = (kind: string, ...args: Parameters<typeof library>) => findsIn(...library(...args), now).find((f) => f.kind === kind);
const many = (topic: number, ages: number[]): Chat[] => ages.map((age, i) => ({ id: `t${topic}-${i}`, topic, age }));

describe('things worth a look', () => {
  it('sees a topic that grows and one that went quiet', () => {
    const chats = [...many(0, [5, 9, 20, 200]), ...many(1, [150, 160, 200, 300, 310])];
    expect(find('growing', chats)).toMatchObject({ topic: 'topic 0', count: 3, of: 4, days: 60 });
    expect(find('quiet', chats)).toMatchObject({ topic: 'topic 1', since: now - 150 * DAY });
    expect(find('quiet', chats)!.ids).toHaveLength(5);
  });

  it('does not call a library quiet or growing when it all happened at once', () => {
    expect(find('growing', many(0, [1, 2, 3, 4]))).toBeUndefined();
    expect(find('quiet', many(1, [150, 160, 170, 180, 190]))).toBeUndefined();
  });

  it('finds the chat that ties topics together', () => {
    const chats = [...many(0, [1, 2]), ...many(1, [3, 4]), ...many(2, [5, 6])];
    const bridge = find('bridge', chats, [['t0-0', 't1-0'], ['t0-0', 't2-0'], ['t0-1', 't1-1'], ['t0-0', 't0-1']]);
    expect(bridge).toMatchObject({ ids: ['c:t0-0'], topics: 3 });
    expect(find('bridge', chats, [['t0-0', 't1-0']])).toBeUndefined();
  });

  it('finds the same subject in two apps, but not two chats in one app', () => {
    const chats: Chat[] = [{ id: 'a', topic: 0, age: 1 }, { id: 'b', topic: 0, age: 2, provider: 'claude' }, { id: 'c', topic: 0, age: 3 }];
    expect(find('twice', chats, [['a', 'c', 0.95], ['a', 'b', 0.7]])).toMatchObject({ ids: ['c:a', 'c:b'] });
    expect(find('twice', chats, [['a', 'b', 0.3]])).toBeUndefined();
  });

  it('finds questions without an answer and chats linked to nothing', () => {
    const chats: Chat[] = [{ id: 'a', topic: -1, age: 1, ends: 'user' }, { id: 'b', topic: 0, age: 2 }, { id: 'c', topic: 0, age: 3 }];
    expect(find('unanswered', chats, [['b', 'c']])).toMatchObject({ ids: ['c:a'] });
    expect(find('alone', chats, [['b', 'c']])).toMatchObject({ ids: ['c:a'] });
    expect(find('alone', chats)).toBeUndefined();
  });

  it('has nothing to say about an empty library', () => {
    expect(findsIn({ nodes: [], edges: [], clusters: [] }, [], now)).toEqual([]);
  });
});
