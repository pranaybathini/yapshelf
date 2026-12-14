import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import { KNOWLEDGE_LABELS, KNOWLEDGE_TYPES, REVIEW_STATES } from '@yapshelf/core/model';
import { PROVIDER_LABELS, PROVIDERS } from '@yapshelf/core/schema';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { isExpected, requireProjectId, type ServerContext } from './context';
import { code, convTime, day, field, NotFoundError, projectSummary, quoted, renderConversation, UNTRUSTED_NOTE } from './format';
import type { LoadedLibrary } from './library';
import { DEFAULT_TRANSCRIPT_CHARS, renderDecisions, renderProject } from './tools/read';

const MD = 'text/markdown';
/** Most entries a resource list returns. */
export const MAX_LISTED = 200;

export const uri = {
  profile: 'yapshelf://profile',
  projects: 'yapshelf://projects',
  project: (id: string) => `yapshelf://projects/${encodeURIComponent(id)}`,
  memory: (id: string) => `yapshelf://projects/${encodeURIComponent(id)}/memory`,
  decisions: (id: string) => `yapshelf://projects/${encodeURIComponent(id)}/decisions`,
  conversation: (id: string) => `yapshelf://conversations/${encodeURIComponent(id)}`,
};

function variable(value: string | string[] | undefined, name: string): string {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v) throw new NotFoundError(`Missing ${name}.`);
  try {
    return decodeURIComponent(v);
  } catch {
    throw new NotFoundError(`${name} is not valid.`);
  }
}

async function read(ctx: ServerContext, href: URL, render: (view: LibraryView, lib: LoadedLibrary) => string): Promise<ReadResourceResult> {
  try {
    const lib = await ctx.store.get();
    return { contents: [{ uri: href.href, mimeType: MD, text: render(lib.view, lib) }] };
  } catch (error) {
    // Resource reads have no error result: a clear message as the content is the most useful answer.
    if (isExpected(error)) return { contents: [{ uri: href.href, mimeType: MD, text: `# Not available\n\n${error.message}\n` }] };
    throw error;
  }
}

async function listOrEmpty<T>(ctx: ServerContext, make: (view: LibraryView) => T[]): Promise<T[]> {
  try {
    return make((await ctx.store.get()).view);
  } catch (error) {
    if (isExpected(error)) return [];
    throw error;
  }
}

export function registerResources(server: McpServer, ctx: ServerContext): void {
  server.registerResource(
    'profile',
    uri.profile,
    { title: 'Library summary', description: 'What is in the YapShelf library: counts, providers, projects and when it was last synced.', mimeType: MD },
    async (href) => {
      let pending: number | undefined;
      try {
        const lib = await ctx.store.get();
        pending = (await ctx.inbox.pending(lib.appliedInbox)).length;
      } catch {
        // A missing library is reported by `read`; a damaged inbox only hides this one line.
      }
      return read(ctx, href, (view, lib) => renderProfile(ctx, view, lib, pending));
    },
  );

  server.registerResource(
    'projects',
    uri.projects,
    { title: 'Projects', description: 'Every project in the library with its id, size and description.', mimeType: MD },
    (href) => read(ctx, href, renderProjectList),
  );

  const projectList = (suffix: '' | '/memory' | '/decisions', label: string) =>
    listOrEmpty(ctx, (view) =>
      [...view.snapshot.projects]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_LISTED)
        .map((p) => ({ uri: `${uri.project(p.id)}${suffix}`, name: `${p.name}${label}`, mimeType: MD })),
    ).then((resources) => ({ resources }));

  const completeProject = async (value: string): Promise<string[]> =>
    listOrEmpty(ctx, (view) =>
      view.snapshot.projects
        .filter((p) => p.id.startsWith(value) || p.name.toLowerCase().includes(value.toLowerCase()))
        .slice(0, 50)
        .map((p) => p.id),
    );

  server.registerResource(
    'project',
    new ResourceTemplate('yapshelf://projects/{project_id}', { list: () => projectList('', ''), complete: { project_id: completeProject } }),
    { title: 'Project', description: 'A project: description, memory, conversations, current decisions and open questions.', mimeType: MD },
    (href, vars) => read(ctx, href, (view) => renderProject(view, requireProjectId(view, variable(vars.project_id, 'project_id')))),
  );

  server.registerResource(
    'project-memory',
    new ResourceTemplate('yapshelf://projects/{project_id}/memory', { list: () => projectList('/memory', ' — memory'), complete: { project_id: completeProject } }),
    { title: 'Project memory', description: "A project's memory: the user's living summary of it.", mimeType: MD },
    (href, vars) =>
      read(ctx, href, (view) => {
        const p = requireProjectId(view, variable(vars.project_id, 'project_id'));
        const body = p.memory?.trim() ? [UNTRUSTED_NOTE, '', quoted(p.memory)] : ['_The user has not written a project memory yet._'];
        return [`# Project memory: ${field(p.name)}`, '', `Project ${code(p.id)}`, '', ...body, ''].join('\n');
      }),
  );

  server.registerResource(
    'project-decisions',
    new ResourceTemplate('yapshelf://projects/{project_id}/decisions', { list: () => projectList('/decisions', ' — decisions'), complete: { project_id: completeProject } }),
    { title: 'Project decisions', description: 'Decisions in force in a project, with what they replaced.', mimeType: MD },
    (href, vars) => read(ctx, href, (view) => renderDecisions(view, requireProjectId(view, variable(vars.project_id, 'project_id')).id, true)),
  );

  server.registerResource(
    'conversation',
    new ResourceTemplate('yapshelf://conversations/{conversation_id}', {
      list: () =>
        listOrEmpty(ctx, (view) =>
          [...view.snapshot.conversations]
            .sort((a, b) => convTime(b) - convTime(a))
            .slice(0, MAX_LISTED)
            .map((c) => ({ uri: uri.conversation(c.id), name: c.title, mimeType: MD })),
        ).then((resources) => ({ resources })),
    }),
    { title: 'Conversation', description: 'A saved conversation as a Markdown transcript (the most recent ones are listed).', mimeType: MD },
    (href, vars) =>
      read(ctx, href, (view) => {
        const id = variable(vars.conversation_id, 'conversation_id');
        const c = view.conversationsById.get(id);
        if (!c) throw new NotFoundError(`There is no saved conversation with id ${code(id)}.`);
        return renderConversation(view, c, { maxChars: DEFAULT_TRANSCRIPT_CHARS * 2 });
      }),
  );
}

function renderProfile(ctx: ServerContext, view: LibraryView, lib: LoadedLibrary, pending: number | undefined): string {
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
    '# YapShelf library',
    '',
    `Last synced by YapShelf: ${lib.exportedAt ?? new Date(lib.modifiedAt).toISOString()}`,
    `Conversations: ${s.conversations.length} (${byProvider}), ${messages} messages${newest ? `, newest from ${day(newest)}` : ''}`,
    `Projects: ${s.projects.length}${archived ? ` (${archived} archived)` : ''}`,
    `Knowledge items: ${s.items.length}${typeCounts.length ? ` (${typeCounts.map(([t, n]) => `${KNOWLEDGE_LABELS[t].toLowerCase()} ${n}`).join(', ')})` : ''}`,
    `Review: ${reviewCounts}`,
    ...(pending === undefined ? [] : [`Suggestions from AI apps waiting for review in the inbox: ${pending}`]),
    `Server mode: ${ctx.readOnly ? 'read-only (no saving)' : 'read and suggest (saved items wait for the user\'s review)'}`,
    '',
    'Start with yapshelf://projects, search_conversations or search_knowledge.',
    '',
  ].join('\n');
}

function renderProjectList(view: LibraryView): string {
  const projects = [...view.snapshot.projects].sort((a, b) => Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt)) || b.updatedAt - a.updatedAt);
  if (projects.length === 0) return '# Projects\n\nThe library has no projects yet.\n';
  const lines = ['# Projects', '', `${projects.length} projects. Read yapshelf://projects/{project_id} for one.`, '', UNTRUSTED_NOTE, ''];
  for (const p of projects.slice(0, MAX_LISTED * 5)) {
    lines.push(`- **${field(p.name)}** — ${projectSummary(view, p)}${p.description?.trim() ? ` — ${field(p.description, 160)}` : ''}`);
  }
  return `${lines.join('\n')}\n`;
}
