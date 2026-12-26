import type {Recovery,Receipt} from './recovery';
import type { Revision, Branch, Workflow } from './studio';
import Dexie, { type EntityTable, type Table } from 'dexie';
import { orphanItem, makeAnchor, reanchorItem } from './anchors';
import { sameContent, shouldReplace } from './merge';
import {
  deriveTitle,
  itemContentHash,
  knowledgeItemSchema,
  ModelValidationError,
  newId,
  parseOrThrow,
  projectSchema,
  type Activity,
  type ActivityKind,
  type HighlightType,
  type ItemStatus,
  type KnowledgeItem,
  type KnowledgeType,
  type MemoryRevision,
  type Origin,
  type ConversationMeta,
  type FolderFilter,
  type Prompt,
  promptSchema,
  type SmartFolder,
  smartFolderSchema,
  conversationMetaSchema,
  isMetaEmpty,
  normalizeTags,
  type Project,
  type ProjectConversation,
  type ReviewState,
  type ExtractorInfo,
} from './model';
import type { StoredImage } from './images';
import { validateConversation, type Conversation, type Provider } from './schema';
import { emptyScene, sketchSchema, UNTITLED_SKETCH, type Sketch } from './sketches';
import type { LibraryExtras, LibrarySnapshot } from './snapshot';

/**
 * The IndexedDB database keeps its original name, `threadkeep`, so data saved before the
 * rename to YapShelf is still there. Only extension pages and the background worker can
 * open it; content scripts send data to the worker instead.
 */
export const DB_NAME = 'threadkeep';

export class YapShelfDB extends Dexie {
  conversations!: EntityTable<Conversation, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  projectConversations!: Table<ProjectConversation, [string, string]>;
  items!: EntityTable<KnowledgeItem, 'id'>;
  memoryRevisions!: EntityTable<MemoryRevision, 'id'>;
  activity!: EntityTable<Activity, 'id'>;
  conversationMeta!: EntityTable<ConversationMeta, 'conversationId'>;
  smartFolders!: EntityTable<SmartFolder, 'id'>;
  prompts!: EntityTable<Prompt, 'id'>;
  promptHistory!: EntityTable<Revision, 'id'>;
  branches!: EntityTable<Branch, 'id'>;
  workflows!: EntityTable<Workflow, 'id'>;
  receipts!:Table<Receipt,string>;
  recovery!:Table<Recovery,string>;
  images!: Table<StoredImage, [string, string]>;
  sketches!: EntityTable<Sketch, 'id'>;

  private safetyChecked?: Promise<unknown>;

  /**
   * Opens the database, first saving a copy of the library when this open would upgrade it to a newer
   * version, because an upgrade cannot be undone (see `safety-copy.ts`). Dexie calls this for its
   * automatic open on the first query, so every host gets the copy without extra calls.
   */
  override open(): ReturnType<Dexie['open']> {
    if (this.isOpen()) return super.open();
    this.safetyChecked ??= import('./safety-copy').then((m) => m.takeSafetyCopy({ name: this.name }));
    return this.safetyChecked.then(() => super.open()) as ReturnType<Dexie['open']>;
  }

  constructor(name = DB_NAME) {
    super(name);
    // Version 1: Threadkeep. Never edit; add new versions below.
    this.version(1).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
    });
    // Version 2: YapShelf projects, knowledge (highlights included), memory and activity.
    // Purely additive: existing conversations are untouched.
    this.version(2).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
    });
    // Version 3: what the user keeps about a conversation (star, archive, tags, note, bookmarks).
    // A new table, so conversations are never rewritten and a re-import cannot wipe it.
    // Projects gain an optional `parentId`; it needs no index and no upgrade step.
    this.version(3).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
      conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
    });
    // Version 4: smart folders (saved library views). Purely additive again.
    this.version(4).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
      conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
      smartFolders: 'id, updatedAt',
    });
    // Version 5: the prompt library. Additive again.
    this.version(5).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
      conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
      smartFolders: 'id, updatedAt',
      prompts: 'id, updatedAt, favoritedAt, lastUsedAt, *tags',
    });
    // Version 6: pictures kept with a chat, keyed by chat and link. Additive: no existing table changes.
    this.version(6).stores({
      conversations: 'id, provider, kind, savedAt, updatedAt',
      projects: 'id, updatedAt',
      projectConversations: '[projectId+conversationId], projectId, conversationId',
      items: 'id, projectId, conversationId, type, review, updatedAt, contentHash, supersededBy',
      memoryRevisions: 'id, projectId, createdAt',
      activity: 'id, at, projectId',
      conversationMeta: 'conversationId, updatedAt, favoritedAt, archivedAt, *tags',
      smartFolders: 'id, updatedAt',
      prompts: 'id, updatedAt, favoritedAt, lastUsedAt, *tags',
      images: '[conversationId+url], conversationId',
    });
    this.version(7).stores({
      promptHistory: 'id, promptId, at',
      branches: 'id, conversationId, at',
      workflows: 'id, *steps',
    });
    this.version(8).stores({receipts:'id, at',recovery:'id, at'});
    // Version 9: the diagrams you draw. Additive: no existing table changes.
    this.version(9).stores({ sketches: 'id, updatedAt' });
  }
}

/** @deprecated Kept so older imports keep working; use YapShelfDB. */
export const ThreadkeepDB = YapShelfDB;
export type ThreadkeepDB = YapShelfDB;

let shared: YapShelfDB | undefined;
export function getDb(): YapShelfDB {
  shared ??= new YapShelfDB();
  return shared;
}

export interface SaveSummary {
  added: number;
  updated: number;
  unchanged: number;
}

export interface ConversationSummary {
  id: string;
  provider: Provider;
  kind: Conversation['kind'];
  title: string;
  url?: string;
  createdAt?: number;
  updatedAt?: number;
  savedAt: number;
  messageCount: number;
}

export function summarize(c: Conversation): ConversationSummary {
  return {
    id: c.id,
    provider: c.provider,
    kind: c.kind,
    title: c.title,
    url: c.url,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    savedAt: c.savedAt,
    messageCount: c.messages.length,
  };
}

export interface NewProject {
  name: string;
  description?: string;
  color?: Project['color'];
  memory?: string;
}

export interface NewItem {
  type: KnowledgeType;
  content: string;
  title?: string;
  comment?: string;
  projectId?: string;
  conversationId?: string;
  messageId?: string;
  /** For highlights: the selected passage. Omit to anchor the whole message. */
  passage?: string;
  origin?: Origin;
  extractor?: ExtractorInfo;
  confidence?: number;
  review?: ReviewState;
  status?: ItemStatus;
  tags?: string[];
  /** Keeps this item apart from an identical one, such as two notes that start with the same words. */
  separate?: boolean;
}

export interface ItemFilter {
  projectId?: string;
  conversationId?: string;
  type?: KnowledgeType;
  review?: ReviewState;
  /** Superseded decisions are hidden unless asked for. */
  includeSuperseded?: boolean;
}

export type ItemPatch = Partial<Pick<KnowledgeItem, 'title' | 'content' | 'comment' | 'type' | 'projectId' | 'review' | 'status' | 'tags'>>;

export interface CreateItemResult {
  item: KnowledgeItem;
  /** True when an identical item already existed and was returned instead. */
  duplicate: boolean;
}

/** Changes to one item this close together are one line in the activity. */
const SAME_EDIT_MS = 10 * 60_000;

const MANUAL: ExtractorInfo = { kind: 'manual', name: 'user', version: '1' };

export class Repository {
  constructor(
    private readonly db: YapShelfDB = getDb(),
    private readonly clock: () => number = () => Date.now(),
  ) {}

  get database(): YapShelfDB {
    return this.db;
  }

  now(): number {
    return this.clock();
  }

  // ---------------------------------------------------------------- conversations

  /** Validates and saves conversations, keeping the newer copy of any duplicate. */
  async save(input: unknown[], actor: Origin = 'user'): Promise<SaveSummary> {
    const incoming = input.map((c) => validateConversation(c));
    // Within one batch the later copy wins.
    const byId = new Map<string, Conversation>();
    for (const c of incoming) {
      const prev = byId.get(c.id);
      if (!prev || shouldReplace(prev, c)) byId.set(c.id, c);
    }
    const summary: SaveSummary = { added: 0, updated: 0, unchanged: 0 };
    const all = [...byId.values()];
    const CHUNK = 200;
    for (let i = 0; i < all.length; i += CHUNK) {
      const chunk = all.slice(i, i + CHUNK);
      await this.db.transaction('rw', this.db.conversations, this.db.items, async () => {
        const existing = await this.db.conversations.bulkGet(chunk.map((c) => c.id));
        const toPut: Conversation[] = [];
        chunk.forEach((c, idx) => {
          const prev = existing[idx];
          if (!prev) {
            summary.added++;
            toPut.push(c);
          } else if (!sameContent(prev, c) && shouldReplace(prev, c)) {
            summary.updated++;
            toPut.push(c);
          } else {
            summary.unchanged++;
          }
        });
        if (!toPut.length) return;
        await this.db.conversations.bulkPut(toPut);
        // Keep highlights pointing at the right message after a re-save or re-import.
        const now = this.clock();
        const items = await this.db.items.where('conversationId').anyOf(toPut.map((c) => c.id)).toArray();
        const byConv = new Map(toPut.map((c) => [c.id, c]));
        const changed = items
          .map((item) => reanchorItem(item, byConv.get(item.conversationId!)!, now))
          .filter((x): x is KnowledgeItem => !!x);
        if (changed.length) await this.db.items.bulkPut(changed);
      });
    }
    if (summary.added + summary.updated > 0) {
      const one = all.length === 1 ? all[0] : undefined;
      await this.log(
        one ? 'conversation.saved' : 'import.completed',
        actor,
        one ? `Saved “${one.title}”` : `Imported ${summary.added} new and ${summary.updated} updated conversations`,
        { entityId: one?.id },
      );
    }
    return summary;
  }

  async get(id: string): Promise<Conversation | undefined> {
    return this.db.conversations.get(id);
  }

  async all(): Promise<Conversation[]> {
    return this.db.conversations.toArray();
  }

  async count(): Promise<number> {
    return this.db.conversations.count();
  }

  /** Keeps pictures for a chat, replacing any stored under the same link. */
  async saveImages(conversationId: string, images: StoredImage[]): Promise<void> {
    if (!images.length) return;
    await this.db.images.bulkPut(images.filter((i) => i.conversationId === conversationId));
  }

  /** The stored picture for a link in a chat, or null when it was not kept. */
  /** Which pictures are kept, as chat and link, without reading any of them. */
  async pictureKeys(): Promise<[conversationId: string, url: string][]> {
    return this.db.images.toCollection().primaryKeys();
  }

  async getImage(conversationId: string, url: string): Promise<StoredImage | null> {
    return (await this.db.images.get([conversationId, url])) ?? null;
  }

  /**
   * Deletes conversations. Their project links go with them; highlights and knowledge that
   * came from them are kept, with their quotes, and marked as having no source.
   */
  async delete(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const now = this.clock();
    await this.db.transaction('rw', [this.db.conversations, this.db.projectConversations, this.db.items, this.db.conversationMeta, this.db.images, this.db.receipts, this.db.recovery, this.db.branches], async () => {
      await this.db.receipts.bulkDelete(ids);
      await this.db.recovery.bulkDelete([...ids,...ids.map(id=>'pending:'+id)]);
      await this.db.branches.where('conversationId').anyOf(ids).delete();
      await this.db.conversations.bulkDelete(ids);
      await this.db.images.where('conversationId').anyOf(ids).delete();
      await this.db.conversationMeta.bulkDelete(ids);
      await this.db.projectConversations.where('conversationId').anyOf(ids).delete();
      const items = await this.db.items.where('conversationId').anyOf(ids).toArray();
      const orphaned = items.map((i) => orphanItem(i, now)).filter((x): x is KnowledgeItem => !!x);
      if (orphaned.length) await this.db.items.bulkPut(orphaned);
    });
    await this.log('conversation.deleted', 'user', ids.length === 1 ? 'Deleted a conversation' : `Deleted ${ids.length} conversations`);
  }

  /** Deletes everything: conversations, projects, knowledge, memory, diagrams and activity. */
  async clear(): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.conversations, this.db.projects, this.db.projectConversations, this.db.items, this.db.memoryRevisions, this.db.activity, this.db.conversationMeta, this.db.smartFolders, this.db.prompts, this.db.images, this.db.receipts, this.db.recovery, this.db.branches, this.db.workflows, this.db.promptHistory, this.db.sketches],
      async () => {
        await Promise.all([
          this.db.sketches.clear(),
          this.db.promptHistory.clear(), this.db.branches.clear(), this.db.workflows.clear(),
          this.db.images.clear(), this.db.receipts.clear(), this.db.recovery.clear(),
          this.db.prompts.clear(),
          this.db.conversationMeta.clear(),
          this.db.smartFolders.clear(),
          this.db.conversations.clear(),
          this.db.projects.clear(),
          this.db.projectConversations.clear(),
          this.db.items.clear(),
          this.db.memoryRevisions.clear(),
          this.db.activity.clear(),
        ]);
      },
    );
  }

  // ---------------------------------------------------------------- projects

  async listProjects(opts: { includeArchived?: boolean } = {}): Promise<Project[]> {
    const all = await this.db.projects.orderBy('updatedAt').reverse().toArray();
    return opts.includeArchived ? all : all.filter((p) => p.archivedAt === undefined);
  }

  async getProject(id: string): Promise<Project | undefined> {
    return this.db.projects.get(id);
  }

  async createProject(input: NewProject, actor: Origin = 'user'): Promise<Project> {
    const now = this.clock();
    const project = parseOrThrow(
      projectSchema,
      {
        id: newId(),
        name: input.name,
        description: input.description || undefined,
        color: input.color,
        memory: input.memory || undefined,
        createdAt: now,
        updatedAt: now,
      },
      'Project',
    );
    await this.db.transaction('rw', this.db.projects, this.db.memoryRevisions, async () => {
      await this.db.projects.add(project);
      if (project.memory) {
        await this.db.memoryRevisions.add({ id: newId(), projectId: project.id, content: project.memory, author: actor, createdAt: now });
      }
    });
    await this.log('project.created', actor, `Created project “${project.name}”`, { projectId: project.id, entityId: project.id });
    return project;
  }

  async updateProject(id: string, patch: Partial<Pick<Project, 'name' | 'description' | 'color'>>, actor: Origin = 'user'): Promise<Project> {
    const prev = await this.requireProject(id);
    const next = parseOrThrow(projectSchema, { ...prev, ...patch, updatedAt: this.clock() }, 'Project');
    await this.db.projects.put(next);
    const renamed = patch.name !== undefined && patch.name !== prev.name;
    await this.log('project.updated', actor, renamed ? `Renamed “${prev.name}” to “${next.name}”` : `Updated “${next.name}”`, {
      projectId: id,
      entityId: id,
    });
    return next;
  }

  async setArchived(id: string, archived: boolean, actor: Origin = 'user'): Promise<Project> {
    const prev = await this.requireProject(id);
    const now = this.clock();
    const next: Project = { ...prev, archivedAt: archived ? now : undefined, updatedAt: now };
    await this.db.projects.put(next);
    await this.log('project.archived', actor, `${archived ? 'Archived' : 'Restored'} “${prev.name}”`, { projectId: id, entityId: id });
    return next;
  }

  /**
   * Deletes a project safely: its conversations are never deleted, only unlinked. Its
   * knowledge is kept and detached from the project unless `deleteItems` is true.
   */
  async deleteProject(id: string, opts: { deleteItems?: boolean } = {}, actor: Origin = 'user'): Promise<void> {
    const prev = await this.requireProject(id);
    const now = this.clock();
    await this.db.transaction('rw', [this.db.projects, this.db.projectConversations, this.db.items, this.db.memoryRevisions], async () => {
      await this.db.projectConversations.where('projectId').equals(id).delete();
      await this.db.memoryRevisions.where('projectId').equals(id).delete();
      // Nested projects move up one level instead of vanishing with their parent.
      await this.db.projects.filter((p) => p.parentId === id).modify((child) => {
        if (prev.parentId) child.parentId = prev.parentId;
        else delete child.parentId;
        child.updatedAt = now;
      });
      if (opts.deleteItems) {
        await this.db.items.where('projectId').equals(id).delete();
      } else {
        await this.db.items.where('projectId').equals(id).modify((item) => {
          delete item.projectId;
          item.updatedAt = now;
        });
      }
      await this.db.projects.delete(id);
    });
    await this.log('project.deleted', actor, `Deleted project “${prev.name}”`, { entityId: id });
  }

  async assign(projectId: string, conversationIds: string[], actor: Origin = 'user'): Promise<number> {
    const project = await this.requireProject(projectId);
    const now = this.clock();
    const existing = (await this.db.conversations.bulkGet(conversationIds)).filter((c): c is Conversation => !!c).map((c) => c.id);
    if (!existing.length) return 0;
    await this.db.transaction('rw', this.db.projectConversations, this.db.projects, async () => {
      await this.db.projectConversations.bulkPut(existing.map((conversationId) => ({ projectId, conversationId, addedAt: now })));
      await this.db.projects.update(projectId, { updatedAt: now });
    });
    const what = existing.length === 1 ? 'a conversation' : `${existing.length} conversations`;
    await this.log('project.updated', actor, `Added ${what} to “${project.name}”`, { projectId });
    return existing.length;
  }

  async unassign(projectId: string, conversationIds: string[]): Promise<void> {
    await this.db.projectConversations.bulkDelete(conversationIds.map((c) => [projectId, c] as [string, string]));
    await this.db.projects.update(projectId, { updatedAt: this.clock() });
  }

  async projectIdsFor(conversationId: string): Promise<string[]> {
    return (await this.db.projectConversations.where('conversationId').equals(conversationId).toArray()).map((pc) => pc.projectId);
  }

  async conversationIdsFor(projectId: string): Promise<string[]> {
    return (await this.db.projectConversations.where('projectId').equals(projectId).toArray()).map((pc) => pc.conversationId);
  }

  /** Every project–conversation link, for views that hold the whole library in memory. */
  async allProjectLinks(): Promise<ProjectConversation[]> {
    return this.db.projectConversations.toArray();
  }

  async projectCounts(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    await this.db.projectConversations.each((pc) => counts.set(pc.projectId, (counts.get(pc.projectId) ?? 0) + 1));
    return counts;
  }

  async setProjectMemory(projectId: string, content: string, actor: Origin = 'user', note?: string): Promise<MemoryRevision> {
    const project = await this.requireProject(projectId);
    const now = this.clock();
    const next = parseOrThrow(projectSchema, { ...project, memory: content, updatedAt: now }, 'Project');
    const revision: MemoryRevision = { id: newId(), projectId, content, author: actor, note, createdAt: now };
    await this.db.transaction('rw', this.db.projects, this.db.memoryRevisions, async () => {
      await this.db.projects.put(next);
      await this.db.memoryRevisions.add(revision);
    });
    await this.log('project.memory', actor, `Updated the memory of “${project.name}”`, { projectId, entityId: revision.id });
    return revision;
  }

  async memoryRevisions(projectId: string): Promise<MemoryRevision[]> {
    return (await this.db.memoryRevisions.where('projectId').equals(projectId).sortBy('createdAt')).reverse();
  }

  /** Every memory revision of every project, newest first. */
  async allMemoryRevisions(): Promise<MemoryRevision[]> {
    return (await this.db.memoryRevisions.orderBy('createdAt').toArray()).reverse();
  }

  // ---------------------------------------------------------------- knowledge

  /**
   * Creates a knowledge item (or a highlight, when `messageId` is given). An identical item
   * (same type, content and source) is returned instead of creating a duplicate.
   */
  async createItem(input: NewItem, actor: Origin = input.origin ?? 'user'): Promise<CreateItemResult> {
    const now = this.clock();
    let anchor: KnowledgeItem['anchor'];
    let content = input.content;
    if (input.messageId) {
      if (!input.conversationId) throw new ModelValidationError('A highlight needs its conversation.');
      const conversation = await this.db.conversations.get(input.conversationId);
      const message = conversation?.messages.find((m) => m.id === input.messageId);
      if (!message) throw new ModelValidationError('That message is no longer in the library.');
      anchor = makeAnchor(message, input.passage);
      if (!content.trim()) content = anchor.quote;
    } else if (input.conversationId && !(await this.db.conversations.get(input.conversationId))) {
      throw new ModelValidationError('That conversation is no longer in the library.');
    }
    // A note may be only a name for now.
    if (!content.trim() && !(input.separate && input.title?.trim())) throw new ModelValidationError('Write something first.');
    if (input.projectId) await this.requireProject(input.projectId);
    const origin: Origin = input.origin ?? (anchor ? 'highlight' : actor);
    const human = origin === 'user' || origin === 'highlight';
    const contentHash = itemContentHash(input.type, content, input.conversationId);
    const existing = input.separate ? undefined : await this.db.items.where('contentHash').equals(contentHash).first();
    if (existing && existing.review !== 'rejected') {
      // Saving the same thing again from inside a project files the existing item there.
      if (input.projectId && !existing.projectId) {
        const filed = { ...existing, projectId: input.projectId, updatedAt: now };
        await this.db.items.put(filed);
        return { item: filed, duplicate: true };
      }
      return { item: existing, duplicate: true };
    }
    const item = parseOrThrow(
      knowledgeItemSchema,
      {
        id: newId(),
        type: input.type,
        title: input.title?.trim() || deriveTitle(content),
        content,
        comment: input.comment?.trim() || undefined,
        projectId: input.projectId,
        conversationId: input.conversationId,
        anchor,
        origin,
        extractor: input.extractor ?? (human ? MANUAL : undefined),
        confidence: input.confidence,
        // Anything a person made is approved; machine output waits for review.
        review: input.review ?? (human ? 'approved' : 'suggested'),
        status: input.status ?? (input.type === 'task' || input.type === 'question' ? 'open' : undefined),
        tags: input.tags,
        contentHash,
        createdAt: now,
        updatedAt: now,
      },
      'Item',
    );
    await this.db.items.add(item);
    await this.log('item.created', actor, `Added ${item.type} “${item.title}”`, { projectId: item.projectId, entityId: item.id });
    return { item, duplicate: false };
  }

  async highlight(input: {
    conversationId: string;
    messageId: string;
    type: HighlightType;
    passage?: string;
    comment?: string;
    projectId?: string;
  }): Promise<CreateItemResult> {
    return this.createItem({ ...input, content: '', origin: 'highlight' }, 'user');
  }

  async getItem(id: string): Promise<KnowledgeItem | undefined> {
    return this.db.items.get(id);
  }

  async listItems(filter: ItemFilter = {}): Promise<KnowledgeItem[]> {
    let rows: KnowledgeItem[];
    if (filter.projectId) rows = await this.db.items.where('projectId').equals(filter.projectId).toArray();
    else if (filter.conversationId) rows = await this.db.items.where('conversationId').equals(filter.conversationId).toArray();
    else rows = await this.db.items.toArray();
    return rows
      .filter(
        (i) =>
          (!filter.conversationId || i.conversationId === filter.conversationId) &&
          (!filter.type || i.type === filter.type) &&
          (!filter.review || i.review === filter.review) &&
          (filter.includeSuperseded || !i.supersededBy),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async updateItem(id: string, patch: ItemPatch, actor: Origin = 'user'): Promise<KnowledgeItem> {
    const prev = await this.db.items.get(id);
    if (!prev) throw new ModelValidationError('That item no longer exists.');
    if (patch.projectId) await this.requireProject(patch.projectId);
    const type = patch.type ?? prev.type;
    const content = patch.content ?? prev.content;
    const next = parseOrThrow(
      knowledgeItemSchema,
      { ...prev, ...patch, contentHash: itemContentHash(type, content, prev.conversationId), updatedAt: this.clock() },
      'Item',
    );
    await this.db.items.put(next);
    await this.log('item.updated', actor, `Updated ${next.type} “${next.title}”`, { projectId: next.projectId, entityId: id });
    return next;
  }

  /** Deletes an item and repairs the decision history around it. */
  async deleteItem(id: string, actor: Origin = 'user'): Promise<void> {
    const prev = await this.db.items.get(id);
    if (!prev) return;
    const now = this.clock();
    await this.db.transaction('rw', this.db.items, async () => {
      if (prev.supersedes) await this.db.items.update(prev.supersedes, { supersededBy: prev.supersededBy, updatedAt: now });
      if (prev.supersededBy) await this.db.items.update(prev.supersededBy, { supersedes: prev.supersedes, updatedAt: now });
      await this.db.items.delete(id);
    });
    await this.log('item.deleted', actor, `Deleted ${prev.type} “${prev.title}”`, { projectId: prev.projectId, entityId: id });
  }

  /**
   * Marks `oldId` as replaced by `replacementId`. History is never rewritten: both items
   * stay, and each points at the other. Only decisions can be superseded, and only once.
   */
  async supersede(oldId: string, replacementId: string, actor: Origin = 'user'): Promise<void> {
    if (oldId === replacementId) throw new ModelValidationError('A decision cannot replace itself.');
    const [prev, next] = await this.db.items.bulkGet([oldId, replacementId]);
    if (!prev || !next) throw new ModelValidationError('Both decisions must exist.');
    if (prev.type !== 'decision' || next.type !== 'decision') throw new ModelValidationError('Only decisions can be superseded.');
    if (prev.supersededBy) throw new ModelValidationError('That decision has already been replaced.');
    if (next.supersedes) throw new ModelValidationError('The new decision already replaces another one.');
    // Refuse loops: walk back from `prev` and make sure we never meet `next`.
    let cursor: KnowledgeItem | undefined = prev;
    const seen = new Set<string>();
    while (cursor?.supersedes && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      if (cursor.supersedes === next.id) throw new ModelValidationError('That would make a loop in the decision history.');
      cursor = await this.db.items.get(cursor.supersedes);
    }
    const now = this.clock();
    await this.db.transaction('rw', this.db.items, async () => {
      await this.db.items.update(oldId, { supersededBy: replacementId, updatedAt: now });
      await this.db.items.update(replacementId, { supersedes: oldId, updatedAt: now });
    });
    await this.log('item.superseded', actor, `“${next.title}” replaced “${prev.title}”`, {
      projectId: next.projectId ?? prev.projectId,
      entityId: replacementId,
    });
  }

  // ---------------------------------------------------------------- activity

  async recentActivity(limit = 30): Promise<Activity[]> {
    return this.db.activity.orderBy('at').reverse().limit(limit).toArray();
  }

  private async log(kind: ActivityKind, actor: Origin, summary: string, extra: { projectId?: string; entityId?: string } = {}): Promise<void> {
    try {
      const now = this.clock();
      // A note is saved every few words. Those saves are one thing you did, not fifty.
      const last = kind === 'item.updated' ? await this.db.activity.orderBy('at').last() : undefined;
      const same = last && last.kind === kind && last.entityId === extra.entityId && last.actor === actor && now - last.at < SAME_EDIT_MS;
      await this.db.activity.put({ id: same ? last.id : newId(), at: now, kind, actor, summary: summary.slice(0, 300), ...extra });
    } catch (error) {
      // Activity is a convenience log; a failed write must never undo the user's action.
      console.warn('YapShelf could not record activity', error);
    }
  }

  // ---------------------------------------------------------------- nesting

  /**
   * Puts a project inside another, or back at the top with `parentId: undefined`. Refuses to
   * make a project its own ancestor.
   */
  async moveProject(id: string, parentId: string | undefined, actor: Origin = 'user'): Promise<Project> {
    const prev = await this.requireProject(id);
    if (parentId !== undefined) {
      await this.requireProject(parentId);
      for (let at: string | undefined = parentId, hops = 0; at; hops++) {
        if (at === id || hops > 100) throw new ModelValidationError('A project cannot be placed inside itself.');
        at = (await this.db.projects.get(at))?.parentId;
      }
    }
    const next: Project = { ...prev, parentId, updatedAt: this.clock() };
    if (parentId === undefined) delete next.parentId;
    await this.db.projects.put(next);
    await this.log('project.updated', actor, `Moved “${prev.name}”`, { projectId: id, entityId: id });
    return next;
  }

  // ---------------------------------------------------------------- what you keep about a conversation

  async allMeta(): Promise<ConversationMeta[]> {
    return this.db.conversationMeta.toArray();
  }

  async getMeta(conversationId: string): Promise<ConversationMeta | undefined> {
    return this.db.conversationMeta.get(conversationId);
  }

  /** All tags in use, most used first. */
  async tagCounts(): Promise<{ tag: string; count: number }[]> {
    const counts = new Map<string, { tag: string; count: number }>();
    await this.db.conversationMeta.each((m) => {
      for (const tag of m.tags ?? []) {
        const e = counts.get(tag.toLowerCase());
        if (e) e.count++;
        else counts.set(tag.toLowerCase(), { tag, count: 1 });
      }
    });
    return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  /**
   * Changes the meta of one or more conversations in one transaction. `change` receives the
   * current row (or an empty one) and returns the new fields. A row left empty is deleted.
   * Ids that are not saved conversations are skipped.
   */
  async updateMeta(
    conversationIds: string[],
    change: (current: ConversationMeta) => Partial<Omit<ConversationMeta, 'conversationId' | 'updatedAt'>>,
  ): Promise<number> {
    if (!conversationIds.length) return 0;
    const now = this.clock();
    let touched = 0;
    await this.db.transaction('rw', [this.db.conversations, this.db.conversationMeta], async () => {
      const known = new Set((await this.db.conversations.bulkGet(conversationIds)).filter(Boolean).map((c) => c!.id));
      for (const id of new Set(conversationIds)) {
        if (!known.has(id)) continue;
        const current = (await this.db.conversationMeta.get(id)) ?? { conversationId: id, updatedAt: now };
        const merged: ConversationMeta = { ...current, ...change(current), conversationId: id, updatedAt: now };
        for (const key of ['favoritedAt', 'archivedAt', 'tags', 'note', 'bookmarks', 'links', 'group'] as const) {
          if (merged[key] === undefined) delete merged[key];
        }
        if (merged.tags) merged.tags = normalizeTags(merged.tags);
        const checked = parseOrThrow(conversationMetaSchema, merged, 'Conversation details');
        if (isMetaEmpty(checked)) await this.db.conversationMeta.delete(id);
        else await this.db.conversationMeta.put(checked);
        touched++;
      }
    });
    return touched;
  }

  setFavorite(ids: string[], favorite: boolean): Promise<number> {
    const at = this.clock();
    return this.updateMeta(ids, () => ({ favoritedAt: favorite ? at : undefined }));
  }

  archiveConversations(ids: string[], archived: boolean): Promise<number> {
    const at = this.clock();
    return this.updateMeta(ids, () => ({ archivedAt: archived ? at : undefined }));
  }

  addTags(ids: string[], tags: string[]): Promise<number> {
    return this.updateMeta(ids, (m) => ({ tags: normalizeTags([...(m.tags ?? []), ...tags]) }));
  }

  removeTag(ids: string[], tag: string): Promise<number> {
    const t = tag.toLowerCase();
    return this.updateMeta(ids, (m) => ({ tags: (m.tags ?? []).filter((x) => x.toLowerCase() !== t) }));
  }

  /** Renames a tag everywhere. Merges into the new name if some conversations already have it. */
  async renameTag(from: string, to: string): Promise<number> {
    const f = from.toLowerCase();
    const ids = (await this.db.conversationMeta.filter((m) => (m.tags ?? []).some((t) => t.toLowerCase() === f)).primaryKeys()) as string[];
    return this.updateMeta(ids, (m) => ({ tags: (m.tags ?? []).map((t) => (t.toLowerCase() === f ? to : t)) }));
  }

  /** Links two conversations. Nothing happens when they are linked already. */
  async linkChats(a: string, b: string): Promise<number> {
    if (a === b || (await this.getMeta(a))?.links?.includes(b) || (await this.getMeta(b))?.links?.includes(a)) return 0;
    return this.updateMeta([a], (m) => ({ links: [...(m.links ?? []), b] }));
  }

  /** Removes a link made by hand, whichever of the two holds it. */
  async unlinkChats(a: string, b: string): Promise<number> {
    let removed = 0;
    for (const [from, to] of [[a, b], [b, a]] as const) {
      if (!(await this.getMeta(from))?.links?.includes(to)) continue;
      removed += await this.updateMeta([from], (m) => ({ links: (m.links ?? []).filter((id) => id !== to) }));
    }
    return removed;
  }

  /** Puts conversations in a group on the graph, out of the one they were in. Without a name they are in none. */
  async groupChats(ids: string[], name: string | undefined): Promise<number> {
    const group = name?.trim().replace(/\s+/g, ' ');
    if (group === '') throw new Error('Name the group.');
    return this.updateMeta(ids, () => ({ group }));
  }

  /** Renames a group. Merges it into the new name if that group exists. */
  async renameGroup(from: string, to: string): Promise<number> {
    const f = from.toLowerCase();
    const ids = (await this.db.conversationMeta.filter((m) => m.group?.toLowerCase() === f).primaryKeys()) as string[];
    return this.groupChats(ids, to);
  }

  setNote(id: string, note: string): Promise<number> {
    return this.updateMeta([id], () => ({ note: note.trim() ? note : undefined }));
  }

  /** Adds a bookmark on a message, or removes it if that message is already bookmarked. */
  toggleBookmark(conversationId: string, messageId: string, label?: string): Promise<number> {
    const at = this.clock();
    return this.updateMeta([conversationId], (m) => {
      const marks = m.bookmarks ?? [];
      return marks.some((b) => b.messageId === messageId)
        ? { bookmarks: marks.filter((b) => b.messageId !== messageId) }
        : { bookmarks: [...marks, { id: newId(), messageId, label: label?.trim() || undefined, createdAt: at }] };
    });
  }

  // ---------------------------------------------------------------- prompt library

  async listPrompts(): Promise<Prompt[]> {
    return (await this.db.prompts.toArray()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async createPrompt(input: { title: string; body: string; tags?: string[]; source?: Prompt['source'] }): Promise<Prompt> {
    const now = this.clock();
    const tags = input.tags ? normalizeTags(input.tags) : undefined;
    const prompt = parseOrThrow(
      promptSchema,
      { id: newId(), title: input.title, body: input.body, tags: tags?.length ? tags : undefined, source: input.source, usedCount: 0, createdAt: now, updatedAt: now },
      'Prompt',
    );
    await this.db.prompts.add(prompt);
    return prompt;
  }

  async updatePrompt(id: string, patch: { title?: string; body?: string; tags?: string[] }): Promise<Prompt> {
    return this.db.transaction('rw', this.db.prompts, this.db.promptHistory, async () => {
      const prev = await this.db.prompts.get(id);
      if (!prev) throw new ModelValidationError('That prompt no longer exists.');
      const tags = patch.tags ? normalizeTags(patch.tags) : prev.tags;
      const next = parseOrThrow(promptSchema, { ...prev, ...patch, tags: tags?.length ? tags : undefined, updatedAt: this.clock() }, 'Prompt');
      if (prev.title !== next.title || prev.body !== next.body || JSON.stringify(prev.tags) !== JSON.stringify(next.tags)) {
        await this.db.promptHistory.add({ id: newId(), promptId: id, at: next.updatedAt, snapshot: prev });
      }
      await this.db.prompts.put(next);
      return next;
    });
  }

  async setPromptFavorite(id: string, favorite: boolean): Promise<void> {
    const now = this.clock();
    await this.db.prompts.where('id').equals(id).modify((p) => {
      if (favorite) p.favoritedAt = now;
      else delete p.favoritedAt;
      p.updatedAt = now;
    });
  }

  /** Counts a copy of the prompt as a use, so the ones you reach for float to the top. */
  async markPromptUsed(id: string): Promise<void> {
    const now = this.clock();
    await this.db.prompts.where('id').equals(id).modify((p) => {
      p.usedCount += 1;
      p.lastUsedAt = now;
    });
  }

  async deletePrompt(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.prompts, this.db.promptHistory, this.db.workflows, async () => {
      await this.db.promptHistory.where('promptId').equals(id).delete();
      for (const flow of await this.db.workflows.where('steps').equals(id).toArray()) {
        const steps = flow.steps.filter(step => step !== id);
        if (steps.length) await this.db.workflows.update(flow.id, { steps });
        else await this.db.workflows.delete(flow.id);
      }
      await this.db.prompts.delete(id);
    });
  }

  // ---------------------------------------------------------------- smart folders

  async listFolders(): Promise<SmartFolder[]> {
    return (await this.db.smartFolders.toArray()).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  async createFolder(input: { name: string; filter: FolderFilter }): Promise<SmartFolder> {
    const now = this.clock();
    const folder = parseOrThrow(smartFolderSchema, { id: newId(), name: input.name, filter: input.filter, createdAt: now, updatedAt: now }, 'Folder');
    await this.db.smartFolders.add(folder);
    return folder;
  }

  async updateFolder(id: string, patch: { name?: string; filter?: FolderFilter }): Promise<SmartFolder> {
    const prev = await this.db.smartFolders.get(id);
    if (!prev) throw new ModelValidationError('That folder no longer exists.');
    const next = parseOrThrow(smartFolderSchema, { ...prev, ...patch, updatedAt: this.clock() }, 'Folder');
    await this.db.smartFolders.put(next);
    return next;
  }

  async deleteFolder(id: string): Promise<void> {
    await this.db.smartFolders.delete(id);
  }

  // ---------------------------------------------------------------- diagrams

  /** Most recently changed first. */
  async listSketches(): Promise<Sketch[]> {
    return this.db.sketches.orderBy('updatedAt').reverse().toArray();
  }

  async createSketch(input: { title?: string; scene?: string } = {}): Promise<Sketch> {
    const now = this.clock();
    const sketch = parseOrThrow(
      sketchSchema,
      { id: newId(), title: input.title?.trim() || UNTITLED_SKETCH, scene: input.scene ?? emptyScene(), createdAt: now, updatedAt: now },
      'Diagram',
    );
    await this.db.sketches.add(sketch);
    return sketch;
  }

  async updateSketch(id: string, patch: { title?: string; scene?: string; thumb?: string }): Promise<Sketch> {
    return this.db.transaction('rw', this.db.sketches, async () => {
      const prev = await this.db.sketches.get(id);
      if (!prev) throw new ModelValidationError('That diagram no longer exists.');
      const title = patch.title === undefined ? prev.title : patch.title.trim() || UNTITLED_SKETCH;
      const next = parseOrThrow(sketchSchema, { ...prev, ...patch, title, updatedAt: this.clock() }, 'Diagram');
      await this.db.sketches.put(next);
      return next;
    });
  }

  async deleteSketch(id: string): Promise<void> {
    await this.db.sketches.delete(id);
  }

  // ---------------------------------------------------------------- snapshot

  async snapshot(): Promise<LibrarySnapshot> {
    const [conversations, projects, projectConversations, items, memoryRevisions, activity, meta, folders, prompts, sketches] = await Promise.all([
      this.db.conversations.toArray(),
      this.db.projects.toArray(),
      this.db.projectConversations.toArray(),
      this.db.items.toArray(),
      this.db.memoryRevisions.toArray(),
      this.db.activity.toArray(),
      this.db.conversationMeta.toArray(),
      this.db.smartFolders.toArray(),
      this.db.prompts.toArray(),
      this.db.sketches.toArray(),
    ]);
    return { conversations, projects, projectConversations, items, memoryRevisions, activity, meta, folders, prompts, sketches };
  }

  /**
   * Merges a backup's projects, knowledge and memory into the library. Rows are matched by
   * id; the copy updated most recently wins. Links to conversations or projects that are
   * not in the library are skipped. Save the backup's conversations first.
   */
  async mergeExtras(extras: LibraryExtras): Promise<{ projects: number; items: number }> {
    const result = { projects: 0, items: 0 };
    await this.db.transaction(
      'rw',
      [this.db.conversations, this.db.projects, this.db.projectConversations, this.db.items, this.db.memoryRevisions, this.db.conversationMeta, this.db.smartFolders, this.db.prompts, this.db.sketches],
      async () => {
        const prevProjects = await this.db.projects.bulkGet(extras.projects.map((p) => p.id));
        const projects = extras.projects.filter((p, i) => !prevProjects[i] || prevProjects[i]!.updatedAt < p.updatedAt);
        await this.db.projects.bulkPut(projects);
        result.projects = projects.length;
        const projectIds = new Set((await this.db.projects.toCollection().primaryKeys()) as string[]);
        const convIds = new Set((await this.db.conversations.toCollection().primaryKeys()) as string[]);
        await this.db.projectConversations.bulkPut(
          extras.projectConversations.filter((pc) => projectIds.has(pc.projectId) && convIds.has(pc.conversationId)),
        );
        const prevItems = await this.db.items.bulkGet(extras.items.map((i) => i.id));
        const items = extras.items
          .filter((it, i) => !prevItems[i] || prevItems[i]!.updatedAt < it.updatedAt)
          .map((it) => (it.projectId && !projectIds.has(it.projectId) ? { ...it, projectId: undefined } : it));
        await this.db.items.bulkPut(items);
        result.items = items.length;
        await this.db.memoryRevisions.bulkPut(extras.memoryRevisions.filter((r) => projectIds.has(r.projectId)));
        const metaIn = (extras.meta ?? []).filter((m) => convIds.has(m.conversationId));
        const prevMeta = await this.db.conversationMeta.bulkGet(metaIn.map((m) => m.conversationId));
        await this.db.conversationMeta.bulkPut(metaIn.filter((m, i) => !prevMeta[i] || prevMeta[i]!.updatedAt < m.updatedAt));
        const promptsIn = extras.prompts ?? [];
        const prevPrompts = await this.db.prompts.bulkGet(promptsIn.map((p) => p.id));
        await this.db.prompts.bulkPut(promptsIn.filter((p, i) => !prevPrompts[i] || prevPrompts[i]!.updatedAt < p.updatedAt));
        const sketchesIn = extras.sketches ?? [];
        const prevSketches = await this.db.sketches.bulkGet(sketchesIn.map((s) => s.id));
        await this.db.sketches.bulkPut(sketchesIn.filter((s, i) => !prevSketches[i] || prevSketches[i]!.updatedAt < s.updatedAt));
        const foldersIn = extras.folders ?? [];
        const prevFolders = await this.db.smartFolders.bulkGet(foldersIn.map((f) => f.id));
        await this.db.smartFolders.bulkPut(foldersIn.filter((f, i) => !prevFolders[i] || prevFolders[i]!.updatedAt < f.updatedAt));
      },
    );
    return result;
  }

  private async requireProject(id: string): Promise<Project> {
    const p = await this.db.projects.get(id);
    if (!p) throw new ModelValidationError('That project no longer exists.');
    return p;
  }
}
