import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ModelValidationError, normalizeText, type Project } from '@yapshelf/core/model';
import type { LibraryView } from '@yapshelf/core/snapshot';
import type { AuditLog } from './audit';
import { code, field, InvalidDateError, NotFoundError } from './format';
import type { InboxWriter } from './inbox';
import type { LibraryStore } from './library';
import { FolderError } from './paths';

/** What every tool, resource and prompt handler needs. */
export interface ServerContext {
  store: LibraryStore;
  inbox: InboxWriter;
  audit: AuditLog;
  readOnly: boolean;
  /** The connected AI app's name, as it introduced itself (for provenance). */
  clientName(): string | undefined;
  now(): number;
  log(message: string): void;
}

export function textResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }] };
}

export function errorResult(text: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text }] };
}

/** Errors whose message is written for the user or the model and is safe to return as is. */
export function isExpected(error: unknown): error is Error {
  return error instanceof FolderError || error instanceof NotFoundError || error instanceof InvalidDateError || error instanceof ModelValidationError;
}

/** Runs a tool handler and turns failures into a readable tool error instead of a protocol error. */
export async function guarded(ctx: ServerContext, tool: string, run: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await run();
  } catch (error) {
    if (isExpected(error)) return errorResult(error.message);
    ctx.log(`${tool} failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    return errorResult(`${tool} failed unexpectedly. The details were written to the server's log.`);
  }
}

/** Finds a project by id, exact name, or a name fragment that matches only one project. */
export function findProject(view: LibraryView, idOrName: string): Project {
  const key = idOrName.trim();
  const byId = view.projectsById.get(key);
  if (byId) return byId;
  const wanted = normalizeText(key);
  const projects = view.snapshot.projects;
  const exact = projects.filter((p) => normalizeText(p.name) === wanted);
  if (exact.length === 1) return exact[0]!;
  const partial = exact.length > 1 ? exact : projects.filter((p) => wanted.length > 0 && normalizeText(p.name).includes(wanted));
  if (partial.length === 1) return partial[0]!;
  if (partial.length > 1) {
    const names = partial
      .slice(0, 10)
      .map((p) => `${field(p.name)} (${code(p.id)})`)
      .join(', ');
    throw new NotFoundError(`More than one project matches ${code(key)}: ${names}. Pass the project id.`);
  }
  throw new NotFoundError(`No project matches ${code(key)}. Read yapshelf://projects to see the projects and their ids.`);
}

/** For resource addresses, which carry an id. Tools take a name as well: see `findProject`. */
export function requireProjectId(view: LibraryView, id: string): Project {
  const p = view.projectsById.get(id);
  if (!p) throw new NotFoundError(`There is no project with id ${code(id)}. Read yapshelf://projects (or call get_project with its name) to find it.`);
  return p;
}

/** Says that the hits below are close rather than exact, so an assistant does not take them for the answer. */
export const PARTIAL_NOTE = 'No message has all of these words. These have at least half of them, closest first.';

export function paging(total: number, offset: number, shown: number): string {
  if (total === 0) return 'No matches.';
  if (shown === 0) return `${total} matches; none at offset ${offset}.`;
  const more = offset + shown < total ? ` Call again with offset=${offset + shown} for more.` : '';
  return `${total} ${total === 1 ? 'match' : 'matches'}; showing ${offset + 1}–${offset + shown}.${more}`;
}
