---
name: yapshelf-architecture
description: Use before changing or explaining how YapShelf is structured - where code belongs (core, ui, workspace, extension, web, mcp), the data model and Dexie migrations, the WorkspaceBackend and inbox contracts, folder sync, or how data flows from chat pages to the MCP server.
---

# YapShelf architecture

## Read first

1. `docs/architecture/overview.md` — packages, sources of truth, privacy modes.
2. `docs/architecture/data-model.md` — tables, migration, items, anchors, backups, inbox.
3. `docs/architecture/contracts.md` — shapes shared between packages (binding).
4. `docs/architecture/agent-ownership.md` — who may edit what.

## Where code goes

| Change | Put it in |
| --- | --- |
| Domain types, validation, storage, import/export, merge | `packages/core/src/{model,schema,db,merge}.ts`, `import/` (lead-owned) |
| Search, context packages, decisions, memory drafts, extraction | `packages/core/src/{search,context}.ts`, `knowledge/` |
| Shared React components and tokens | `packages/ui` |
| Workspace screens, folder sync | `packages/workspace/src/{views,components,data,sync}` |
| Anything that needs `chrome.*`, page DOM or the popup | `apps/extension/src` |
| Website pages, the `/app` host | `apps/web/src/{pages,app}` |
| MCP tools, resources, prompts, file access | `apps/mcp/src` |

Business logic is written once in `@yapshelf/core` as pure functions over `LibrarySnapshot` /
`LibraryView`, or as `Repository` methods. Hosts reach the workspace only through
`WorkspaceBackend` (`packages/workspace/src/backend.ts`); the workspace never imports `chrome.*`.

## Data flow

```
chat page → content script (adapters) → background worker (validates) → Repository → IndexedDB
import file → Web Worker (importFromBytes) → Repository.save / mergeExtras
IndexedDB → FolderSync → yapshelf-library.json → yapshelf-mcp (stdio) → AI client
AI client → yapshelf-mcp → yapshelf-inbox.json → FolderSync → applyInbox → suggested items
```

## Invariants to keep

- Database name stays `threadkeep` (extension). Never edit `version(1)` or `version(2)` in
  `packages/core/src/db.ts`; add `version(n+1)` with an upgrade and a test in
  `packages/core/tests/unit/repository-v2.test.ts` (or a new file).
- Nothing is overwritten silently: decisions are superseded (`Repository.supersede`), memory
  keeps revisions, items whose source vanished are kept with `sourceStatus: 'unavailable'`.
- Machine-made items start `review: 'suggested'`; inbox items always do, and inbox edits may only
  touch `origin: 'mcp'` items (`packages/core/src/inbox.ts`).
- Re-anchoring runs inside `Repository.save` for every replaced conversation
  (`packages/core/src/anchors.ts`).
- Backups: write `yapshelf-backup` v2, keep reading `threadkeep-backup` v1
  (`packages/core/src/import/files.ts`).
- No network: no listener in MCP (stdio only), no telemetry, no host permissions in the
  extension (`apps/extension/wxt.config.ts`).

## Before you change a contract

`WorkspaceBackend`, `FolderSyncController`, `LibrarySnapshot`, `InboxEntry` and the core
signatures in `contracts.md` are shared. Change them only with the lead, update
`docs/architecture/contracts.md` in the same change, and run every package's checks:

```sh
pnpm typecheck && pnpm lint && pnpm test
```
