# Changelog

All notable changes are listed here. Versions follow [Semantic Versioning](https://semver.org/);
before 1.0, a minor version can change behaviour.

## 0.1.0 (Unreleased) — YapShelf

This version is still in development. YapShelf grew out of an earlier private project called Threadkeep, which
was never released; it is listed at the end for the record. This version turns an archive of chats
into a memory you can work from.

### Added

- **Monorepo**: `packages/core`, `packages/ui`, `packages/workspace`, `apps/extension`,
  `apps/web`, `apps/mcp` (pnpm workspace).
- **Projects**: group conversations from any provider; one conversation can be in several
  projects. Archive and restore; deleting a project never deletes its conversations, and keeps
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
- **Design system** (`@yapshelf/ui`): tokens checked for WCAG AA contrast in both themes, and a
  Markdown renderer that never parses raw HTML or loads remote images.

### Added (since the first development builds)

- **Pictures are kept with a chat.** When you save, the page downloads the chat's pictures from
  its own site (chatgpt.com, claude.ai, images.openai.com) with your session and stores them on
  your device (data model 6, `images` table; at most 10 MB each, 30 MB and 200 per save). The
  reader shows them from your device and still never loads a remote link. No new permission.
- **A safety copy before a storage upgrade.** The upgrade to data model 6 cannot be undone, so the
  library as it was is saved as a backup file first, and Home offers it for download.
- Long chats load completely: the page is scrolled up while older turns arrive, waiting up to
  3 seconds for each batch, and ChatGPT's turn numbers tell when the start was reached.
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

- **New look, new navigation** (see `docs/design.md`). Cool paper, one blue accent, Fraunces for
  titles and Figtree for the interface, with a coloured spine for each source. The sidebar is
  grouped (Home, Library, Projects; Understand: Knowledge, Graph, Insights; Reuse: Prompts,
  Export) and folds to a rail while you read. Search is one launcher (`⌘K` or `/`) that also runs
  the full-text search. "All conversations" is now Library and "Highlights" is Knowledge. On a
  phone the navigation is a top bar with a Menu sheet. The popup and the website use the same
  tokens and fonts.
- Renamed from Threadkeep to YapShelf. The IndexedDB database keeps the name `threadkeep`, so
  existing libraries are kept; version 2 adds new tables and leaves `conversations` unchanged.
- New permission: `storage`, for two local settings (last backup time and the inline Highlight
  button preference). Still no host permissions.
- The library page is now the shared workspace (Home, Conversations, Projects, Knowledge,
  Search, Connections, Settings). Old library addresses open the matching workspace page.

### Not included yet

- Automatic extraction: the rules extractor and a provider-agnostic language-model extractor
  exist in `@yapshelf/core`, but no screen runs them and no provider is configured anywhere.
- Gemini, cloud sync, an HTTP transport for MCP, a Chrome Web Store listing and Firefox. See
  [docs/roadmap.md](docs/roadmap.md).

## Before the rename — Threadkeep (never published)

- Save the open ChatGPT or Claude conversation from the popup or with Alt+Shift+S.
- Import official ChatGPT and Claude data exports, and Threadkeep backups.
- Save a selected passage as a clip from the right-click menu.
- Library with full-text search, provider and clip filters, and a reader.
- Export one conversation as Markdown, or everything as a zip of Markdown plus a JSON backup.
