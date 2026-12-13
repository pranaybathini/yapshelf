# YapShelf architecture

YapShelf is local-first. Your library lives in your browser; nothing leaves it unless you
export it or turn on folder sync for MCP.

```
apps/
  extension/   WXT MV3 extension: capture, popup, highlights, hosts the workspace
  web/         Vite + React: marketing site, docs pages, and the workspace in demo/local mode
  mcp/         Node MCP server (stdio) that reads the library mirror and writes an inbox
packages/
  core/        Domain model, storage (Dexie), import/export, search, context, knowledge
  ui/          Design tokens and React primitives
  workspace/   The workspace UI, rendered by both the extension and the web app
```

## Source of truth

- **Extension IndexedDB** (database `threadkeep`, Dexie v2) is the source of truth in local mode.
- **Web app** keeps its own IndexedDB (`yapshelf-web`). It is for trying YapShelf with demo
  data, an export or a backup file; it cannot read the extension's database (browsers isolate
  origins).
- **MCP** reads `yapshelf-library.json`, which folder sync writes to a folder the user picks
  (File System Access API, no new manifest permission). Folder sync lives in
  `packages/workspace/src/sync` and runs in both hosts, so the extension *or* the web app can
  write the MCP folder (each writes its own library; point them at different folders). MCP
  writes go to `yapshelf-inbox.json` and are applied by whichever host syncs that folder, as
  *suggested* items. See `packages/core/src/inbox.ts` and [contracts.md](contracts.md).
  No local HTTP server, no native messaging host, no network listener.

## Data model (v2)

See `packages/core/src/model.ts` and `docs/architecture/data-model.md`.

- `conversations`: unchanged from v1.
- `projects` + `projectConversations` (many-to-many).
- `items`: knowledge items. Highlights are items with `origin: 'highlight'` and an `anchor`
  (message id, quote, quote hash, source status). Decisions form a history through
  `supersedes` / `supersededBy`; nothing is overwritten.
- `memoryRevisions`: every version of a project's memory, with its author.
- `activity`: a short log for the Home view and for auditing MCP writes.

Anchors are re-resolved after every re-save or re-import: message id, then exact quote,
then normalized quote. If none matches, the item is kept and marked `unavailable`.

## Shared logic

All business logic is in `@yapshelf/core` as pure functions over `LibrarySnapshot` /
`LibraryView` (search, context packages, extraction, decisions) or as `Repository` methods
(writes). The extension, web app and MCP server never duplicate it.

## Modes and privacy

| Mode | Where data is | What leaves the device |
| --- | --- | --- |
| Local (default) | Browser IndexedDB | Nothing |
| Folder sync for MCP | Browser + a folder you choose | Nothing over the network; local AI clients you configure can read the folder through the MCP server (and send what they read to their own model provider) |
| AI extraction with a provider | Not wired | The extractor exists in core (`createLlmExtractor`) but no host configures a provider; see `docs/roadmap.md` |
| Cloud sync | Not built | Planned for later; see `docs/roadmap.md` |
