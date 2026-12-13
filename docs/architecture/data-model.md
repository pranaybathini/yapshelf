# Data model (v2)

Source of truth: `packages/core/src/model.ts` (types and zod schemas), `schema.ts`
(conversations), `db.ts` (Dexie database and `Repository`), `anchors.ts`, `snapshot.ts`,
`import/files.ts` (backups) and `inbox.ts`. Tests: `packages/core/tests/unit/repository-v2.test.ts`
and `inbox.test.ts`.

## Database

One Dexie database per host:

| Host | Database name | Notes |
| --- | --- | --- |
| Extension | `threadkeep` (`DB_NAME`) | Kept from Threadkeep so existing libraries survive the rename. Opened only by extension pages and the background worker. |
| Web workspace | `yapshelf-web` | Separate origin, separate data. |

Folder-sync state (the folder handle and the ids of inbox entries already applied) lives in a
separate small database per host: `yapshelf-extension` or `yapshelf-web-settings`
(`packages/workspace/src/sync/store.ts`).

### Tables (version 2)

| Table | Primary key | Indexes | Holds |
| --- | --- | --- | --- |
| `conversations` | `id` | `provider`, `kind`, `savedAt`, `updatedAt` | Saved chats and clips (unchanged from v1) |
| `projects` | `id` | `updatedAt` | Name, description, colour, current memory, `archivedAt` |
| `projectConversations` | `[projectId+conversationId]` | `projectId`, `conversationId` | Many-to-many links, with `addedAt` |
| `items` | `id` | `projectId`, `conversationId`, `type`, `review`, `updatedAt`, `contentHash`, `supersededBy` | Knowledge items, highlights included |
| `memoryRevisions` | `id` | `projectId`, `createdAt` | Every saved version of a project's memory, with its author |
| `activity` | `id` | `at`, `projectId` | Short log of changes, with the actor |

### Conversations

`id` is `${provider}:${sourceId}` (`chatgpt` or `claude`). `kind` is `conversation` or `clip`.
Messages have a provider id, a role (`user`, `assistant`, `system`, `tool`, `excerpt`), Markdown
content, and optional `createdAt` and `model`. `capturedVia` records the source (`export`,
`page-data`, `page-dom`, `selection`, `backup`). Only `https://` links are kept. Limits: 300-char
title, 2,000,000 chars per message, 20,000 messages per conversation; empty messages fail
validation.

When the same conversation arrives again (re-save or re-import), `shouldReplace` (`merge.ts`)
keeps the copy with the newer provider `updatedAt`; without timestamps, the copy with more
messages wins, and a tie goes to the incoming copy.

## Migration v1 → v2

`YapShelfDB` declares version 1 (Threadkeep: `conversations` only) unchanged, and version 2 adds
the five new tables with the same `conversations` schema. The upgrade is purely additive: Dexie
creates the new stores, no data is rewritten, and every v1 conversation is still there
(test: "keeps every Threadkeep v1 conversation and adds the new tables"). Rules for future
versions: never edit an existing `version(n)` block; add `version(n + 1)` with an upgrade
function and a test.

## Projects

A project has a name (1–120 chars), optional description, colour (`ink`, `moss`, `clay`, `sky`,
`plum`, `sand`), `memory` (Markdown, up to 100,000 chars) and `archivedAt`. A conversation can be
in any number of projects.

`deleteProject` never deletes conversations: it removes the project's links and memory
revisions, and either detaches its items (default: `projectId` removed, items kept) or deletes
them when `deleteItems` is true.

### Project memory and revisions

`setProjectMemory` writes the project's `memory` and adds a `memoryRevisions` row (content,
`author` origin, optional note) in one transaction. Restoring an old version saves it again as a
new revision, so history only grows.

## Knowledge items

One table for everything a user marks or a machine suggests. A highlight is a knowledge item
with `origin: 'highlight'` and an `anchor`.

| Field | Meaning |
| --- | --- |
| `type` | `decision`, `idea`, `question`, `note`, `learning`, `solution`, `task`, `reference`. The extension offers the first four as one-click highlight types (`HIGHLIGHT_TYPES`). |
| `title`, `content`, `comment` | Title (≤200), Markdown content (≤20,000; for highlights, the quote), optional comment (≤5,000) |
| `projectId`, `conversationId` | Optional links. `conversationId` mirrors the anchor's source for indexing. |
| `anchor` | Where the item points inside its conversation (below) |
| `origin` | `user`, `highlight`, `extractor`, `mcp`, `import` |
| `extractor` | Provenance: `kind` (`manual`, `rules`, `llm`, `mcp`), name, version, optional provider and model |
| `confidence` | 0–1, for machine output |
| `review` | `suggested`, `approved`, `rejected` |
| `status` | `open` or `done`; questions and tasks start `open` |
| `tags` | Up to 20, each ≤40 chars |
| `contentHash` | `stableHash(type + normalized content + conversationId)`, for duplicate detection |
| `supersedes`, `supersededBy` | Decision history links |

### Review states

`createItem` approves what a person made (`origin` `user` or `highlight`) and marks everything
else `suggested` unless the caller says otherwise. MCP inbox entries are always created as
`origin: 'mcp'`, `review: 'suggested'`. The workspace's review queue approves or rejects
suggestions. Rejected items stay in the table; an identical new item is not treated as a
duplicate of a rejected one.

### Duplicates

Before inserting, `createItem` looks up `contentHash`. If a non-rejected item with the same hash
exists, it is returned instead (`duplicate: true`); when the new call names a project and the
existing item has none, the existing item is filed in that project.

### Anchors and re-anchoring

```ts
anchor = { scope: 'message' | 'passage', messageId?, quote, quoteHash, sourceStatus: 'ok' | 'unavailable' }
```

`makeAnchor(message, passage?)` anchors a whole message (the quote is the message text) or a
passage inside it. `resolveAnchor` finds the message, in order:

1. the stored `messageId`, if that message still contains the quote (or the scope is `message`),
2. an exact match of the quote in any message,
3. a normalized match (`normalizeText`: NFKC, smart quotes, Markdown marks and whitespace
   ignored, lower case).

`Repository.save` runs `reanchorItem` on every item of every conversation it adds or replaces,
in the same transaction: the anchor moves to the matching message, or, if none matches, the item
is kept with its quote and `sourceStatus: 'unavailable'`. Deleting a conversation marks its
anchored items `unavailable` the same way (`orphanItem`); items are never deleted with their
source.

### Decision history (supersede chain)

`supersede(oldId, replacementId)` links two decisions: `old.supersededBy = replacement` and
`replacement.supersedes = old`. Both items stay. It refuses non-decisions, a decision replacing
itself, an old decision that is already replaced, a replacement that already replaces another,
and any link that would form a loop. `deleteItem` repairs the chain by linking the neighbours of
the deleted item. In core, `currentDecisions` returns decisions with no `supersededBy`, each with
its history oldest → newest, and `decisionChain` returns the full chain for one item.
`listItems` hides superseded items unless `includeSuperseded` is set.

## Activity

Each repository write logs one row (`kind`, `actor`, optional project and entity ids, a summary
of up to 300 chars). A failed activity write never undoes the change. Activity is not included in
backups.

## Snapshot and view

`LibrarySnapshot` is all six tables as plain arrays (activity optional). It is the input to
search, context packages and knowledge functions, the shape of a v2 backup, and what the MCP
server reads. `LibraryView` adds lookups (`conversationsById`, `itemsById`,
`conversationIdsFor`, `projectIdsFor`, `itemsFor`).

## Backups

| Format | `format` | `version` | Contents | Import |
| --- | --- | --- | --- | --- |
| YapShelf v2 | `yapshelf-backup` | 2 | `exportedAt`, `conversations`, `projects`, `projectConversations`, `items`, `memoryRevisions` (no activity) | Conversations are validated and saved; the rest is validated row by row (`validateExtras`), invalid rows are skipped and counted, then merged with `mergeExtras` |
| Threadkeep v1 | `threadkeep-backup` | 1 | `exportedAt`, `conversations` | Conversations only |

A backup is written as `yapshelf-backup.json`, alone or inside the export `.zip` (which also has
Markdown files). An unknown version is refused with a message to update. Files over 1 GB are
refused. `mergeExtras` matches rows by id and keeps the copy updated most recently; links to
conversations or projects that are not in the library are dropped, and items whose project is
missing are kept without it.

## Folder sync files

### `yapshelf-library.json`

A v2 backup plus `appliedInbox: string[]`, the ids of inbox entries the browser has handled.
Written by folder sync through a temporary file and a rename where the browser supports it.

### `yapshelf-inbox.json`

Written only by the MCP server; read and applied by the browser (`applyInbox`).

```json
{
  "format": "yapshelf-inbox",
  "version": 1,
  "entries": [
    { "id": "…", "at": 1765630000000, "op": "create_item", "client": "Claude Code",
      "item": { "type": "decision", "title": "…", "content": "…", "projectId": "…",
                "conversationId": "claude:…", "messageId": "…", "passage": "…", "tags": ["…"] } },
    { "id": "…", "at": 1765630000000, "op": "update_item", "itemId": "…",
      "patch": { "title": "…", "content": "…", "status": "done", "tags": ["…"] } },
    { "id": "…", "at": 1765630000000, "op": "create_project",
      "project": { "name": "…", "description": "…" } }
  ]
}
```

Rules (`inbox.ts`):

- The file is checked against the schema (at most 10,000 entries); each entry is validated on
  its own, and an invalid entry is rejected without stopping the rest.
- `create_item` becomes an item with `origin: 'mcp'`, `review: 'suggested'` and
  `extractor.kind: 'mcp'`. With `conversationId` and `messageId` it gets a real anchor;
  `passage` narrows the anchor to that text.
- `update_item` may only change items whose `origin` is `mcp`. A change to title, content or
  tags sends the item back to `suggested`; a status change alone does not.
- `create_project` creates the project with the `mcp` actor.
- Every handled entry id, applied or rejected, is listed in the next `appliedInbox`, so the server
  drops it instead of retrying forever. Entries already listed are skipped.
