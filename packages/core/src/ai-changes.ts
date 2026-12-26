import { z } from 'zod';
import type { Repository } from './db';
import { BOX_COLOURS, BOX_SHAPES, drawScene } from './draw-scene';
import { LIMITS_V2, ModelValidationError, normalizeText, PROMPT_LIMITS, type ConversationMeta } from './model';
import { LINK_KINDS, linksIn, linkTo, type LibraryLink } from './notes';
import { SKETCH_LIMITS } from './sketches';

/**
 * What an AI app may arrange through MCP: link things, tag, group, star and file chats, and add a
 * prompt, a diagram or a project. None of this changes what you wrote or takes anything away, so it
 * happens right away, and each change can be taken back. Knowledge an AI app writes is different: it
 * waits for your review (see `inbox.ts`). Archiving and deleting are not offered at all.
 */

const text = (max: number) => z.string().trim().min(1).max(max);
const conversationId = z.string().min(3).max(260);
const boxId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const linkSchema = z.object({ kind: z.enum(LINK_KINDS), id: z.string().min(1).max(260) });
export const DRAWING_LIMITS = { boxes: 60, arrows: 120, text: 120, label: 60 } as const;

const tagList = z.array(text(LIMITS_V2.tagLength)).min(1).max(LIMITS_V2.tagsPerConversation);

/** What every entry of the inbox starts with. */
export const entryHead = {
  id: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  at: z.number().int().nonnegative(),
  client: z.string().max(80).optional(),
};

const ALWAYS = new Set(['id', 'at', 'client', 'op', 'conversationIds']);
const organizeSchema = z
  .object({
    ...entryHead,
    op: z.literal('organize'),
    conversationIds: z.array(conversationId).min(1).max(100),
    addTags: tagList.optional(),
    removeTags: tagList.optional(),
    favorite: z.boolean().optional(),
    /** The group on the graph. `null` takes the chats out of theirs. */
    group: text(LIMITS_V2.groupNameLength).nullable().optional(),
    projectId: z.string().min(8).max(64).optional(),
    /** For a project that was asked for just before and has no id yet. */
    projectName: text(LIMITS_V2.nameLength).optional(),
    removeFromProjectId: z.string().min(8).max(64).optional(),
  })
  .refine((e) => Object.entries(e).some(([key, value]) => !ALWAYS.has(key) && value !== undefined), 'Nothing to change');

export const changeSchemas = [
  z.object({ ...entryHead, op: z.literal('link'), from: linkSchema, to: linkSchema, remove: z.boolean().optional() }),
  organizeSchema,
  z.object({
    ...entryHead,
    op: z.literal('create_prompt'),
    prompt: z.object({ title: text(PROMPT_LIMITS.title), body: text(PROMPT_LIMITS.body), tags: z.array(text(PROMPT_LIMITS.tagLength)).max(PROMPT_LIMITS.tags).optional() }),
  }),
  z.object({
    ...entryHead,
    op: z.literal('create_diagram'),
    diagram: z
      .object({
        title: text(SKETCH_LIMITS.title),
        direction: z.enum(['right', 'down']).optional(),
        boxes: z
          .array(
            z.object({
              id: boxId,
              text: text(DRAWING_LIMITS.text),
              colour: z.enum(BOX_COLOURS).optional(),
              shape: z.enum(BOX_SHAPES).optional(),
              link: linkSchema.optional(),
            }),
          )
          .min(1)
          .max(DRAWING_LIMITS.boxes),
        arrows: z.array(z.object({ from: boxId, to: boxId, label: text(DRAWING_LIMITS.label).optional() })).max(DRAWING_LIMITS.arrows),
      })
      .refine((d) => new Set(d.boxes.map((b) => b.id)).size === d.boxes.length, 'Two boxes have the same id')
      .refine((d) => d.arrows.every((a) => [a.from, a.to].every((id) => d.boxes.some((b) => b.id === id))), 'An arrow goes to a box that is not there'),
  }),
] as const;
export type ChangeRequest = z.infer<(typeof changeSchemas)[number]>;

interface ChatBefore {
  id: string;
  added: string[];
  removed: string[];
  group?: { was?: string; is?: string };
  star?: { was?: number };
}

/** What takes a change back. It touches only what the change touched, so your own work since then stays. */
export type Undo =
  | { kind: 'link'; from: LibraryLink; to: LibraryLink; remove: boolean }
  | { kind: 'chats'; chats: ChatBefore[]; filed?: { projectId: string; ids: string[] }; unfiled?: { projectId: string; ids: string[] } }
  | { kind: 'prompt' | 'diagram' | 'project'; id: string };

export interface AiChange {
  /** The id of the inbox entry. */
  id: string;
  at: number;
  /** The AI app, as it named itself. */
  client?: string;
  /** What happened, in words. */
  text: string;
  undo: Undo;
}
export type Done = Pick<AiChange, 'text' | 'undo'>;

const quoted = (title: string) => `“${title}”`;
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? ''));

// ------------------------------------------------------------------ links

const RELATED = /(?:^|\n\n)Related: ((?:\[[^\]\n]*\]\([^)\s]+\)(?:, )?)+)$/;

/** The links on the last line of a note, where an AI app may add one, and the note without that line. */
function relatedOf(content: string): { rest: string; links: string[] } {
  const found = RELATED.exec(content);
  if (!found) return { rest: content, links: [] };
  return { rest: content.slice(0, found.index), links: found[1]!.match(/\[[^\]\n]*\]\([^)\s]+\)/g) ?? [] };
}

async function titleOf(repo: Repository, { kind, id }: LibraryLink): Promise<string> {
  const what = kind === 'conversations' ? await repo.get(id) : kind === 'notes' ? await repo.getItem(id) : (await repo.listSketches()).find((s) => s.id === id);
  if (!what) throw new ModelValidationError('One of the two is no longer in the library.');
  return what.title;
}

/** Links two things. Two chats are linked to each other; anything else is linked from the note. Returns nothing when it was so already. */
async function link(repo: Repository, a: LibraryLink, b: LibraryLink, remove: boolean): Promise<Done | undefined> {
  const [from, to] = a.kind !== 'notes' && b.kind === 'notes' ? [b, a] : [a, b];
  const [name, other] = [await titleOf(repo, from), await titleOf(repo, to)];
  const done: Done = {
    text: remove ? `Took away the link between ${quoted(name)} and ${quoted(other)}` : `Linked ${quoted(name)} and ${quoted(other)}`,
    undo: { kind: 'link', from, to, remove: !remove },
  };
  if (from.id === to.id) throw new ModelValidationError('A thing cannot be linked to itself.');
  if (from.kind === 'conversations' && to.kind === 'conversations') {
    return (await (remove ? repo.unlinkChats(from.id, to.id) : repo.linkChats(from.id, to.id))) ? done : undefined;
  }
  if (from.kind !== 'notes') throw new ModelValidationError('A diagram is linked by its shapes or from a note.');
  const { content } = (await repo.getItem(from.id))!;
  const points = (words: string) => linksIn(words).some((l) => l.kind === to.kind && l.id === to.id);
  const { rest, links } = relatedOf(content);
  if (points(content) !== remove) return undefined;
  if (remove && !links.some(points)) throw new ModelValidationError('That link is in the words of the note so only you can take it out.');
  const next = remove ? links.filter((l) => !points(l)) : [...links, linkTo(to.kind, to.id, other)];
  await repo.updateItem(from.id, { content: next.length ? `${rest}${rest ? '\n\n' : ''}Related: ${next.join(', ')}` : rest }, 'mcp');
  return done;
}

// ------------------------------------------------------------------ chats

const has = (tags: readonly string[] | undefined, tag: string) => !!tags?.some((t) => t.toLowerCase() === tag.toLowerCase());

async function organize(repo: Repository, asked: z.infer<typeof organizeSchema>): Promise<Done | undefined> {
  const { addTags = [], removeTags = [], favorite, group, projectId, projectName, removeFromProjectId } = asked;
  const chats = (await Promise.all([...new Set(asked.conversationIds)].map((id) => repo.get(id)))).filter((c) => c !== undefined);
  if (!chats.length) throw new ModelValidationError('None of these chats are in the library.');
  const projects = await repo.listProjects({ includeArchived: true });
  const project = projects.find((p) => p.id === projectId || (projectName && normalizeText(p.name) === normalizeText(projectName)));
  const left = projects.find((p) => p.id === removeFromProjectId);
  if (((projectId || projectName) && !project) || (removeFromProjectId && !left)) throw new ModelValidationError('That project is no longer in the library.');

  const before: ChatBefore[] = [];
  const change = (meta: ConversationMeta) => {
    const added = addTags.filter((t) => !has(meta.tags, t));
    const removed = (meta.tags ?? []).filter((t) => has(removeTags, t));
    const was: ChatBefore = { id: meta.conversationId, added, removed };
    if (group !== undefined && (group ?? undefined) !== meta.group) was.group = { was: meta.group, is: group ?? undefined };
    if (favorite !== undefined && favorite !== (meta.favoritedAt !== undefined)) was.star = { was: meta.favoritedAt };
    before.push(was);
    return {
      ...(added.length || removed.length ? { tags: [...(meta.tags ?? []).filter((t) => !has(removeTags, t)), ...added] } : {}),
      ...(was.group ? { group: was.group.is } : {}),
      ...(was.star ? { favoritedAt: favorite ? repo.now() : undefined } : {}),
    };
  };
  const ids = chats.map((c) => c.id);
  if (addTags.length || removeTags.length || favorite !== undefined || group !== undefined) await repo.updateMeta(ids, change);
  const inProject = async (id: string) => new Set(await repo.conversationIdsFor(id));
  const filed = project ? ids.filter(((there) => (id: string) => !there.has(id))(await inProject(project.id))) : [];
  const unfiled = left ? ids.filter(((there) => (id: string) => there.has(id))(await inProject(left.id))) : [];
  if (project && filed.length) await repo.assign(project.id, filed, 'mcp');
  if (left && unfiled.length) await repo.unassign(left.id, unfiled);

  const touched = before.filter((b) => b.added.length || b.removed.length || b.group || b.star);
  if (!touched.length && !filed.length && !unfiled.length) return undefined;
  const what = [
    addTags.length && `tagged ${list(addTags)}`,
    removeTags.length && `without the tag ${list(removeTags)}`,
    favorite !== undefined && (favorite ? 'starred' : 'without a star'),
    group !== undefined && (group === null ? 'in no group' : `in the group ${group}`),
    project && `in the project ${project.name}`,
    left && `out of the project ${left.name}`,
  ].filter((w): w is string => !!w);
  return {
    text: `Arranged ${chats.length === 1 ? quoted(chats[0]!.title) : `${chats.length} chats`}: ${what.join(', ')}`,
    undo: {
      kind: 'chats',
      chats: touched,
      ...(project && filed.length ? { filed: { projectId: project.id, ids: filed } } : {}),
      ...(left && unfiled.length ? { unfiled: { projectId: left.id, ids: unfiled } } : {}),
    },
  };
}

// ------------------------------------------------------------------ all of them

/** Does what was asked. Returns nothing when the library was like that already, and throws when it may not or cannot be done. */
export async function applyChange(repo: Repository, asked: ChangeRequest): Promise<Done | undefined> {
  switch (asked.op) {
    case 'link':
      return link(repo, asked.from, asked.to, asked.remove === true);
    case 'organize':
      return organize(repo, asked);
    case 'create_prompt': {
      const { id, title } = await repo.createPrompt(asked.prompt);
      return { text: `Added the prompt ${quoted(title)}`, undo: { kind: 'prompt', id } };
    }
    case 'create_diagram': {
      const { title, direction, boxes, arrows } = asked.diagram;
      const linked = await Promise.all(
        boxes.map(async ({ link: to, ...box }) => ({
          ...box,
          ...(to ? { link: /\((.+)\)$/.exec(linkTo(to.kind, to.id, await titleOf(repo, to)))![1]! } : {}),
        })),
      );
      const { id } = await repo.createSketch({ title, scene: drawScene({ boxes: linked, arrows, direction }) });
      return { text: `Drew the diagram ${quoted(title)}`, undo: { kind: 'diagram', id } };
    }
  }
}

/** Takes a change back. Throws, in words for the person, when it no longer can. */
export async function undoChange(repo: Repository, { undo }: Pick<AiChange, 'undo'>): Promise<void> {
  const since = (one: { createdAt: number; updatedAt: number } | undefined, what: string) => {
    if (one && one.updatedAt !== one.createdAt) throw new ModelValidationError(`You changed it since so the ${what} stays. Delete it yourself if you do not want it.`);
    return one !== undefined;
  };
  switch (undo.kind) {
    case 'link':
      await link(repo, undo.from, undo.to, undo.remove);
      return;
    case 'chats': {
      const before = new Map(undo.chats.map((c) => [c.id, c]));
      await repo.updateMeta([...before.keys()], (meta) => {
        const was = before.get(meta.conversationId)!;
        const kept = (meta.tags ?? []).filter((t) => !has(was.added, t));
        return {
          tags: [...kept, ...was.removed],
          ...(was.group && meta.group === was.group.is ? { group: was.group.was } : {}),
          ...(was.star ? { favoritedAt: was.star.was } : {}),
        };
      });
      if (undo.filed) await repo.unassign(undo.filed.projectId, undo.filed.ids);
      if (undo.unfiled) await repo.assign(undo.unfiled.projectId, undo.unfiled.ids);
      return;
    }
    case 'prompt':
      if (since((await repo.listPrompts()).find((p) => p.id === undo.id), 'prompt')) await repo.deletePrompt(undo.id);
      return;
    case 'diagram':
      if (since((await repo.listSketches()).find((s) => s.id === undo.id), 'diagram')) await repo.deleteSketch(undo.id);
      return;
    case 'project': {
      const inside = (await repo.conversationIdsFor(undo.id)).length + (await repo.listItems({ projectId: undo.id })).length + (await repo.memoryRevisions(undo.id)).length;
      if (inside) throw new ModelValidationError('The project has something in it so it stays. Delete it yourself if you do not want it.');
      await repo.deleteProject(undo.id);
    }
  }
}
