import type { ComponentType } from 'react';

export type Section = 'site' | 'docs' | 'app' | 'error';

export interface RouteMeta {
  /** Always starts and ends with a slash, e.g. `/docs/mcp/`. */
  path: string;
  /** Page title without the site name. */
  title: string;
  description: string;
  section: Section;
  /** `full`: the whole page is rendered to HTML at build time. `shell`: only a loading shell (the app). */
  prerender: 'full' | 'shell';
  /** Kept out of search engines and the sitemap. */
  noindex?: boolean;
  /** Label in the docs sidebar. */
  navLabel?: string;
}

export interface RouteDef extends RouteMeta {
  load: () => Promise<{ default: ComponentType }>;
}

export const NOT_FOUND_PATH = '/404/';
export const APP_PATH = '/app/';

export const ROUTES: readonly RouteDef[] = [
  {
    path: '/',
    title: 'Your memory. Every AI. One place.',
    description:
      'YapShelf keeps your ChatGPT and Claude conversations on your device, turns them into projects, highlights, decisions and knowledge, and hands that knowledge to any AI through MCP.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Home'),
  },
  {
    path: '/features/',
    title: 'Features',
    description:
      'Capture and import conversations, organise them into projects, highlight decisions and ideas, keep a decision history, search everything, and export it all. Here is what YapShelf does today.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Features'),
  },
  {
    path: '/how-it-works/',
    title: 'How it works',
    description:
      'Where YapShelf keeps your conversations, how saving and importing work, how highlights stay attached to the right message, and how the MCP server reads your library without a network listener.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/HowItWorks'),
  },
  {
    path: '/mcp/',
    title: 'MCP server',
    description:
      'The YapShelf MCP server gives Claude Desktop, Claude Code, Cursor and other MCP clients read access to your saved conversations, projects and decisions, over stdio on your own machine.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Mcp'),
  },
  {
    path: '/privacy/',
    title: 'Privacy policy',
    description:
      'What YapShelf stores, where it stores it, and what leaves your device: by default, nothing. No account, no server, no telemetry.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Privacy'),
  },
  {
    path: '/open-source/',
    title: 'Open source',
    description: 'YapShelf is developed in the open. How the code is organised, how to build it, and how to contribute.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/OpenSource'),
  },
  {
    path: '/install/',
    title: 'Install',
    description:
      'Install the YapShelf browser extension from source in Chrome, or try the web workspace with demo data. A Chrome Web Store listing is coming soon.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Install'),
  },
  {
    path: '/changelog/',
    title: 'Changelog',
    description: 'What changed in each version of YapShelf, from the first YapShelf version, which grew out of Threadkeep.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Changelog'),
  },
  {
    path: '/contact/',
    title: 'Contact',
    description: 'Report a bug, ask a question or suggest an idea on GitHub. Security reports go privately to the maintainer.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Contact'),
  },
  {
    path: '/docs/',
    title: 'Documentation',
    navLabel: 'Overview',
    description: 'Guides to the YapShelf extension, projects, highlights, knowledge, the MCP server, and backups.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/DocsIndex'),
  },
  {
    path: '/docs/getting-started/',
    title: 'Getting started',
    navLabel: 'Getting started',
    description: 'Install YapShelf, save your first conversation, import your history and find it again, in about five minutes.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/GettingStarted'),
  },
  {
    path: '/docs/extension/',
    title: 'The browser extension',
    navLabel: 'Browser extension',
    description:
      'How the YapShelf extension saves the open ChatGPT or Claude conversation, clips a passage, imports exports, and which sites and permissions it uses.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/Extension'),
  },
  {
    path: '/docs/projects-and-highlights/',
    title: 'Projects and highlights',
    navLabel: 'Projects and highlights',
    description:
      'Group conversations into projects, keep a living project memory, and highlight the decisions, ideas, questions and notes inside them.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/ProjectsAndHighlights'),
  },
  {
    path: '/docs/knowledge/',
    title: 'Knowledge and decisions',
    navLabel: 'Knowledge and decisions',
    description:
      'Knowledge items, review states, decision history and how YapShelf avoids duplicates, explained from the data model.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/Knowledge'),
  },
  {
    path: '/docs/mcp/',
    title: 'Set up the MCP server',
    navLabel: 'MCP server',
    description: 'Connect Claude Desktop, Claude Code or Cursor to your YapShelf library through the local MCP server.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/McpDocs'),
  },
  {
    path: '/docs/backup-and-sync/',
    title: 'Backup, export and folder sync',
    navLabel: 'Backup and sync',
    description: 'Back up your library, export it as Markdown, restore it, and mirror it to a folder for the MCP server.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/BackupAndSync'),
  },
  {
    path: '/docs/faq/',
    title: 'Frequently asked questions',
    navLabel: 'FAQ',
    description: 'Short answers about privacy, supported AI services, the web workspace, MCP and what is still to come.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/Faq'),
  },
  {
    path: APP_PATH,
    title: 'Workspace',
    description: 'The YapShelf web workspace. Your library stays in this browser.',
    section: 'app',
    prerender: 'shell',
    noindex: true,
    load: () => import('../app/AppShell'),
  },
  {
    path: NOT_FOUND_PATH,
    title: 'Page not found',
    description: 'That page does not exist on the YapShelf site. Find your way from the home page or the documentation.',
    section: 'error',
    prerender: 'full',
    noindex: true,
    load: () => import('../pages/NotFound'),
  },
];

export const DOCS_ROUTES = ROUTES.filter((r) => r.section === 'docs');

/** Normalises a location pathname to a route path: adds the trailing slash, drops index.html. */
export function normalizePath(pathname: string): string {
  let p = pathname.replace(/\/index\.html$/, '/').replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/')) p = `${p}/`;
  return p;
}

/** Finds the route for a pathname. Anything under /app/ is the app; unknown paths are the 404 page. */
export function matchRoute(pathname: string): RouteDef {
  const path = normalizePath(pathname);
  if (path === APP_PATH || path.startsWith(APP_PATH)) return routeFor(APP_PATH);
  return ROUTES.find((r) => r.path === path) ?? routeFor(NOT_FOUND_PATH);
}

export function routeFor(path: string): RouteDef {
  const route = ROUTES.find((r) => r.path === path);
  if (!route) throw new Error(`No route for ${path}`);
  return route;
}

/** Output file for a route, relative to dist/. */
export function outputFileFor(route: RouteMeta): string {
  if (route.path === NOT_FOUND_PATH) return '404.html';
  return route.path === '/' ? 'index.html' : `${route.path.slice(1)}index.html`;
}

export function fullTitle(route: RouteMeta): string {
  return route.path === '/' ? `YapShelf — ${route.title}` : `${route.title} · YapShelf`;
}
