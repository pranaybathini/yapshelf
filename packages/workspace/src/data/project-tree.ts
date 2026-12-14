import type { Project } from '@yapshelf/core/model';

export interface ProjectRow {
  project: Project;
  depth: number;
  /** Direct children, archived or not as given. */
  children: number;
}

/**
 * Projects in reading order: each parent followed by its children, indented by depth. A project
 * whose parent is missing from `projects` (archived, or deleted) is shown at the top level, and
 * a loop in bad data is cut rather than followed.
 */
export function projectRows(projects: readonly Project[]): ProjectRow[] {
  const ids = new Set(projects.map((p) => p.id));
  const kids = new Map<string | undefined, Project[]>();
  for (const p of projects) {
    const key = p.parentId && ids.has(p.parentId) && p.parentId !== p.id ? p.parentId : undefined;
    kids.set(key, [...(kids.get(key) ?? []), p]);
  }
  const rows: ProjectRow[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | undefined, depth: number) => {
    for (const p of (kids.get(parent) ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      rows.push({ project: p, depth, children: kids.get(p.id)?.length ?? 0 });
      walk(p.id, depth + 1);
    }
  };
  walk(undefined, 0);
  return rows;
}

/** The project and everything inside it, at any depth. */
export function withDescendants(projects: readonly Project[], id: string): Set<string> {
  const out = new Set<string>([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of projects) {
      if (p.parentId && out.has(p.parentId) && !out.has(p.id)) {
        out.add(p.id);
        grew = true;
      }
    }
  }
  return out;
}

/** "Work / Launch / Docs": the path used in menus. */
export function projectPath(projects: readonly Project[], id: string): string {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const names: string[] = [];
  for (let at = byId.get(id), hops = 0; at && hops < 20; at = at.parentId ? byId.get(at.parentId) : undefined, hops++) names.unshift(at.name);
  return names.join(' / ');
}
