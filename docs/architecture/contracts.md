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

`@yapshelf/core/words` has the detail behind the word cloud. A word counts from four letters, without common
words and code, and is listed when at least two chats have it. The words of a chat are counted once and kept
in memory until that chat changes.

```ts
libraryWords(conversations, { who? }): LibraryWord[]     // word, chats, times, yours, first, last, lean?
wordDetail(conversations, word, { who? }): WordDetail    // + uses (chat, date, times, messageId), apps, together
who = 'you' | 'ai'                                       // count one side only
lean                                                     // said twice as readily by one side, for how much each writes
```

The page is `#/insights/words`, and `#/insights/words?w=<word>` opens it on a word.

## Folders and graph — `@yapshelf/core/folders`, `@yapshelf/core/graph`, `@yapshelf/core/finds`, `@yapshelf/core/periods`

```ts
matchesFolder(conversation, filter: FolderFilter, ctx: FolderContext): boolean   // archived only when filter.archived
isEmptyFilter(filter): boolean
buildGraph(snapshot, opts?): { nodes, edges, clusters }   // conversations, projects, tags, links made by hand; TF-IDF similarity; label-propagation topics
                                                          // a group you made is a cluster with `own: true`; its chats join no topic
findsIn(graph, conversations, now): Find[]                // growing | quiet | bridge | twice | unanswered | alone; counts and dates only
periodsBetween(from, to, unit): Period[]                  // day | week | month | quarter | year, local time, weeks from Monday
periodAt(periods, at): number                             // -1 when outside
fittingUnit(from, to, most, units?): PeriodUnit           // the finest unit with at most `most` periods
```

The graph is computed on the device from saved text, tags, projects and your own links and groups. No model and no network.

## Diagrams, pictures and videos — `@yapshelf/core/diagram/index`, `@yapshelf/core/drawing`, `@yapshelf/core/mp4`

```ts
diagramOf(graph, source, only?): Diagram                  // a box per node; `source` has places, colours, apps and dates
topicsDiagram(graph, source): Diagram                     // a box per topic, at most 30; small topics share one
renderDiagram(diagram, format): string                    // drawio | excalidraw | canvas | mermaid | graphml | csv | json
problemWith(diagram, format): string | undefined          // why a program would not open it, such as Mermaid's 500 links
drawingToSvg(drawing): string                             // a Drawing is a list of lines, spots, areas, boxes and text
diagramDrawing(diagram, font): Drawing                    // the boxes, for a preview
Film = Drawing without marks + { seconds, at(second): Mark[] }   // a drawing that moves
mp4File(track: VideoTrack): Uint8Array                    // H.264 frames of the browser's encoder in one file, no sound
```

- A new diagram format is one function from `Diagram` to text and one line in `diagram/index.ts`.
- A new chart is one function that returns a `Drawing`. It gets PNG, SVG, a preview and the **Export** button from
  `ExportButton` in the workspace. The graph on the page is painted from the same shapes as its file.
- A chart with a history can also return a `Film` and gets a video. The browser encodes it on the device (WebCodecs), one
  drawing per frame, so a slow computer takes longer but makes the same video. Where a browser cannot, the window says so.
- Titles in these files come from chats, so they stay plain text: escaped in XML, Markdown and Mermaid, and never a
  formula in a spreadsheet. The files load nothing.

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
  conversations?: ReadonlySet<string>; // only these chats, such as those of a period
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
  /** `partial` is true when nothing has every word and the hits are the closest matches. */
  search(query: string, opts?: LibrarySearchOptions): { hits: LibraryHit[]; total: number; partial?: true };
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
  excludeConversationIds?: string[];          // omit selected project conversations from a handoff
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

## Notes, diagrams and words — `@yapshelf/core/notes`, `@yapshelf/core/sketches`, `@yapshelf/core/words`

`parseLink`, `linkTo` and `linksIn` read and write `yapshelf://` links; `notesAbout(items, conversationId)` lists the
notes about a chat. `openScene(text)` is the only way a scene from outside gets to the board, and `sketchText(scene)`
gives the words in it. `Repository` has `createSketch`, `updateSketch`, `deleteSketch` and `listSketches`.

`wordLinks(conversations, words, { who })` gives pairs of words that are in the same chats at least 1.5 times as often
as chance, in two chats or more, with the three strongest per word. `wordsOverTime(conversations, words, periods, { who })`
counts the chats with each word per period.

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
  /** From a click: ask for access, then download and keep the chat's missing web pictures. Null when refused. */
  loadPictures?(conversation: Conversation): Promise<{ loaded: number; failed: number } | null>;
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
  choose(): Promise<FolderSyncStatus>;   // from a click: pick a folder; a library in it is merged in first (`restored`)
  restore(): Promise<FolderSyncStatus>;  // the same, but refuses a folder without a library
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
| `loadPictures` | `images.openai.com` only, optional permission, no cookies, no redirects | Not provided |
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
`yapshelf-library.json` (a v2 backup plus `studio` and `appliedInbox`) and the pictures that are not in
`yapshelf-pictures/` yet (`pictureFile` in `@yapshelf/core/restore`: a fingerprint of the chat and the link, with
the ending of its type). Only picture files listed in the sync state are ever taken away. Connecting a folder merges
the library in it (`mergeBackup`, `restorePictures`) before the first write; a file that cannot be read is never written
over, and one with invalid rows is kept as `yapshelf-library-earlier-<time>.json`. Clearing the library disconnects
first. Syncs take turns across tabs and the worker with the Web Lock `yapshelf-folder`. `start()` syncs on open, shortly after
any change to the library database, every 60 seconds while the page is visible, and within 5 seconds of a new inbox entry; it never
prompts for permission. The extension's worker uses `follow()`, which only reacts to changes, and leaves the work to
an open library page.

## Inbox — `@yapshelf/core/inbox`

`InboxEntry` is a discriminated union on `op`:

- `create_item`: `item` with `type`, `content`, optional `title`, `projectId`, `conversationId`,
  `messageId?` (with `conversationId`: the source message, so the item gets a real anchor),
  `passage?` (with `messageId`: the exact quoted passage) and `tags`.
- `update_item`: `itemId` and a non-empty `patch` of `title`, `content`, `status`, `tags`.
  Applied only to items with `origin: 'mcp'`. A change to title, content or tags returns the item
  to `review: 'suggested'`; a status change alone does not.
- `create_project`: `project` with `name` and optional `description`.
- `link`: `from` and `to`, each `{ kind: 'conversations' | 'notes' | 'diagrams', id }`, and `remove?`. Two chats, or a note with anything.
- `organize`: `conversationIds` (up to 100) and at least one of `addTags`, `removeTags`, `favorite`, `group` (`null` for none),
  `projectId`, `projectName` (for a project asked for just before) and `removeFromProjectId`.
- `create_prompt`: `prompt` with `title`, `body` and optional `tags`.
- `create_diagram`: `diagram` with `title`, `direction?`, `boxes` (`id`, `text`, `colour?`, `shape?`, `link?`) and `arrows` (`from`, `to`,
  `label?`). `drawScene` in `@yapshelf/core/draw-scene` places the boxes.

Everything applied from the inbox is created with origin `mcp`, and items start as `suggested`. The other operations happen
right away. `applyInbox` returns one `AiChange` for each (`@yapshelf/core/ai-changes`): the AI app, a sentence and an `undo`.
Folder sync keeps the newest 100 in its state (`FolderSyncStatus.changes`), and `FolderSyncController.undo(id)` takes one back.
There is no operation that archives or deletes, and `link` never changes the words of a note, only a last line that starts with `Related:`.
The full file format is in [data-model.md](data-model.md#yapshelf-inboxjson).

## MCP server — `apps/mcp`

Reading: `library_overview`, `list_conversations`, `search_conversations`, `get_conversation`, `search_knowledge`,
`get_knowledge`, `get_connections`, `get_project`, `get_project_context`, `get_project_decisions`. Writing, not in read-only mode:
`save_knowledge`, `create_note`, `create_project`, `update_knowledge`, `link_items`, `organize_chats`, `create_diagram`,
`save_prompt`. `since` and `until` are local days,
`YYYY-MM-DD`, both included. Addresses: `yapshelf://profile`, `projects`, `projects/{project_id}` with `/memory` and
`/decisions`, `conversations/{conversation_id}`, `notes/{note_id}`, `diagrams/{diagram_id}`.

`LibraryView.connections` in `@yapshelf/core` says what a chat, note, decision or diagram is joined to and why: links and
groups made by hand, links in notes and on shapes, the chat something was kept from, and replaced decisions, read from both
sides. `get_connections` returns those, one step further, and chats close in wording. Reads and searches list the direct
ones with their result. Topics (`library_overview`, the `topic` of `list_conversations`) are the clusters of the graph; one
with a project in it has the name of that project.

`buildConnector(folder)` in `scripts/connector.mjs` writes `yapshelf-mcp.mjs`, the server as one file, and
`yapshelf.mcpb` with `manifest.json` for apps that install a connector by opening it. The website build calls it, and
serves both under `/downloads/`.

The server's `update_knowledge` tool writes `update_item` entries. It refuses items not created
through MCP and rejected items, and for items the user approved it allows only a status change;
the inbox rule above is the second, independent check in the browser.

## Local intelligence and encrypted exchange

- `@yapshelf/core/knowledge/answers` builds bounded summaries and question prompts.
  Evidence resolves ranked hits to user or assistant messages and current approved knowledge.
  Workspace uses the browser Prompt API only for an explicit run after opt-in. No network
  provider, credential, extension permission or database column is involved.
- The `gemini`, `grok`, `deepseek`, `perplexity` and `copilot` Provider values use the existing conversation schema.
  These manual DOM captures always carry a partial warning. Automatic saves are separate
  top-frame requests, checked against the tab, the open chat and the preference.
- `@yapshelf/core/sealed` wraps v2 backups with optional Studio data in a binary file. The
  authenticated header is ASCII `YAPSHELF1`, followed by 16 random salt bytes, 12 random IV
  bytes and AES-256-GCM ciphertext with a 128-bit tag. PBKDF2-HMAC-SHA256 uses 600,000
  iterations on the UTF-8 passphrase. A paired file includes an encrypted writer ID.
  Decrypt and validate the entire file before using the normal Recovery and merge paths.
  Paired files never enter the MCP folder protocol or inbox. The browser database stays v8.

### Manual replacement

For a single manual extension save, `receive` accepts `replaceIncoming: true` to apply
the incoming conversation, including removals, and clear its pending review in one
transaction. The extension sends it only when the person turned on "Always replace with incoming
copy", which is off by default. Imports ignore this option and automatic saves omit it.

### Pictures in automatic saves

`tk:capture` with an `automaticId` returns no pictures. The worker compares the links with the
`images` table and sends `tk:pictures` with only the missing ones, under the same checks as the
capture. A temporary address in a message that is already saved keeps its saved form
(`keepSavedText` returns the page address of each), so a chat saved without its pictures gets
them later without a changed message.

### Notes on the page

`ys:notice` shows one short note in a closed shadow root. The worker sends it only for saves the
person started with the shortcut, never for automatic saves.

### Saving a chat again

Automatic saves, and saves by hand without `replaceIncoming`, pass `appendNew: true`. `addNewMessages` in `@yapshelf/core/merge` matches messages
by id, adds the ones that are new and keeps every saved one, also when an edit took them off the
page. A message that was saved with other words goes to review, and the new messages are still
added. Copies whose ids only count places on the page, or whose order differs, go to review whole.

Gemini, Grok, DeepSeek, Perplexity and Copilot give messages no id, so the adapter names one after its words
(`role-hash-occurrence`). Two such copies are matched by the words of all messages in order, and never need a review. A reply
right after the same question that only goes on where the saved one stops completes it under its saved id. A picture counts by
its address without the query; one that only exists in the tab gets an address made of its pixels (`stabilizePictures`).
