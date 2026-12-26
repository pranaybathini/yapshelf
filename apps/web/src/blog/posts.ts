/**
 * The posts on /blog/, newest first. To add one, write its text in content/<slug>.md and describe it here.
 * Its page, the blog list, the feed and the sitemap follow from this list. On /blog/ the posts are under their topic.
 */
export const TOPICS = [
  { id: 'start', name: 'Start here' },
  { id: 'keep', name: 'Save and keep' },
  { id: 'find', name: 'Find and look around' },
  { id: 'think', name: 'Write, decide and organise' },
  { id: 'apps', name: 'With your AI apps' },
] as const;

export interface Post {
  /** The address: /blog/<slug>/ */
  slug: string;
  title: string;
  /** For search engines and link previews, at most 160 characters. */
  description: string;
  /** One sentence for lists on this site. */
  summary: string;
  topic: (typeof TOPICS)[number]['id'];
  /** What its picture shows. The picture is made by scripts/covers.mjs. */
  cover: string;
  /** Year, month and day. */
  published: string;
  updated?: string;
}

export const POSTS: readonly Post[] = [
  {
    slug: 'second-brain-from-ai-chats',
    topic: 'start',
    title: 'A second brain without the setup',
    description: 'Why I built YapShelf, a free library for AI chats that connects them for you, keeps Markdown notes beside them and lets Claude or Codex read it all.',
    summary: 'I wanted my chats in a file that all my agents could use. This is how that became YapShelf.',
    cover: 'Saved chats as dots on a sphere, joined by lines where they belong together',
    published: '2026-12-27',
  },
  {
    slug: 'save-chatgpt-claude-gemini-chats',
    topic: 'keep',
    title: 'How to save ChatGPT, Claude and Gemini chats on your computer',
    description: 'Three ways to keep your AI chats on your own computer with YapShelf. Save the open chat, let new ones save themselves or import your whole history.',
    summary: 'One click, automatic saving or an export file and what each of them keeps.',
    cover: 'Lines from ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek, Copilot and export files to one library of chats on shelves',
    published: '2026-12-27',
  },
  {
    slug: 'give-claude-and-codex-a-memory',
    topic: 'apps',
    title: 'Give Claude and Codex a memory of your past chats',
    description: 'Connect Claude Desktop, Claude Code, Codex or Cursor to your saved AI chats through a local MCP server so a new chat can start from what you already know.',
    summary: 'Connect your library through MCP and a new chat starts from what you already worked out.',
    cover: 'A question to an AI app, the two lookups it makes in YapShelf and its answer',
    published: '2026-12-27',
  },
  {
    slug: 'search-all-your-ai-chats',
    topic: 'find',
    title: 'Search all your AI chats in one place',
    description: 'Find an old answer when you no longer know which AI app gave it. Search ChatGPT, Claude, Gemini and other chats together, by word or by meaning.',
    summary: 'For the answer you remember getting but not from which app.',
    cover: 'A search for storage in YapShelf that finds a chat and a note',
    published: '2026-12-27',
  },
  {
    slug: 'see-how-your-chats-connect',
    topic: 'find',
    title: 'See how your AI chats connect in a graph',
    description: 'YapShelf turns your saved AI chats into a graph. See which chats belong together, add your own links and export the result.',
    summary: 'A graph of what you talk about, with the links that you add yourself.',
    cover: 'One chat in the middle with lines to the six things that belong with it',
    published: '2026-12-27',
  },
  {
    slug: 'markdown-notes-next-to-ai-chats',
    topic: 'think',
    title: 'Keep Markdown notes and diagrams next to your AI chats',
    description: 'Write notes in Markdown and draw Excalidraw diagrams beside your saved AI chats, link them with two brackets and let your AI apps read them.',
    summary: 'Where to write down what you think about an answer and how to link the two.',
    cover: 'A Markdown note in YapShelf with links to chats and a to-do list',
    published: '2026-12-27',
  },
  {
    slug: 'how-yapshelf-works',
    topic: 'start',
    title: 'How YapShelf works and where your chats go',
    description: 'Where YapShelf keeps your AI chats, what it reads when you save one, how it finds connections and how an AI app looks things up without a server.',
    summary: 'Follow one chat from the page where you had it to the AI app that looks it up later.',
    cover: 'The way of a library from the browser to a folder and the MCP connector, with a line around your computer',
    published: '2026-12-27',
  },
  {
    slug: 'second-brain-chrome-extension',
    topic: 'start',
    title: 'The easiest second brain is a Chrome extension',
    description: 'A notes app waits for you to fill it. YapShelf is a free Chrome extension that saves your AI chats as you have them and connects them for you.',
    summary: 'A notes app waits for you to fill it. An extension is already there when you chat.',
    cover: 'The YapShelf window in Chrome after it saved the chat that is open',
    published: '2026-12-27',
  },
  {
    slug: 'obsidian-alternative-chrome-extension',
    topic: 'start',
    title: 'An Obsidian alternative for AI chats, right in Chrome',
    description: 'Looking for an Obsidian alternative? YapShelf is a free Chrome extension that saves your AI chats, connects them in a graph and keeps your notes beside them.',
    summary: 'A second brain that starts from your chats and not from an empty vault.',
    cover: 'The graph of a library in YapShelf with a Markdown note in front of it',
    published: '2026-12-27',
  },
  {
    slug: 'move-a-project-to-another-ai',
    topic: 'apps',
    title: 'Move a project from one AI app to another',
    description: 'Start in ChatGPT and go on in Claude without explaining everything again. Collect the chats of a project, keep its decisions and hand them over.',
    summary: 'Take the goal, the decisions and the open questions with you.',
    cover: 'A decision that stands and the one it replaced, between ChatGPT and Claude',
    published: '2026-12-27',
  },
  {
    slug: 'read-your-chatgpt-export',
    topic: 'keep',
    title: 'What to do with your ChatGPT export file',
    description: 'You asked ChatGPT for your data and got a .zip. Turn it into a library you can search, sort and connect, without uploading it anywhere.',
    summary: 'That .zip in your downloads holds every chat you have had. This is how to read it.',
    cover: 'The graph a ChatGPT export turns into, with chats in the colours of their topics',
    published: '2026-12-27',
  },
  {
    slug: 'back-up-ai-chats',
    topic: 'keep',
    title: 'Back up your AI chats and keep two computers in step',
    description: 'Keep a copy of your AI chats outside the browser, bring the library back after a reinstall and share it between two computers with a passphrase.',
    summary: 'The first setting to look at, how to bring everything back and how to use two computers.',
    cover: 'Two computers that share a locked copy through a folder of a cloud drive',
    published: '2026-12-27',
  },
  {
    slug: 'export-ai-chats-to-markdown',
    topic: 'keep',
    title: 'Export AI chats to Markdown, PDF or Word',
    description: 'Take ChatGPT, Claude and Gemini chats out as Markdown, PDF, Word, HTML or CSV, one by one, all at once or as a folder of linked notes.',
    summary: 'One chat for a colleague or the whole library as a folder of linked notes.',
    cover: 'The Export page of YapShelf with its formats',
    published: '2026-12-27',
  },
  {
    slug: 'ask-your-own-ai-chats',
    topic: 'apps',
    title: 'Ask your own AI chats a question, offline',
    description: 'Ask a question in plain words and get the passages from your saved AI chats that answer it, on your own computer and with a link to each source.',
    summary: 'For when you have a question and not a word to search for.',
    cover: 'A question to the library with the passages that answer it',
    published: '2026-12-27',
  },
  {
    slug: 'what-do-you-talk-to-ai-about',
    topic: 'find',
    title: 'What do you talk to AI about?',
    description: 'See the words, topics and busy weeks in your saved AI chats as a word cloud, a timeline and a calendar, counted on your own computer.',
    summary: 'Your words as a cloud, your weeks as bars and what you had forgotten you asked.',
    cover: 'The words of a library as a cloud, in blue where you say them more and orange where the AI does',
    published: '2026-12-27',
  },
  {
    slug: 'ai-chats-as-art',
    topic: 'find',
    title: 'Turn your AI chats into a picture or a video',
    description: 'Arrange your saved AI chats into a heart, a word or your own drawing, watch your second brain grow and save it as a picture or an MP4 video.',
    summary: 'A heart, your name or a drawing of your own, made of the chats you had.',
    cover: 'A heart made of chats, in the colours of their topics',
    published: '2026-12-27',
  },
  {
    slug: 'decisions-from-ai-chats',
    topic: 'think',
    title: 'Keep the decisions you make in AI chats',
    description: 'Mark a decision while you read an AI chat, keep its history when you change your mind and give your next AI chat the plan that still stands.',
    summary: 'Mark what you settled and see later when you changed your mind and why.',
    cover: 'A decision with its history and the chat it came from',
    published: '2026-12-27',
  },
  {
    slug: 'organise-ai-chats',
    topic: 'think',
    title: 'Organise hundreds of AI chats without filing each one',
    description: 'Let YapShelf group your AI chats into projects, use folders that fill themselves and ask Claude or Codex to tag and link the rest.',
    summary: 'Groups that are found for you, folders that fill themselves and an AI app for the rest.',
    cover: 'The projects of a library, each with the number of chats in it',
    published: '2026-12-27',
  },
  {
    slug: 'compare-ai-answers',
    topic: 'think',
    title: 'Compare ChatGPT and Claude answers side by side',
    description: 'Put two answers from ChatGPT, Claude, Gemini or another AI app next to each other, keep the parts you agree with and note which one you followed.',
    summary: 'Two answers next to each other and a place to write down which one you followed.',
    cover: 'Two answers from different AI apps next to each other',
    published: '2026-12-27',
  },
  {
    slug: 'prompt-library-for-every-ai',
    topic: 'apps',
    title: 'One prompt library for every AI app you use',
    description: 'Save a prompt that worked, put blanks in it and insert it on ChatGPT, Claude, Gemini and four more sites by typing a slash.',
    summary: 'Save what worked, leave blanks for what changes and type a slash to use it.',
    cover: 'A prompt with two blanks to fill in and a preview below',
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
