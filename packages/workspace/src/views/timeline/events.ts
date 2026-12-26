import type { LibraryState } from '../../data/store';
import { plural } from '../../format';
import { href } from '../../router';

/** What can happen in a library, with the colour it has in the chart. The order is the one in a bar, from the bottom. */
export const KINDS = {
  Conversation: { hue: 'sky', one: 'chat', many: 'chats' },
  Knowledge: { hue: 'clay', one: 'piece of knowledge', many: 'pieces of knowledge' },
  Decision: { hue: 'moss', one: 'decision', many: 'decisions' },
  Memory: { hue: 'plum', one: 'memory change', many: 'memory changes' },
  Prompt: { hue: 'sand', one: 'prompt', many: 'prompts' },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_NAMES = Object.keys(KINDS) as Kind[];

/** The name of a kind in a legend. */
export const kindLabel = (kind: Kind) => (kind === 'Conversation' ? 'Chats' : kind === 'Knowledge' || kind === 'Memory' ? kind : `${kind}s`);

export interface LibraryEvent {
  at: number;
  title: string;
  body: string;
  kind: Kind;
  url: string;
}

/** Everything in the library that has a date, newest first. With a project, only what belongs to it. */
export function eventsOf(lib: LibraryState, project: string): LibraryEvent[] {
  const ids = new Set(lib.projectConversations.filter((l) => l.projectId === project).map((l) => l.conversationId));
  const events: LibraryEvent[] = [];
  for (const c of lib.conversations) {
    if (!project || ids.has(c.id)) events.push({ at: c.createdAt ?? c.savedAt, title: c.title, body: c.messages[0]?.content ?? '', kind: 'Conversation', url: href({ name: 'conversations', id: c.id }) });
  }
  for (const i of lib.items) {
    if (i.review !== 'approved' || (project && i.projectId !== project && !ids.has(i.conversationId ?? ''))) continue;
    events.push({ at: i.createdAt, title: i.title, body: i.content, kind: i.type === 'decision' ? 'Decision' : 'Knowledge', url: href({ name: 'knowledge', id: i.id }) });
  }
  for (const r of lib.memoryRevisions) {
    if (project && r.projectId !== project) continue;
    events.push({ at: r.createdAt, title: lib.projects.find((p) => p.id === r.projectId)?.name ?? 'Project memory', body: r.content, kind: 'Memory', url: href({ name: 'project', id: r.projectId, tab: 'memory' }) });
  }
  if (!project) for (const p of lib.prompts) events.push({ at: p.createdAt, title: p.title, body: p.body, kind: 'Prompt', url: href({ name: 'prompts', id: p.id }) });
  return events.sort((a, b) => b.at - a.at);
}

export type Counts = Partial<Record<Kind, number>>;
export function countKinds(events: readonly LibraryEvent[]): Counts {
  const counts: Counts = {};
  for (const e of events) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  return counts;
}

/** "12 chats, 3 decisions" */
export function countsLabel(counts: Counts): string {
  const parts = KIND_NAMES.filter((k) => counts[k]).map((k) => plural(counts[k]!, KINDS[k].one, KINDS[k].many));
  return parts.join(', ') || 'nothing';
}
