import { z } from 'zod';
import type { Conversation } from './schema';
import {
  activitySchema,
  conversationMetaSchema,
  knowledgeItemSchema,
  memoryRevisionSchema,
  projectConversationSchema,
  projectSchema,
  promptSchema,
  smartFolderSchema,
  type Activity,
  type ConversationMeta,
  type KnowledgeItem,
  type MemoryRevision,
  type Project,
  type ProjectConversation,
  type Prompt,
  type SmartFolder,
} from './model';
import { Connections } from './connections';
import { sketchSchema, type Sketch } from './sketches';

/**
 * Everything in a YapShelf library, as plain data. This is the shape of a v2 backup, the
 * file the MCP server reads, and the input to the pure functions in search, context and
 * knowledge, so the extension, the web workspace and MCP all share one model.
 */
export interface LibrarySnapshot {
  conversations: Conversation[];
  projects: Project[];
  projectConversations: ProjectConversation[];
  items: KnowledgeItem[];
  memoryRevisions: MemoryRevision[];
  activity?: Activity[];
  /** Favourites, archive, tags, notes and bookmarks (data model 3). Absent in older backups. */
  meta?: ConversationMeta[];
  /** Saved library views (data model 4). */
  folders?: SmartFolder[];
  /** The prompt library (data model 5). */
  prompts?: Prompt[];
  /** The diagrams you drew (data model 6). */
  sketches?: Sketch[];
}

export type LibraryExtras = Omit<LibrarySnapshot, 'conversations'>;

export function emptySnapshot(): LibrarySnapshot {
  return { conversations: [], projects: [], projectConversations: [], items: [], memoryRevisions: [], activity: [], meta: [], folders: [], prompts: [], sketches: [] };
}

/** Validates the non-conversation parts of a snapshot, dropping (and counting) bad rows. */
export function validateExtras(input: Partial<Record<keyof LibraryExtras, unknown>>): {
  extras: LibraryExtras;
  skipped: number;
} {
  let skipped = 0;
  const keep = <T>(schema: z.ZodType<T>, rows: unknown): T[] => {
    if (!Array.isArray(rows)) return [];
    const out: T[] = [];
    for (const row of rows) {
      const r = schema.safeParse(row);
      if (r.success) out.push(r.data);
      else skipped++;
    }
    return out;
  };
  const extras: LibraryExtras = {
    projects: keep(projectSchema, input.projects),
    projectConversations: keep(projectConversationSchema, input.projectConversations),
    items: keep(knowledgeItemSchema, input.items),
    memoryRevisions: keep(memoryRevisionSchema, input.memoryRevisions),
    activity: keep(activitySchema, input.activity),
    meta: keep(conversationMetaSchema, input.meta),
    folders: keep(smartFolderSchema, input.folders),
    prompts: keep(promptSchema, input.prompts),
    sketches: keep(sketchSchema, input.sketches),
  };
  return { extras, skipped };
}

/** Lookup helpers over a snapshot, built once and reused by search, context and MCP. */
export class LibraryView {
  readonly conversationsById: Map<string, Conversation>;
  readonly projectsById: Map<string, Project>;
  readonly itemsById: Map<string, KnowledgeItem>;
  private readonly convsByProject = new Map<string, string[]>();
  private readonly projectsByConv = new Map<string, string[]>();
  private tied?: Connections;

  constructor(readonly snapshot: LibrarySnapshot) {
    this.conversationsById = new Map(snapshot.conversations.map((c) => [c.id, c]));
    this.projectsById = new Map(snapshot.projects.map((p) => [p.id, p]));
    this.itemsById = new Map(snapshot.items.map((i) => [i.id, i]));
    for (const pc of snapshot.projectConversations) {
      if (!this.conversationsById.has(pc.conversationId)) continue;
      this.convsByProject.set(pc.projectId, [...(this.convsByProject.get(pc.projectId) ?? []), pc.conversationId]);
      this.projectsByConv.set(pc.conversationId, [...(this.projectsByConv.get(pc.conversationId) ?? []), pc.projectId]);
    }
  }

  /** How the things in the library hang together. Worked out when first asked for. */
  get connections(): Connections {
    return (this.tied ??= new Connections(this.snapshot));
  }

  conversationIdsFor(projectId: string): string[] {
    return this.convsByProject.get(projectId) ?? [];
  }

  projectIdsFor(conversationId: string): string[] {
    return this.projectsByConv.get(conversationId) ?? [];
  }

  /** Items that belong to a project directly, or come from one of its conversations. */
  itemsFor(projectId: string): KnowledgeItem[] {
    const convs = new Set(this.conversationIdsFor(projectId));
    return this.snapshot.items.filter(
      (i) => i.projectId === projectId || (!i.projectId && i.conversationId !== undefined && convs.has(i.conversationId)),
    );
  }
}
