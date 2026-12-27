import type { ComponentType } from 'react';
import { postPath, POSTS, type Post } from '../blog/posts';

export type Section = 'site' | 'docs' | 'blog' | 'app' | 'error';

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
  /** The post this page shows. */
  post?: Post;
}

export interface RouteDef extends RouteMeta {
  load: () => Promise<{ default: ComponentType }>;
}

export const NOT_FOUND_PATH = '/404/';
export const APP_PATH = '/app/';
export const BLOG_PATH = '/blog/';

export const ROUTES: readonly RouteDef[] = [
  {
    path: '/',
    title: 'A second brain from your ChatGPT, Claude and Gemini chats',
    description:
      'A free Chrome extension that saves your chats from ChatGPT, Claude, Gemini and more, shows how they connect and lets any AI app use them.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Home'),
  },
  {
    path: '/features/',
    title: 'Features',
    description:
      'Save and import AI chats, see how they connect in a graph, write notes and draw diagrams, keep decisions, search everything and hand it to any AI app.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Features'),
  },
  {
    path: '/mcp/',
    title: 'MCP server',
    description:
      'The YapShelf MCP server lets Claude, Codex, Cursor and other apps search your saved chats and notes, follow the links between them and tag, file and link for you, on your own computer.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Mcp'),
  },
  {
    path: '/privacy/',
    title: 'Privacy policy',
    description:
      'What YapShelf stores, where it stores it and what leaves your device: by default, nothing. No account, no server, no telemetry.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Privacy'),
  },
  {
    path: '/terms/',
    title: 'Terms',
    description: 'What you can expect from YapShelf and what it expects from you: free software under the GPL 3.0, your own data and no warranty.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Terms'),
  },
  {
    path: '/security/',
    title: 'Security',
    description: 'How YapShelf protects your library, what it cannot protect it from and how to report a security problem privately.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Security'),
  },
  {
    path: '/open-source/',
    title: 'Open source',
    description: 'YapShelf is developed in the open. How the code is organised, how to build it and how to contribute.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/OpenSource'),
  },
  {
    path: '/install/',
    title: 'Install',
    description:
      'Add YapShelf to Chrome from the Chrome Web Store, save your first chat and connect your AI apps. You can also try it in the browser or build it from source.',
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
    path: '/support/',
    title: 'Support',
    description: 'YapShelf is free and open source. Help keep it going, get help when something does not work or send an idea.',
    section: 'site',
    prerender: 'full',
    load: () => import('../pages/Support'),
  },
  {
    path: '/docs/',
    title: 'Documentation',
    navLabel: 'Overview',
    description: 'Guides to the YapShelf extension, notes and diagrams, the graph, projects, highlights, knowledge, the MCP server and backups.',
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
      'How the YapShelf extension saves the open chat on ChatGPT, Claude, Gemini and four more sites, clips a passage, imports exports and which sites and permissions it uses.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/Extension'),
  },
  {
    path: '/docs/projects-and-highlights/',
    title: 'Projects and highlights',
    navLabel: 'Projects and highlights',
    description:
      'Group conversations into projects, keep a living project memory and highlight the decisions, ideas, questions and notes inside them.',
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
    path: '/docs/notes-and-diagrams/',
    title: 'Notes and diagrams',
    navLabel: 'Notes and diagrams',
    description: 'Write notes and draw diagrams next to your saved chats and link them to a chat only when it helps.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/NotesAndDiagrams'),
  },
  {
    path: '/docs/graph-and-words/',
    title: 'The graph and your words',
    navLabel: 'Graph and words',
    description: 'Read the graph of your chats, add links and groups of your own, turn it into a picture or a video and see which words you use most.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/GraphAndWords'),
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
    description: 'Keep a copy of your library in a folder, bring it back after a reinstall, export it as Markdown and lock copies with a passphrase.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/BackupAndSync'),
  },
  {
    path: '/docs/faq/',
    title: 'Frequently asked questions',
    navLabel: 'FAQ',
    description: 'Short answers about privacy, supported AI apps, notes, backups, several computers and MCP.',
    section: 'docs',
    prerender: 'full',
    load: () => import('../pages/docs/Faq'),
  },
  {
    path: BLOG_PATH,
    title: 'Blog',
    description: 'Guides to saving, searching and connecting your AI chats, writing notes beside them and letting Claude, Codex and other AI apps use them.',
    section: 'blog',
    prerender: 'full',
    load: () => import('../pages/Blog'),
  },
  ...POSTS.map(
    (post): RouteDef => ({
      path: postPath(post.slug),
      title: post.title,
      description: post.description,
      section: 'blog',
      prerender: 'full',
      post,
      load: async () => (await import('../blog/post-page')).loadPost(post),
    }),
  ),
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

/** The name of the picture that a post or a guide has. Other pages share the one of the site. */
export function coverName(route: RouteMeta): string | undefined {
  if (route.post) return route.post.slug;
  const guide = /^\/docs\/([\w-]+)\/$/.exec(route.path)?.[1];
  return guide && `docs-${guide}`;
}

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
