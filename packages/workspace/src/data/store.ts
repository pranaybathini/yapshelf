import { liveQuery, type Subscription } from 'dexie';
import type { SearchIndex } from './search-adapter';
import type { Repository } from '@yapshelf/core/db';
import type { Activity, ConversationMeta, Prompt, SmartFolder, KnowledgeItem, MemoryRevision, Project, ProjectConversation } from '@yapshelf/core/model';
import type { Conversation } from '@yapshelf/core/schema';
import type { Sketch } from '@yapshelf/core/sketches';
import { LibraryView, type LibrarySnapshot } from '@yapshelf/core/snapshot';

export interface LibraryState {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  /** Newest first (updatedAt, falling back to savedAt). */
  conversations: Conversation[];
  conversationsById: Map<string, Conversation>;
  /** All projects, archived included, most recently updated first. */
  projects: Project[];
  projectConversations: ProjectConversation[];
  /** All items, superseded and rejected included, most recently updated first. */
  items: KnowledgeItem[];
  itemsByConversation: Map<string, KnowledgeItem[]>;
  memoryRevisions: MemoryRevision[];
  /** The most recent activity, newest first. */
  activity: Activity[];
  /** Star, archive, tags, note and bookmarks per conversation id. Conversations with none have no entry. */
  meta: Map<string, ConversationMeta>;
  /** Saved library views, by name. */
  folders: SmartFolder[];
  /** The prompt library, most recently changed first. */
  prompts: Prompt[];
  /** The diagrams you drew, most recently changed first. */
  sketches: Sketch[];
}

type Slice = 'conversations' | 'projects' | 'projectConversations' | 'items' | 'memoryRevisions' | 'activity' | 'meta' | 'folders' | 'prompts' | 'sketches';
const SLICES: Slice[] = ['conversations', 'projects', 'projectConversations', 'items', 'memoryRevisions', 'activity', 'meta', 'folders', 'prompts', 'sketches'];
export const ACTIVITY_LIMIT = 60;

export function conversationTime(c: Conversation): number {
  return c.updatedAt ?? c.savedAt;
}

function emptyState(): LibraryState {
  return {
    status: 'loading',
    conversations: [],
    conversationsById: new Map(),
    projects: [],
    projectConversations: [],
    items: [],
    itemsByConversation: new Map(),
    memoryRevisions: [],
    activity: [],
    meta: new Map(),
    folders: [],
    prompts: [],
    sketches: [],
  };
}

const views = new WeakMap<LibraryState, LibraryView>();

/** A LibraryView over the current state, built once per state object. */
export function viewOf(state: LibraryState): LibraryView {
  let view = views.get(state);
  if (!view) {
    view = new LibraryView(snapshotOf(state));
    views.set(state, view);
  }
  return view;
}

export function snapshotOf(state: LibraryState): LibrarySnapshot {
  return {
    conversations: state.conversations,
    projects: state.projects,
    projectConversations: state.projectConversations,
    items: state.items,
    memoryRevisions: state.memoryRevisions,
    activity: state.activity,
    meta: [...state.meta.values()],
    folders: state.folders,
    prompts: state.prompts,
    sketches: state.sketches,
  };
}

/**
 * Keeps an in-memory copy of the library in step with IndexedDB through Dexie live
 * queries. One query per table, so a new highlight does not reload every conversation.
 * Reads only; every write goes through Repository methods (see actions.ts).
 */
export class LibraryStore {
  private state: LibraryState = emptyState();
  private readonly listeners = new Set<() => void>();
  private subs: Subscription[] = [];
  private readonly loaded = new Set<Slice>();
  /** The search index lives with the store, so leaving and re-opening Search does not rebuild it. */
  searchIndex?: SearchIndex;

  constructor(private readonly repo: Repository) {}

  getState = (): LibraryState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  start(): void {
    if (this.subs.length) return;
    const queries: Record<Slice, () => Promise<unknown[]>> = {
      conversations: () => this.repo.all(),
      projects: () => this.repo.listProjects({ includeArchived: true }),
      projectConversations: () => this.repo.allProjectLinks(),
      items: () => this.repo.listItems({ includeSuperseded: true }),
      memoryRevisions: () => this.repo.allMemoryRevisions(),
      activity: () => this.repo.recentActivity(ACTIVITY_LIMIT),
      meta: () => this.repo.allMeta(),
      folders: () => this.repo.listFolders(),
      prompts: () => this.repo.listPrompts(),
      sketches: () => this.repo.listSketches(),
    };
    this.subs = SLICES.map((slice) =>
      liveQuery(queries[slice]).subscribe({
        next: (rows) => this.apply(slice, rows),
        error: (error: unknown) => {
          this.state = {
            ...this.state,
            status: 'error',
            error: error instanceof Error ? error.message : 'The library could not be read.',
          };
          this.emit();
        },
      }),
    );
  }

  stop(): void {
    for (const s of this.subs) s.unsubscribe();
    this.subs = [];
  }

  private apply(slice: Slice, rows: unknown[]): void {
    const next: LibraryState = { ...this.state };
    switch (slice) {
      case 'conversations': {
        const list = (rows as Conversation[]).sort((a, b) => conversationTime(b) - conversationTime(a));
        next.conversations = list;
        next.conversationsById = new Map(list.map((c) => [c.id, c]));
        break;
      }
      case 'projects':
        next.projects = rows as Project[];
        break;
      case 'projectConversations':
        next.projectConversations = rows as ProjectConversation[];
        break;
      case 'items': {
        const items = rows as KnowledgeItem[];
        next.items = items;
        const byConv = new Map<string, KnowledgeItem[]>();
        for (const item of items) {
          if (!item.conversationId) continue;
          const list = byConv.get(item.conversationId);
          if (list) list.push(item);
          else byConv.set(item.conversationId, [item]);
        }
        next.itemsByConversation = byConv;
        break;
      }
      case 'memoryRevisions':
        next.memoryRevisions = (rows as MemoryRevision[]).sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'activity':
        next.activity = rows as Activity[];
        break;
      case 'prompts':
        next.prompts = rows as Prompt[];
        break;
      case 'sketches':
        next.sketches = rows as Sketch[];
        break;
      case 'folders':
        next.folders = rows as SmartFolder[];
        break;
      case 'meta':
        next.meta = new Map((rows as ConversationMeta[]).map((m) => [m.conversationId, m]));
        break;
    }
    this.loaded.add(slice);
    if (next.status === 'loading' && this.loaded.size === SLICES.length) next.status = 'ready';
    this.state = next;
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
