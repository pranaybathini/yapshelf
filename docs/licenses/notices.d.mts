interface Dependency {
  path: string;
  dependencies?: Record<string, Dependency>;
}
export function renderNotices(projects: Dependency[]): string;
export function generateNotices(root: string): string;
