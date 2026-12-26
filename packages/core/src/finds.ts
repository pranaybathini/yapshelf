import type { GraphCluster, KnowledgeGraph } from './graph';
import type { Conversation } from './schema';

const DAY = 86_400_000;
const RECENT = 60;
const LONG_AGO = 90;

/** Something in the library that is easy to miss. `ids` are the nodes of the graph it is about. */
export type Find =
  | { kind: 'growing'; ids: string[]; topic: string; count: number; of: number; days: number }
  | { kind: 'quiet'; ids: string[]; topic: string; since: number }
  | { kind: 'bridge'; ids: [string]; title: string; topics: number }
  | { kind: 'twice'; ids: [string, string]; titles: [string, string]; providers: [Conversation['provider'], Conversation['provider']] }
  | { kind: 'unanswered'; ids: string[] }
  | { kind: 'alone'; ids: string[] };

/**
 * Looks through the graph for things worth a look: topics that grow or went quiet, a chat that ties topics together,
 * one subject in two apps, questions without an answer, and chats that are linked to nothing. Only counts and dates
 * of what is saved; nothing is guessed and nothing leaves the device.
 */
export function findsIn(graph: KnowledgeGraph, conversations: readonly Conversation[], now: number): Find[] {
  const chats = new Map(conversations.map((c) => [c.id, c]));
  const nodes = new Map(graph.nodes.filter((n) => n.kind === 'conversation' && chats.has(n.ref)).map((n) => [n.id, n]));
  const chatOf = (id: string) => chats.get(nodes.get(id)!.ref)!;
  const dateOf = (id: string) => chatOf(id).createdAt ?? chatOf(id).savedAt;
  const finds: (Find | undefined)[] = [];

  const members = new Map<number, string[]>();
  for (const { id, cluster } of nodes.values()) members.set(cluster, [...(members.get(cluster) ?? []), id]);
  const topics = graph.clusters.map((c) => {
    const ids = members.get(c.index) ?? [];
    const dates = ids.map(dateOf);
    return { ...c, ids, first: Math.min(...dates), last: Math.max(...dates), recent: dates.filter((d) => d > now - RECENT * DAY).length };
  });
  type Topic = GraphCluster & (typeof topics)[number];
  const top = (list: Topic[], score: (t: Topic) => number) => list.sort((a, b) => score(b) - score(a))[0];

  const growing = top(
    topics.filter((t) => t.recent >= 3 && t.recent >= t.ids.length / 2 && t.first < now - RECENT * DAY),
    (t) => t.recent,
  );
  finds.push(growing && { kind: 'growing', ids: growing.ids, topic: growing.label, count: growing.recent, of: growing.ids.length, days: RECENT });

  // Quiet compared with the rest: a library that was filled once and left alone has nothing to report.
  const newest = Math.max(...[...nodes.keys()].map(dateOf));
  const quiet = top(
    topics.filter((t) => t.ids.length >= 4 && t.last < now - LONG_AGO * DAY && t.last < newest - LONG_AGO * DAY),
    (t) => t.ids.length,
  );
  finds.push(quiet && { kind: 'quiet', ids: quiet.ids, topic: quiet.label, since: quiet.last });

  const reach = new Map<string, Set<number>>();
  let twice: Find | undefined;
  let strongest = 0.5;
  for (const { a, b, kind, weight } of graph.edges) {
    const [left, right] = [nodes.get(a), nodes.get(b)];
    if (!left || !right) continue;
    for (const [from, to] of [[left, right], [right, left]] as const) {
      if (to.cluster >= 0) reach.set(from.id, (reach.get(from.id) ?? new Set([from.cluster])).add(to.cluster));
    }
    const providers: [Conversation['provider'], Conversation['provider']] = [chatOf(a).provider, chatOf(b).provider];
    if (kind === 'similar' && weight > strongest && providers[0] !== providers[1]) {
      strongest = weight;
      twice = { kind: 'twice', ids: [a, b], titles: [left.label, right.label], providers };
    }
  }
  const [bridge] = [...reach].map(([id, set]) => ({ id, topics: [...set].filter((c) => c >= 0).length })).sort((a, b) => b.topics - a.topics);
  finds.push(bridge && bridge.topics >= 3 ? { kind: 'bridge', ids: [bridge.id], title: nodes.get(bridge.id)!.label, topics: bridge.topics } : undefined, twice);

  const unanswered = [...nodes.keys()].filter((id) => chatOf(id).messages.at(-1)?.role === 'user');
  finds.push(unanswered.length ? { kind: 'unanswered', ids: unanswered } : undefined);

  const alone = [...nodes.values()].filter((n) => n.degree === 0).map((n) => n.id);
  finds.push(alone.length && graph.edges.length ? { kind: 'alone', ids: alone } : undefined);
  return finds.filter((f) => f !== undefined);
}
