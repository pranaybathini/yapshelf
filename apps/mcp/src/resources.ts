import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import { isNote } from '@yapshelf/core/notes';
import type { LibraryView } from '@yapshelf/core/snapshot';
import { isExpected, requireProjectId, type ServerContext } from './context';
import { byNewest } from '@yapshelf/core/knowledge/decisions';
import { connectedTo } from './connections';
import { code, convTime, field, NotFoundError, projectSummary, quoted, renderConversation, UNTRUSTED_NOTE } from './format';
import type { LoadedLibrary } from './library';
import { LIBRARY_TITLE, profile, waiting } from './overview';
import { renderKnowledge } from './tools/browse';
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
  note: (id: string) => `yapshelf://notes/${encodeURIComponent(id)}`,
  diagram: (id: string) => `yapshelf://diagrams/${encodeURIComponent(id)}`,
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
      const pending = await waiting(ctx);
      return read(ctx, href, (view, lib) => `${[LIBRARY_TITLE, '', ...profile(ctx, view, lib, pending), '', 'Start with yapshelf://projects, search_conversations or search_knowledge.'].join('\n')}\n`);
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
        return renderConversation(view, c, { maxChars: DEFAULT_TRANSCRIPT_CHARS * 2 }, connectedTo(view, { kind: 'conversations', id: c.id }));
      }),
  );

  server.registerResource(
    'note',
    new ResourceTemplate('yapshelf://notes/{note_id}', {
      list: () =>
        listOrEmpty(ctx, (view) =>
          view.snapshot.items
            .filter(isNote)
            .sort(byNewest)
            .slice(0, MAX_LISTED)
            .map((n) => ({ uri: uri.note(n.id), name: n.title, mimeType: MD })),
        ).then((resources) => ({ resources })),
    }),
    { title: 'Note', description: 'A note the user wrote, with what it links to.', mimeType: MD },
    (href, vars) => read(ctx, href, (view) => renderKnowledge(view, variable(vars.note_id, 'note_id'), DEFAULT_TRANSCRIPT_CHARS * 2)),
  );

  server.registerResource(
    'diagram',
    new ResourceTemplate('yapshelf://diagrams/{diagram_id}', {
      list: () =>
        listOrEmpty(ctx, (view) =>
          [...(view.snapshot.sketches ?? [])]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, MAX_LISTED)
            .map((d) => ({ uri: uri.diagram(d.id), name: d.title, mimeType: MD })),
        ).then((resources) => ({ resources })),
    }),
    { title: 'Diagram', description: 'The words in a diagram the user drew.', mimeType: MD },
    (href, vars) => read(ctx, href, (view) => renderKnowledge(view, variable(vars.diagram_id, 'diagram_id'), DEFAULT_TRANSCRIPT_CHARS * 2)),
  );
}

export function renderProjectList(view: LibraryView): string {
  const projects = [...view.snapshot.projects].sort((a, b) => Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt)) || b.updatedAt - a.updatedAt);
  if (projects.length === 0) return '# Projects\n\nThe library has no projects yet.\n';
  const lines = ['# Projects', '', `${projects.length} projects. Read yapshelf://projects/{project_id} for one.`, '', UNTRUSTED_NOTE, ''];
  for (const p of projects.slice(0, MAX_LISTED * 5)) {
    lines.push(`- **${field(p.name)}** — ${projectSummary(view, p)}${p.description?.trim() ? ` — ${field(p.description, 160)}` : ''}`);
  }
  return `${lines.join('\n')}\n`;
}
