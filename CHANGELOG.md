# Changelog

All notable changes are listed here. Versions follow [Semantic Versioning](https://semver.org/);
before 1.0, a minor version can change behaviour.

## 0.1.0 — YapShelf

The first version. YapShelf grew out of an earlier private project called Threadkeep, which
was never released; it is listed at the end for the record. This version turns an archive of chats
into a memory you can work from.

### Added

- YapShelf is in the Chrome Web Store. The website and the README send you there to add it.
- Saving, automatic saving, highlights and the `/` menu work on the Copilot pages you get when you are signed in
  (`copilot.com/chat/conversation/…`), with the pictures Copilot makes.
- Links to support, GitHub and the blog in the popup, at the bottom of the sidebar and in Settings.
- The website shows the YapShelf icon in browser tabs and search results, with a `favicon.ico` for the places that need one.
- The website has a blog with twenty posts that show what each part of YapShelf is for.
- **Notes** page: a full-size editor that saves as you write, with links to chats, notes and diagrams. Type `[[` to
  add one. The notes about a chat are listed beside it.
- **Diagrams** page: an Excalidraw board that works offline. Diagrams are saved as you draw, are in your backups, open
  and save `.excalidraw` files and can start from Mermaid text.
- A tour of the app when you open a new library and again from **Settings → Show me around**.
- **Settings → Backup folder** is asked for first, says where the folder is and opens it.
- The words page in Insights also shows the words as a graph of what goes together, over time and as a list.
- AI apps can ask what is in your library, list the chats of a period, read a note in full and the words in a diagram
  and limit a search to a period.
- The connector for AI apps is one file to download. In Claude Desktop you open it and choose your folder.
- **AI apps follow connections.** `get_connections` says what a chat, note, decision, diagram or project is linked to and
  why, what is one step further and which chats are close in wording. Reading or searching lists the connected things with
  the result and the overview has the topics of the graph.
- **AI apps can tidy up for you.** Ask to link two chats, tag, group, star or file many at once, draw a diagram or keep a
  prompt. It shows within seconds and **Connections** lists each step with an **Undo**. No AI app can delete, archive or
  change your words and the notes and decisions it writes still wait for your review.
- **Automatic saving works on Gemini, Grok, Perplexity, DeepSeek and Copilot too.** A reply that was still being written is
  completed, words that come up twice stay in order and a picture is kept once even if the site gives it a new address on every visit.
- A diagram that is wider than the board is shown whole when you open it.
- A note you have opens as a page to read. Click in the text to write and tick a to-do where it stands.
- Notes and diagrams stand on their own. A link to a chat is there for when it helps.
- **Encrypted copies** is two clear choices: one file or a folder that is kept up to date every day or with another computer.
- Names on the graph are shown in full or not at all, never across a dot and a topic with a project in it has that project's name.
- The sample library has 28 chats from all seven sites, with notes, diagrams, links, a group, tags and prompts.

- Experimental manual chat capture on Grok, DeepSeek, Perplexity and Microsoft Copilot.
- Clickable word cloud in Insights and a page of its own for it (**Expand** or **Insights → Words**). It
  has room for hundreds of words, colours the ones you say more and the ones the AI says more and can be
  narrowed by side, app, time or part of a word. Choose a word for its chats, its timeline and the words it goes
  with. Hide words you do not care about, sort them all as a list or export the cloud as PNG, SVG or CSV.
- **Your library survives removing the extension.** Browsers erase an extension's storage when it is removed. With a folder
  chosen under **Backup folder**, your chats, projects, highlights, prompts, branches and pictures are copied there, also when
  a chat is saved while the library is closed. After a reinstall, **Bring back my library** takes them from the same folder.
- Home says when the library has no copy outside the browser or when the copy has stopped updating.
- **Export everything** has your pictures in it and importing the .zip puts them back.
- The `unlimitedStorage` permission so the browser does not clear the library when the disk runs low.
- A graph of the whole library that settles by itself and follows when you drag a dot. Select a chat and everything it is
  not linked to turns grey. It is also a timeline with a row per topic and a heatmap of topics per month or per app.
- Links and groups of your own on the graph. They are saved with the library and in backups and automatic topics never
  change them.
- Pictures made of your chats: seven shapes from a sphere to a heart, a word you type or anything you draw. They are saved without names unless you
  ask for them.
- **Shapes → Draw your own** opens a whole window to draw on, with a pen, text, lines, arrows, rectangles, diamonds and
  ellipses that you can move, resize, erase and undo. **Rearrange my chats** turns the drawing into your chats and you can
  go back and change it. What you drew stays visible under the dots so a name can be read with only a few chats.
- **Export** on the graph, the Studio timeline and the charts in Insights. Pictures as PNG or SVG, diagrams you can edit
  in draw.io, Excalidraw, Obsidian Canvas or Mermaid and data as GraphML, CSV or JSON. Export everything or only what is
  selected, with one box per chat or per topic.
- The history that **Play** shows can be saved as an MP4 video, also as a timeline, as a shape or for one topic. It is
  made on your device and has no sound.
- "Worth a look" beside the graph: topics that grow or went quiet, a chat that ties topics together, the same subject in
  two apps, questions without an answer and chats linked to nothing.
- A chart above the Studio timeline, per week, month or year or as a calendar of days. Pick a part of it to see only that.
- Saving a chat again adds its new messages and keeps the saved ones. "Always replace with incoming copy" is off by default.
- Importing an export after saving some of its chats from their pages no longer sends those chats to Recovery because a list
  or a table is written differently. Only a change in the words asks for a review.
- Saving a to-do list from a page keeps which tasks are done, also when each task is its own paragraph.
- The Connections page and the guides have the command for Codex.
- Copilot chats can also be saved from copilot.com.
- The Connections page copies its setup commands and every page has the same title style.
- Search shows the closest matches and says so, when nothing has every word. The MCP server does the same.

- Project memory drafts, decision conflict review, batch suggestions, tag suggestions,
  linked search answers and optional summaries with a browser model.
- Experimental Gemini capture, opt-in automatic saving on every supported site that adds new
  messages with their pictures and keeps the saved ones, encrypted downloads, project briefs, daily safety copies
  and paired folder updates.

- **Monorepo**: `packages/core`, `packages/ui`, `packages/workspace`, `apps/extension`,
  `apps/web`, `apps/mcp` (pnpm workspace).
- **Projects**: group conversations from any provider; one conversation can be in several
  projects. Archive and restore; deleting a project never deletes its conversations and keeps
  its knowledge unless you choose otherwise.
- **Highlights**: right-click a selection or a whole message on ChatGPT or Claude and save it as
  a decision, idea, question or note; or use the inline Highlight button or the
  `highlight-selection` command (no default key). Highlights are anchored to their message and
  re-anchored after a re-save or re-import; if the source disappears the item is kept and marked
  unavailable.
- **Jump to message** from a highlight, in the library and on the live site
  (`#yapshelf-msg=<id>`).
- **Knowledge items** in eight types (decision, idea, question, note, learning, solution, task,
  reference) with provenance and review states (suggested, approved, rejected).
- **Decision history**: replacing a decision links both items; nothing is overwritten.
- **Project memory** in Markdown with every revision kept and restorable.
- **Search** across conversations, individual messages and knowledge items, with project,
  provider and type filters.
- **Context packages**: a Markdown brief of a project (memory, current decisions, open
  questions, excerpts or full transcripts, sources) under a size limit; copy or download.
- **Backups v2** (`yapshelf-backup`, version 2): conversations plus projects, knowledge and
  memory revisions. Threadkeep v1 backups still import.
- **Backup reminder** in the popup once there are 20 or more chats and no backup or folder sync
  in the last 14 days.
- **Partial-capture warning**: a save reports when the page did not show every message or a
  part had no readable text.
- **Folder sync** (File System Access API) writes `yapshelf-library.json` to a folder you choose
  and applies `yapshelf-inbox.json` entries as suggested items. Works in the extension and the
  web workspace in Chromium browsers.
- **MCP server** (`yapshelf-mcp`, stdio only): six read tools, four write tools that only
  suggest, resources and prompts; read-only mode; atomic inbox writes; audit log without
  content; symbolic-link checks; 200 MB library and 8 MB inbox limits.
- **Web workspace** at `/app`: the same workspace with demo data or an imported export or
  backup, in its own browser database.
- **Website** with user docs, privacy policy, changelog and install guide; strict content
  security policy and no third-party requests.
- **Design system** (`@yapshelf/ui`): tokens checked for WCAG AA contrast in both themes and a
  Markdown renderer that never parses raw HTML or loads remote images.

### Added (since the first development builds)

- **Pictures are kept with a chat.** When you save, the page downloads the chat's pictures from
  its own site (chatgpt.com, claude.ai, images.openai.com) with your session and stores them on
  your device (data model 6, `images` table; at most 10 MB each, 30 MB and 200 per save). The
  reader shows them from your device and still never loads a remote link. No new permission.
- **Pictures ChatGPT made are saved.** An answer that is only a picture was left out of the saved
  chat and automatic saving skipped it. Automatic saves now store pictures too and add them to
  chats that were saved without them.
- **Load pictures** on a saved chat downloads the pictures an answer took from the web, after the
  browser asks for access. The site icons ChatGPT shows beside its sources are no longer saved.
- **The save shortcut says what happened** in a short note on the page and the popup shows when
  the open chat is already saved.
- MCP prompts accept a project's name as well as its id and the Connections page shows a setup
  command that works before the server is on npm.
- **A safety copy before a storage upgrade.** The upgrade to data model 6 cannot be undone so the
  library as it was is saved as a backup file first and Home offers it for download.
- Long chats load completely: the page is scrolled up while older turns arrive, waiting up to
  3 seconds for each batch and ChatGPT's turn numbers tell when the start was reached.
- Code blocks from editors that draw each line separately keep every line.
- Markdown and text imports no longer split a reply at lines that merely look like a speaker
  (`Q:`, `A:`, `Answer:`); a chat written entirely as Q:/A: still reads.
- **Page changes are caught and survivable.** A saved copy is compared with the text the page
  shows and flagged when much is missing; if a site renames its markup the chat is read from its
  screen-reader labels and marked as an approximate copy; a failed save offers saving the
  selection, importing the data export and copying a structure-only page layout report; and
  `pnpm canary` checks both live sites by hand. No new permission or network call.
- Phone layout: the conversation filters no longer widen the page.

### Changed

- **A new website.** It opens with the sample library on a laptop that you can try right there. Choose a chat in the graph
  and what belongs with it comes around it or show all of them on a sphere you can turn. The notes beside it can be read,
  ticked and written in. The MCP page plays a question step by step and shows what leaves your computer. There is a light,
  paper and dark look, a [blog](https://yapshelf.pranaybathini.com/blog/) with a feed, guides and posts with pictures, a
  support page and pages for the terms and security. The look you choose is also the one the web workspace opens in.
- A page now opens at its top. It kept the scroll position of the page before it. Back returns to where you were.
- **New look, new navigation** (see `packages/ui/README.md`). Cool paper, one blue accent, Fraunces for
  titles and Figtree for the interface, with a coloured spine for each source. The sidebar is
  grouped (Home, Library, Projects; Understand: Knowledge, Graph, Insights; Reuse: Prompts,
  Export) and folds to a rail while you read. Search is one launcher (`⌘K` or `/`) that also runs
  the full-text search. "All conversations" is now Library and "Highlights" is Knowledge. On a
  phone the navigation is a top bar with a Menu sheet. The popup and the website use the same
  tokens and fonts.
- Renamed from Threadkeep to YapShelf. The IndexedDB database keeps the name `threadkeep` so
  existing libraries are kept; version 2 adds new tables and leaves `conversations` unchanged.
- New permission: `storage`, for two local settings (last backup time and the inline Highlight
  button preference). Still no host permissions.
- The library page is now the shared workspace (Home, Conversations, Projects, Knowledge,
  Search, Connections, Settings). Old library addresses open the matching workspace page.

### Not included yet

- Cloud sync, an HTTP transport for MCP and Firefox. See
  [docs/roadmap.md](docs/roadmap.md).

## Before the rename — Threadkeep (never published)

- Save the open ChatGPT or Claude conversation from the popup or with Alt+Shift+S.
- Import official ChatGPT and Claude data exports and Threadkeep backups.
- Save a selected passage as a clip from the right-click menu.
- Library with full-text search, provider and clip filters and a reader.
- Export one conversation as Markdown or everything as a zip of Markdown plus a JSON backup.
