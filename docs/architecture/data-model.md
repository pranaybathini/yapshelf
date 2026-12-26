# Data model (v8)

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

### Tables (version 9)

| Table | Primary key | Indexes | Holds |
| --- | --- | --- | --- |
| `conversations` | `id` | `provider`, `kind`, `savedAt`, `updatedAt` | Saved chats and clips (unchanged from v1) |
| `projects` | `id` | `updatedAt` | Name, description, colour, current memory, `archivedAt` |
| `projectConversations` | `[projectId+conversationId]` | `projectId`, `conversationId` | Many-to-many links, with `addedAt` |
| `items` | `id` | `projectId`, `conversationId`, `type`, `review`, `updatedAt`, `contentHash`, `supersededBy` | Knowledge items, highlights included |
| `memoryRevisions` | `id` | `projectId`, `createdAt` | Every saved version of a project's memory, with its author |
| `activity` | `id` | `at`, `projectId` | Short log of changes, with the actor |
| `conversationMeta` | `conversationId` | `updatedAt`, `favoritedAt`, `archivedAt`, `*tags` | What the user keeps about a conversation: star, archive, tags, a private note, bookmarks, links to other conversations (each kept once, on the chat it was made from) and one group on the graph |
| `prompts` | `id` | `updatedAt`, `favoritedAt`, `lastUsedAt`, `*tags` | Reusable prompts: name, body with `{{placeholders}}`, tags, star, use count and, when saved from a chat, the message it came from |
| `images` | `[conversationId+url]` | `conversationId` | Pictures kept with a chat: the https link its messages use, MIME type, size and bytes. Raster types only, at most 10 MB each, 30 MB and 200 per save. Removed with the chat and by `clear()`. Not in backups or the folder file (the messages keep the links) |
| `smartFolders` | `id` | `updatedAt` | Saved library views: a name and a filter (text, source, project, tag, favourites, highlights, archived). Holds no conversations |
| `promptHistory` | `id` | `promptId`, `at` | Prompt revisions |
| `branches` | `id` | `conversationId`, `at` | Conversation branches |
| `workflows` | `id` | `*steps` | Prompt workflows |
| `sketches` | `id` | `updatedAt` | Diagrams: an Excalidraw scene, a title and a small picture |
| `receipts` | `id` | `at` | Capture reports |
| `recovery` | `id` | `at` | Recovery reminders and proposed replacements |

### Conversations

`id` is `${provider}:${sourceId}` (see `PROVIDERS` in `schema.ts`). `kind` is `conversation` or `clip`.
Messages have a provider id, a role (`user`, `assistant`, `system`, `tool`, `excerpt`), Markdown
content, and optional `createdAt` and `model`. `capturedVia` records the source (`export`,
`page-data`, `page-dom`, `selection`, `backup`). Only `https://` links are kept. Limits: 300-char
title, 2,000,000 chars per message, 20,000 messages per conversation; empty messages fail
validation.

When choosing between compatible copies, `shouldReplace` in `merge.ts` prefers the newer
provider timestamp, then the longer transcript, then the incoming copy. Divergent captures
and imports can require [review](#local-recovery-in-version-8).

## Migration v1 → v2

`YapShelfDB` declares version 1 (Threadkeep: `conversations` only) unchanged, and version 2 adds
the five new tables with the same `conversations` schema. The upgrade is purely additive: Dexie
creates the new stores, no data is rewritten, and every v1 conversation is still there
(test: "keeps every Threadkeep v1 conversation and adds the new tables"). Rules for future
versions: never edit an existing `version(n)` block; add `version(n + 1)` with an upgrade
function and a test.

## Migration v2 → v3

Version 3 adds one table, `conversationMeta`, keyed by conversation id, and nothing else changes in
the stores. It is a separate table on purpose: a re-save or re-import replaces the conversation row,
and star, tags, note and bookmarks must survive that. A row with nothing in it is deleted, so
conversations you never touched have no row. Deleting a conversation, or `clear()`, deletes its row.
Projects gain an optional `parentId` (nesting). It needs no index and no upgrade step; old projects
simply have none. Tests: `conversation-meta.test.ts` ("migration from version 2").

Backups carry `meta` (optional, so version 2 backups still import). `mergeExtras` keeps the copy with
the newer `updatedAt` per conversation and skips rows whose conversation is not in the library.
Stars saved in the browser by earlier builds (`yapshelf.favorites`) are moved into `conversationMeta`
once, then removed.

## Migration v3 → v4

Version 4 adds `smartFolders` and changes nothing else. A smart folder stores only its filter, so
what it shows is always current (`matchesFolder` in `folders.ts`). Backups carry `folders`
(optional); `mergeExtras` keeps the newer `updatedAt`. Test: "migration from version 3" in
`folders.test.ts`.

## Migration v4 → v5

Version 5 adds `prompts` and changes nothing else. Backups carry `prompts` (optional); `mergeExtras`
keeps the newer `updatedAt`, and `clear()` empties the table. `promptVariables` and `fillPrompt` in
`model.ts` read and fill `{{name}}`; a name with no value is left as written. Test: "migration from
version 4" in `prompts.test.ts`.

Import sources added alongside: `claude-code` (a `.jsonl` session, text only) and `other` (a
Markdown or text transcript read by its speaker lines). The `Provider` list grew from two to four;
stored smart folders that name `chatgpt` or `claude` keep working.

## Migration v5 → v6
Version 6 adds `images` and changes nothing else. The browser's content script downloads the
pictures a chat links to from the chat site itself (same session, only `chatgpt.com`,
`claude.ai` and `images.openai.com`, no referrer) and sends them with the capture; the worker
re-checks every one (`acceptImages` in `images.ts`: link must be in the chat, type must be
raster, size within limits) before `Repository.saveImages`. A picture that cannot be kept never
costs the chat: the save succeeds with a warning. Automatic saves ask the page only for pictures
that are not stored yet, and keep the address a saved message already uses. **Load pictures** on a
saved chat adds missing web pictures the same way, after the browser's own permission question. The reader shows kept pictures through
`WorkspaceBackend.getImage` as `blob:` URLs and still never loads a remote link. Test:
`images.test.ts` in core and the extension. **Upgrading to v6 cannot be undone**: an older build
cannot open a v6 database, so back up first.
## Projects

A project has a name (1–120 chars), optional description, colour (`ink`, `moss`, `clay`, `sky`,
`plum`, `sand`), `memory` (Markdown, up to 100,000 chars) and `archivedAt`. A conversation can be
in any number of projects. A project may sit inside another one (`parentId`); `moveProject` refuses
to make a project its own ancestor, and deleting a parent moves its children up one level.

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

## Notes and diagrams (version 9)

A note is a knowledge item of type `note` without an anchor (`isNote` in `notes.ts`), so it is searched, backed
up and offered to AI apps like every other item. A link in it to something in the library is ordinary Markdown
with an address of its own: `[Bean beds](yapshelf://conversations/claude%3Aabc)`, or `notes` or `diagrams`.
`linksIn` reads them and `notesAbout` finds the notes about a chat.

Version 9 adds the table `sketches`. Nothing else changes, so there is nothing to migrate. A diagram is
`{ id, title, scene, thumb?, createdAt, updatedAt }`. `scene` is an Excalidraw file as text, at most 20 MB, and
`thumb` a small WebP picture for the list. A scene from a file or a backup goes through `openScene`, which drops
pages of other sites, links that are not web or library addresses, and pictures that are not in the file itself.

Notes and diagrams save themselves shortly after the last key or stroke. A tab that closes does not wait for the
database, so what is not saved yet is first copied to local storage (`yapshelf.unsaved.*`,
`packages/workspace/src/data/unsaved.ts`), and taken over when the library is opened again.

## Backups

| Format | `format` | `version` | Contents | Import |
| --- | --- | --- | --- | --- |
| YapShelf v2 | `yapshelf-backup` | 2 | `exportedAt`, `conversations`, `projects`, `projectConversations`, `items`, `memoryRevisions`, `sketches` (no activity) | Conversations are validated and saved; the rest is validated row by row (`validateExtras`), invalid rows are skipped and counted, then merged with `mergeExtras` |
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
      "project": { "name": "…", "description": "…" } },
    { "id": "…", "at": 1765630000000, "op": "link",
      "from": { "kind": "conversations", "id": "claude:…" }, "to": { "kind": "notes", "id": "…" } },
    { "id": "…", "at": 1765630000000, "op": "organize", "conversationIds": ["claude:…"],
      "addTags": ["…"], "favorite": true, "group": "…", "projectId": "…" },
    { "id": "…", "at": 1765630000000, "op": "create_prompt",
      "prompt": { "title": "…", "body": "…" } },
    { "id": "…", "at": 1765630000000, "op": "create_diagram",
      "diagram": { "title": "…", "boxes": [{ "id": "a", "text": "…" }, { "id": "b", "text": "…" }],
                   "arrows": [{ "from": "a", "to": "b" }] } }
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
- `link`, `organize`, `create_prompt` and `create_diagram` happen right away. What they did is kept with a way to undo it
  (`ai-changes.ts`), in the state of folder sync and not in the library file.
- Every handled entry id, applied or rejected, is listed in the next `appliedInbox`, so the server
  drops it instead of retrying forever. Entries already listed are skipped.

## Local recovery in version 8

Version 8 adds two tables keyed by ID and indexed by time. The latest successful save report in
`receipts` records source, timestamp, observed messages, Markdown links, fenced blocks, stored
image bytes, missing image counts and warnings. A report describes what the adapter observed.
It cannot prove the source exposed every message.

`recovery` holds local reminders and the latest proposed replacement per chat. Manual text and
image attachments are clips in the existing library. A URL by itself creates only a reminder.
Capture and workspace imports use the same comparison before updating the library. Edited,
reordered or missing turns require review. Approval replaces the transcript and re-anchors
annotations in one transaction. Review checks the proposal token and the current saved version.

Reports, pending changes and picture bytes are local to this profile and outside the v2 JSON
backup and MCP snapshot. An offline handoff is a separate readable ZIP with selected project
content, local transcripts, available pictures and file checksums. Checksums detect damage,
but do not establish who created an archive. A handoff is not a restorable library backup.
