import { KNOWLEDGE_LABELS, KNOWLEDGE_TYPES, REVIEW_STATES } from '@yapshelf/core/model';
import { isNote } from '@yapshelf/core/notes';
import { isoDay } from '@yapshelf/core/periods';
import { PROVIDER_LABELS, PROVIDERS } from '@yapshelf/core/schema';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { libraryWords } from '@yapshelf/core/words';
import { topicsOf } from './connections';
import type { ServerContext } from './context';
import { convTime, day, field, projectSummary, UNTRUSTED_NOTE } from './format';
import type { LoadedLibrary } from './library';

export const LIBRARY_TITLE = '# YapShelf library';
const MONTHS = 12;
const PROJECTS = 30;
const TOPICS = 15;
const WORDS = 30;

/** How many suggestions wait for review. Unknown when the library or the inbox cannot be read. */
export async function waiting(ctx: ServerContext): Promise<number | undefined> {
  try {
    return (await ctx.inbox.pending((await ctx.store.get()).appliedInbox)).length;
  } catch {
    return undefined;
  }
}

/** What is in the library, in counts. */
export function profile(ctx: ServerContext, view: LibraryView, lib: LoadedLibrary, pending: number | undefined): string[] {
  const s = view.snapshot;
  const messages = s.conversations.reduce((n, c) => n + c.messages.length, 0);
  const byProvider = PROVIDERS.map((p) => [p, s.conversations.filter((c) => c.provider === p).length] as const)
    .filter(([p, n]) => n > 0 || p === 'chatgpt' || p === 'claude')
    .map(([p, n]) => `${PROVIDER_LABELS[p]} ${n}`)
    .join(', ');
  const newest = s.conversations.reduce<number | undefined>((max, c) => Math.max(max ?? 0, convTime(c)), undefined);
  const archived = s.projects.filter((p) => p.archivedAt).length;
  const typeCounts = KNOWLEDGE_TYPES.map((t) => [t, s.items.filter((i) => i.type === t).length] as const).filter(([, n]) => n > 0);
  const reviewCounts = REVIEW_STATES.map((r) => `${r} ${s.items.filter((i) => i.review === r).length}`).join(', ');
  return [
    `Last synced by YapShelf: ${lib.exportedAt ?? new Date(lib.modifiedAt).toISOString()}`,
    `Conversations: ${s.conversations.length} (${byProvider}), ${messages} messages${newest ? `, newest from ${day(newest)}` : ''}`,
    ...(lib.skipped ? [`${lib.skipped} ${lib.skipped === 1 ? 'entry in the file could not be read and is' : 'entries in the file could not be read and are'} left out.`] : []),
    `Projects: ${s.projects.length}${archived ? ` (${archived} archived)` : ''}`,
    `Knowledge items: ${s.items.length}${typeCounts.length ? ` (${typeCounts.map(([t, n]) => `${KNOWLEDGE_LABELS[t].toLowerCase()} ${n}`).join(', ')})` : ''}`,
    `Notes the user wrote: ${s.items.filter(isNote).length}`,
    `Diagrams: ${s.sketches?.length ?? 0}`,
    `Review: ${reviewCounts}`,
    ...(pending === undefined ? [] : [`Suggestions from AI apps waiting for review in the inbox: ${pending}`]),
    `Server mode: ${ctx.readOnly ? 'read-only (no saving)' : 'read and suggest (saved items wait for the user\'s review)'}`,
  ];
}

/** The same with what it is about: months, projects and words. */
export async function renderOverview(ctx: ServerContext): Promise<string> {
  const lib = await ctx.store.get();
  const { view } = lib;
  const { conversations, projects } = view.snapshot;
  const counts = profile(ctx, view, lib, await waiting(ctx));
  const months = new Map<string, number>();
  for (const c of conversations) {
    const month = isoDay(c.createdAt ?? c.savedAt).slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  const recent = [...months].sort(([a], [b]) => b.localeCompare(a));
  const active = projects.filter((p) => !p.archivedAt).sort((a, b) => b.updatedAt - a.updatedAt);
  const topics = topicsOf(view);
  const words = libraryWords(conversations).slice(0, WORDS);
  const more = (all: number, most: number) => (all > most ? [`- … and ${all - most} more`] : []);
  return `${[
    LIBRARY_TITLE,
    '',
    `Today: ${isoDay(ctx.now())}`,
    ...counts,
    '',
    UNTRUSTED_NOTE,
    '',
    '## Conversations started per month',
    '',
    ...recent.slice(0, MONTHS).map(([month, n]) => `- ${month}: ${n}`),
    ...(recent.length > MONTHS ? [`- earlier, since ${recent.at(-1)![0]}: ${recent.slice(MONTHS).reduce((sum, [, n]) => sum + n, 0)}`] : []),
    '',
    '## Projects',
    '',
    ...(active.length ? active.slice(0, PROJECTS).map((p) => `- **${field(p.name)}** — ${projectSummary(view, p)}`) : ['_None yet._']),
    ...more(active.length, PROJECTS),
    '',
    '## Topics',
    '',
    ...(topics.length
      ? [
          'Conversations that belong together by links, groups, projects, tags or words. List the ones in a topic with list_conversations and its name.',
          '',
          ...topics.slice(0, TOPICS).map((t) => `- ${field(t.name, 80)} (${t.conversationIds.length} chats${t.own ? ', a group the user made' : ''})`),
          ...more(topics.length, TOPICS),
        ]
      : ['_None yet._']),
    '',
    '## Words that come up most',
    '',
    words.length ? words.map((w) => `${field(w.word, 40)} (${w.chats} chats)`).join(', ') : '_Not enough conversations yet._',
  ].join('\n')}\n`;
}
