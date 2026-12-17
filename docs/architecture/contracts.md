# Contracts between workstreams

Fixed by the lead before parallel work. Implementations may add options or exports; they
may not change these names or shapes without the lead.

## Data (lead, implemented)

- `@yapshelf/core/model`: `Project`, `KnowledgeItem` (highlights included), `Anchor`, `MemoryRevision`,
  `Activity`, `KNOWLEDGE_TYPES`, `HIGHLIGHT_TYPES`, `KNOWLEDGE_LABELS`, `normalizeText`, `stableHash`, `itemContentHash`, `deriveTitle`.
- `@yapshelf/core/db`: `YapShelfDB`, `Repository` (conversations, projects, assignments, items,
  `highlight()`, `supersede()`, project memory with revisions, activity, `snapshot()`, `mergeExtras()`).
- `@yapshelf/core/snapshot`: `LibrarySnapshot`, `LibraryView` (lookups: conversationIdsFor, projectIdsFor, itemsFor).
- `@yapshelf/core/anchors`: `makeAnchor`, `resolveAnchor`, `reanchorItem`.
- `@yapshelf/core/inbox`: `LIBRARY_FILE`, `INBOX_FILE`, `LibraryFile`, `InboxEntry`, `applyInbox`.
- `@yapshelf/core/import/files`: `importFromBytes` (returns `extras` for v2 backups), `makeBackup(snapshot)`.
- `@yapshelf/core/export`: `exportAllZip(snapshot)`.

## Counts and statistics — `@yapshelf/core/stats`

Pure functions over saved conversations; nothing is stored. Characters and words are exact; tokens
are an estimate (about four characters per token in prose, three in code, one per CJK character) and
every screen that shows them says so.

```ts
textStats(text): TextStats                         // characters, words, tokens, codeBlocks, codeLines
conversationStats(c): ConversationStats            // + messages, prompts, replies, yours, theirs, minutes
libraryStats(conversations, opts?): LibraryStats   // totals, byProvider, byMonth (12), longest, topTerms
contextUse(tokens, window): { fraction, level }    // level: 'ok' | 'high' (>= 75%) | 'full' (>= 100%)
CONTEXT_WINDOWS = [8K, 32K, 128K, 200K, 1M]        // sizes, not model names
```

## Folders and graph — `@yapshelf/core/folders`, `@yapshelf/core/graph`

```ts
matchesFolder(conversation, filter: FolderFilter, ctx: FolderContext): boolean   // archived only when filter.archived
isEmptyFilter(filter): boolean
buildGraph(snapshot, opts?): { nodes, edges, clusters }   // conversations, projects, tags; TF-IDF similarity; label-propagation topics
layoutGraph(graph): { id, x, y }[]                         // deterministic force layout
```

The graph is computed on the device from saved text only. No model and no network.

## Search (core intelligence) — `@yapshelf/core/search`

```ts
export type HitKind = 'conversation' | 'message' | 'item';
export interface LibraryHit {
  kind: HitKind;
  id: string;               // conversation id | `${conversationId}#${messageId}` | item id
  conversationId?: string;
  messageId?: string;
  itemId?: string;
  title: string;            // conversation title, or item title
  snippet?: string;         // one line around the first match
  score: number;
  terms: string[];          // matched terms, for highlighting
  provider?: Provider;
  itemType?: KnowledgeType;
}
export interface LibrarySearchOptions {
  kinds?: HitKind[];        // default: all
  provider?: Provider;
  projectId?: string;       // restrict to a project's conversations and items
  itemType?: KnowledgeType;
  includeSuperseded?: boolean;
  limit?: number;           // default 50
  offset?: number;
}
export class LibraryIndex {
  constructor(snapshot: LibrarySnapshot);
  search(query: string, opts?: LibrarySearchOptions): { hits: LibraryHit[]; total: number };
  upsertConversation(c: Conversation): void;
  removeConversation(id: string): void;
  upsertItem(i: KnowledgeItem): void;
  removeItem(id: string): void;
}
// ConversationIndex, matchesFilter, makeSnippet stay exported for the existing library.
```

## Context packages — `@yapshelf/core/context`

```ts
export interface ContextPackageOptions {
  projectId?: string;
  conversationIds?: string[];
  itemIds?: string[];
  includeMemory?: boolean;                         // default true
  includeDecisions?: boolean;                      // default true (current decisions only)
  includeOpenQuestions?: boolean;                  // default true
  transcripts?: 'none' | 'excerpts' | 'full';      // default 'excerpts'
  maxChars?: number;                               // default 24_000
  title?: string;
  now?: Date;
}
export interface ContextPackage {
  markdown: string;
  chars: number;
  truncated: boolean;
  sources: { conversationId: string; title: string; url?: string; messageIds: string[] }[];
  itemIds: string[];
}
export function buildContextPackage(view: LibraryView, opts: ContextPackageOptions): ContextPackage; // pure, deterministic
```

## Knowledge — `@yapshelf/core/knowledge/*`

```ts
// knowledge/extract
export interface ExtractedItem { type: KnowledgeType; title: string; content: string; messageId?: string; quote?: string; confidence: number }
export interface Extractor { info: ExtractorInfo; extract(conversation: Conversation, signal?: AbortSignal): Promise<ExtractedItem[]> }
export const rulesExtractor: Extractor;                        // deterministic, offline
export function createLlmExtractor(opts: {
  complete(req: { system: string; user: string; signal?: AbortSignal }): Promise<string>;
  provider: string; model: string;
}): Extractor;                                                 // provider-agnostic, validates JSON output
export interface ExtractionPlan { toCreate: NewItem[]; duplicates: number; failed: { conversationId: string; error: string }[] }
export function planExtraction(conversations: Conversation[], existing: KnowledgeItem[], extractor: Extractor,
  opts?: { projectId?: string; signal?: AbortSignal; concurrency?: number }): Promise<ExtractionPlan>;

// knowledge/decisions
export interface DecisionEntry { item: KnowledgeItem; history: KnowledgeItem[] }   // history oldest→newest, ends with item
export function currentDecisions(view: LibraryView, projectId?: string): DecisionEntry[];
export function decisionChain(view: LibraryView, itemId: string): KnowledgeItem[];
export interface PossibleConflict { a: KnowledgeItem; b: KnowledgeItem; reason: string }
export function findPossibleConflicts(items: KnowledgeItem[]): PossibleConflict[];

// knowledge/memory
export function draftProjectMemory(view: LibraryView, projectId: string, now?: Date): string; // a draft; the user saves it
```

## Testing data — `@yapshelf/core/testing/synthetic`

```ts
export function syntheticLibrary(opts: { conversations: number; messagesPerConversation: number; items: number; projects: number; seed?: number }): LibrarySnapshot;
```

## Workspace host — `@yapshelf/workspace/backend`

`WorkspaceBackend` and `FolderSyncController` (see the file). The workspace exports
`WorkspaceApp({ backend })` from `@yapshelf/workspace`.

```ts
export interface WorkspaceBackend {
  repo: Repository;
  platform: 'extension' | 'web';
  capabilities: { captureTabs: boolean; folderSync: boolean };
  folderSync?: FolderSyncController;
  openExternal(url: string): void;
  download(bytes: Uint8Array | string, fileName: string, mime: string): void;
  copy(text: string): Promise<void>;

  // Optional, added at integration. A host that leaves one out gets the default.
  /** Parse an import file, e.g. in a Web Worker. Default: importFromBytes on the main thread. */
  parseImport?(bytes: Uint8Array, fileName: string): Promise<ImportResult>;
  /** The picture kept with a saved chat for one of its image links, or null. Shown from the device, never loaded from the link. */
  getImage?(conversationId: string, url: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** The pre-upgrade copy of the library (a backup file's text), or null; and its deletion. */
  getSafetyCopy?(): Promise<{ createdAt: number; fromVersion: number; conversations: number; json: string } | null>;
  discardSafetyCopy?(): Promise<void>;
  /** Called after the user saved a backup or export (and after each folder sync in the extension). */
  onBackup?(at: number): void;
  /** Link that opens a conversation on its provider's site at one message; undefined if the host cannot. */
  liveMessageUrl?(conversation: Conversation, messageId: string): string | undefined;
}

export interface FolderSyncController {
  status(): Promise<FolderSyncStatus>;
  choose(): Promise<FolderSyncStatus>;   // from a click: pick a folder
  syncNow(): Promise<FolderSyncStatus>;  // from a click when status.needsPermission
  disconnect(): Promise<void>;
}
```

Which host provides what today:

| Member | Extension (`apps/extension/src/workspace-backend.ts`) | Web (`apps/web/src/app/web-backend.ts`) |
| --- | --- | --- |
| `capabilities.captureTabs` | true | false |
| `capabilities.folderSync` / `folderSync` | true when the browser has `showDirectoryPicker` | same |
| `parseImport` | Web Worker | Web Worker |
| `getImage` | Reads the `images` table (pictures captured at save time) | Not provided (nothing captures pictures) |
| `getSafetyCopy` / `discardSafetyCopy` | Read and delete `yapshelf-safety-copy` | Same, for `yapshelf-web-safety-copy` |
| `onBackup` | Records the time in `chrome.storage.local` for the popup's reminder | Not provided |
| `liveMessageUrl` | `#yapshelf-msg=<id>` on the conversation's https link; the content script scrolls to it | Not provided (no content script) |

## Folder sync — `@yapshelf/workspace/sync/folder`

Folder sync is shared by every host in `packages/workspace/src/sync/` (`folder.ts`: the
`FolderSync` controller and `browserDirectoryPicker`; `store.ts`: the folder handle and state in a
small IndexedDB database). It uses only the File System Access API and IndexedDB, so it works in
the extension's library page and in the web app (Chromium browsers). Each host passes its own
repository, settings database (`yapshelf-extension` or `yapshelf-web-settings`) and picker.

Each sync reads `yapshelf-inbox.json`, applies new entries with `applyInbox`, then writes
`yapshelf-library.json` (a v2 backup plus `appliedInbox`). `start()` syncs on open, shortly after
any change to the library database, and every 60 seconds while the page is visible; it never
prompts for permission.

## Inbox — `@yapshelf/core/inbox`

`InboxEntry` is a discriminated union on `op`:

- `create_item`: `item` with `type`, `content`, optional `title`, `projectId`, `conversationId`,
  `messageId?` (with `conversationId`: the source message, so the item gets a real anchor),
  `passage?` (with `messageId`: the exact quoted passage) and `tags`.
- `update_item`: `itemId` and a non-empty `patch` of `title`, `content`, `status`, `tags`.
  Applied only to items with `origin: 'mcp'`. A change to title, content or tags returns the item
  to `review: 'suggested'`; a status change alone does not.
- `create_project`: `project` with `name` and optional `description`.

Everything applied from the inbox is created with origin `mcp`, and items start as `suggested`.
The full file format is in [data-model.md](data-model.md#yapshelf-inboxjson).

## MCP server — `apps/mcp`

The server's `update_knowledge` tool writes `update_item` entries. It refuses items not created
through MCP and rejected items, and for items the user approved it allows only a status change;
the inbox rule above is the second, independent check in the browser.
