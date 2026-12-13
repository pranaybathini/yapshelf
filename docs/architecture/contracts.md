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
