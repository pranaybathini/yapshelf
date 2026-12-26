/**
 * The posts on /blog/, newest first. To add one, write its text in content/<slug>.md and describe it here.
 * Its page, the blog list, the feed and the sitemap follow from this list.
 */
export interface Post {
  /** The address: /blog/<slug>/ */
  slug: string;
  title: string;
  /** For search engines and link previews, at most 160 characters. */
  description: string;
  /** One sentence for lists on this site. */
  summary: string;
  /** What its picture shows. The picture is made by scripts/covers.mjs. */
  cover: string;
  /** Year, month and day. */
  published: string;
  updated?: string;
}

export const POSTS: readonly Post[] = [
  {
    slug: 'second-brain-from-ai-chats',
    title: 'A second brain without the setup',
    description: 'Why I built YapShelf, a free library for AI chats that connects them for you, keeps Markdown notes beside them and lets Claude or Codex read it all.',
    summary: 'I wanted my chats in a file that all my agents could use. This is how that became YapShelf.',
    cover: 'Saved chats as dots on a sphere, joined by lines where they belong together',
    published: '2026-12-27',
  },
  {
    slug: 'save-chatgpt-claude-gemini-chats',
    title: 'How to save ChatGPT, Claude and Gemini chats on your computer',
    description: 'Three ways to keep your AI chats on your own computer with YapShelf. Save the open chat, let new ones save themselves or import your whole history.',
    summary: 'One click, automatic saving or an export file and what each of them keeps.',
    cover: 'Lines from ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek, Copilot and export files to one library of chats on shelves',
    published: '2026-12-27',
  },
  {
    slug: 'give-claude-and-codex-a-memory',
    title: 'Give Claude and Codex a memory of your past chats',
    description: 'Connect Claude Desktop, Claude Code, Codex or Cursor to your saved AI chats through a local MCP server so a new chat can start from what you already know.',
    summary: 'Connect your library through MCP and a new chat starts from what you already worked out.',
    cover: 'A question to an AI app, the two lookups it makes in YapShelf and its answer',
    published: '2026-12-27',
  },
  {
    slug: 'search-all-your-ai-chats',
    title: 'Search all your AI chats in one place',
    description: 'Find an old answer when you no longer know which AI app gave it. Search ChatGPT, Claude, Gemini and other chats together, by word or by meaning.',
    summary: 'For the answer you remember getting but not from which app.',
    cover: 'A search for storage in YapShelf that finds a chat and a note',
    published: '2026-12-27',
  },
  {
    slug: 'see-how-your-chats-connect',
    title: 'See how your AI chats connect in a graph',
    description: 'YapShelf turns your saved AI chats into a graph. See which chats belong together, add your own links and export the result.',
    summary: 'A graph of what you talk about, with the links that you add yourself.',
    cover: 'One chat in the middle with lines to the six things that belong with it',
    published: '2026-12-27',
  },
  {
    slug: 'markdown-notes-next-to-ai-chats',
    title: 'Keep Markdown notes and diagrams next to your AI chats',
    description: 'Write notes in Markdown and draw Excalidraw diagrams beside your saved AI chats, link them with two brackets and let your AI apps read them.',
    summary: 'Where to write down what you think about an answer and how to link the two.',
    cover: 'A Markdown note in YapShelf with links to chats and a to-do list',
    published: '2026-12-27',
  },
  {
    slug: 'how-yapshelf-works',
    title: 'How YapShelf works and where your chats go',
    description: 'Where YapShelf keeps your AI chats, what it reads when you save one, how it finds connections and how an AI app looks things up without a server.',
    summary: 'Follow one chat from the page where you had it to the AI app that looks it up later.',
    cover: 'The way of a library from the browser to a folder and the MCP connector, with a line around your computer',
    published: '2026-12-27',
  },
  {
    slug: 'second-brain-chrome-extension',
    title: 'The easiest second brain is a Chrome extension',
    description: 'A notes app waits for you to fill it. YapShelf is a free Chrome extension that saves your AI chats as you have them and connects them for you.',
    summary: 'A notes app waits for you to fill it. An extension is already there when you chat.',
    cover: 'The YapShelf window in Chrome after it saved the chat that is open',
    published: '2026-12-27',
  },
  {
    slug: 'obsidian-alternative-chrome-extension',
    title: 'An Obsidian alternative for AI chats, right in Chrome',
    description: 'Looking for an Obsidian alternative? YapShelf is a free Chrome extension that saves your AI chats, connects them in a graph and keeps your notes beside them.',
    summary: 'A second brain that starts from your chats and not from an empty vault.',
    cover: 'The graph of a library in YapShelf with a Markdown note in front of it',
    published: '2026-12-27',
  },
  {
    slug: 'move-a-project-to-another-ai',
    title: 'Move a project from one AI app to another',
    description: 'Start in ChatGPT and go on in Claude without explaining everything again. Collect the chats of a project, keep its decisions and hand them over.',
    summary: 'Take the goal, the decisions and the open questions with you.',
    cover: 'A decision that stands and the one it replaced, between ChatGPT and Claude',
    published: '2026-12-27',
  },
];

/** The picture of a post or a guide, 1200 by 630. The JPEG is for link previews and the small one for lists. */
export const coverOf = (name: string) => ({ jpeg: `/covers/${name}.jpg`, large: `/covers/${name}.webp`, small: `/covers/${name}-small.webp` });

export const postPath = (slug: string) => `/blog/${slug}/`;

export function postAt(path: string): Post {
  const post = POSTS.find((p) => postPath(p.slug) === path);
  if (!post) throw new Error(`No post at ${path}`);
  return post;
}

/** A day in words. The same on the server and in every browser. */
export function dayInWords(day: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}
