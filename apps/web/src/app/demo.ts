import { Repository } from '@yapshelf/core/db';
import { conversationId, SCHEMA_VERSION, type Conversation } from '@yapshelf/core/schema';
import { linkTo } from '@yapshelf/core/notes';
import { DEMO_CONVERSATIONS, DEMO_ITEMS, DEMO_PROJECT_PREFIX, DEMO_PROJECTS, DEMO_SUPERSEDES, type DemoConversation } from './demo-data';
import { DEMO_DIAGRAMS, DEMO_GROUP, DEMO_LINKS, DEMO_NOTES, DEMO_PROMPTS, DEMO_STARS, DEMO_TAGS, sceneOf } from './demo-extras';
import { DEMO_ELEMENT } from './demo-scene';

/** Every demo conversation's source id starts with this, and every demo item carries DEMO_TAG. */
export const DEMO_SOURCE_PREFIX = 'demo-';
export const DEMO_TAG = 'demo';

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export interface DemoSummary {
  conversations: number;
  projects: number;
  items: number;
  diagrams: number;
  prompts: number;
}

export function isDemoConversationId(id: string): boolean {
  const sourceId = id.slice(id.indexOf(':') + 1);
  return sourceId.startsWith(DEMO_SOURCE_PREFIX);
}

/** Builds the demo conversations, dated relative to `now`. Pure; validated by `repo.save`. */
export function buildDemoConversations(now: number): Conversation[] {
  return DEMO_CONVERSATIONS.map((c) => toConversation(c, now));
}

function toConversation(c: DemoConversation, now: number): Conversation {
  const sourceId = `${DEMO_SOURCE_PREFIX}${c.key}`;
  const start = now - c.daysAgo * DAY;
  const messages = c.turns.map((content, i) => ({
    id: `${sourceId}-m${i + 1}`,
    role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
    content,
    createdAt: start + i * 3 * MINUTE,
    model: i % 2 === 1 ? c.model : undefined,
  }));
  const last = messages[messages.length - 1]?.createdAt ?? start;
  return {
    id: conversationId(c.provider, sourceId),
    provider: c.provider,
    sourceId,
    kind: 'conversation',
    title: c.title,
    createdAt: start,
    updatedAt: last,
    savedAt: last + MINUTE,
    capturedVia: 'export',
    messages,
    schemaVersion: SCHEMA_VERSION,
  };
}

export async function hasDemoData(repo: Repository): Promise<boolean> {
  const conversations = await repo.all();
  return conversations.some((c) => isDemoConversationId(c.id));
}

/**
 * Adds the demo library: conversations, projects with memory, highlights, knowledge, a replaced
 * decision, notes, diagrams, prompts, and the links, group, tags and stars between them. Uses Repository methods only. Running it again replaces the old demo.
 */
export async function seedDemoLibrary(repo: Repository, now = Date.now()): Promise<DemoSummary> {
  await removeDemoLibrary(repo);
  // Write each step "as of" a time in the past, so dates in the demo read naturally.
  const at = (ms: number) => new Repository(repo.database, () => ms);

  const conversations = buildDemoConversations(now);
  await at(now - 45 * DAY).save(conversations, 'import');
  const byKey = new Map(DEMO_CONVERSATIONS.map((c, i) => [c.key, conversations[i]!]));

  const projectIds = new Map<string, string>();
  for (const p of DEMO_PROJECTS) {
    const firstDay = Math.max(...p.conversations.map((k) => DEMO_CONVERSATIONS.find((c) => c.key === k)?.daysAgo ?? 0));
    const project = await at(now - firstDay * DAY).createProject({ name: p.name, description: p.description, color: p.color, memory: p.memory });
    projectIds.set(p.key, project.id);
    await at(now - firstDay * DAY + MINUTE).assign(
      project.id,
      p.conversations.map((k) => byKey.get(k)!.id),
    );
  }

  const itemIds = new Map<string, string>();
  for (const item of DEMO_ITEMS) {
    const conversation = item.source ? byKey.get(item.source.conversation) : undefined;
    const message = item.source && conversation ? conversation.messages[item.source.turn] : undefined;
    if (item.source && !message) throw new Error(`Demo item ${item.key} points at a missing message`);
    const when = (message?.createdAt ?? now - 2 * DAY) + 5 * MINUTE;
    const { item: created } = await at(when).createItem({
      type: item.type,
      title: item.title,
      content: item.content ?? '',
      comment: item.comment,
      projectId: item.project ? projectIds.get(item.project) : undefined,
      conversationId: conversation?.id,
      messageId: message?.id,
      passage: item.source?.passage,
      origin: message ? 'highlight' : 'user',
      tags: [DEMO_TAG],
    });
    itemIds.set(item.key, created.id);
  }

  for (const [oldKey, newKey] of DEMO_SUPERSEDES) {
    const replacement = await repo.getItem(itemIds.get(newKey)!);
    await at((replacement?.createdAt ?? now) + MINUTE).supersede(itemIds.get(oldKey)!, itemIds.get(newKey)!);
  }

  await addExtras(repo, now, (key) => byKey.get(key)!, (key) => projectIds.get(key)!);
  return {
    conversations: conversations.length,
    projects: DEMO_PROJECTS.length,
    items: DEMO_ITEMS.length + DEMO_NOTES.length,
    diagrams: DEMO_DIAGRAMS.length,
    prompts: DEMO_PROMPTS.length,
  };
}

async function addExtras(repo: Repository, now: number, chat: (key: string) => Conversation, projectId: (key: string) => string): Promise<void> {
  const at = (daysAgo: number) => new Repository(repo.database, () => now - daysAgo * DAY);
  const ids = (keys: readonly string[]) => keys.map((key) => chat(key).id);

  const diagrams = new Map<string, { id: string; title: string }>();
  for (const diagram of DEMO_DIAGRAMS) {
    const { scene, thumb } = sceneOf(diagram, (key) => addressOf(linkTo('conversations', chat(key).id, key)));
    const { id } = await at(diagram.daysAgo).createSketch({ title: diagram.title, scene });
    if (thumb) await at(diagram.daysAgo).updateSketch(id, { thumb });
    diagrams.set(diagram.key, { id, title: diagram.title });
  }

  for (const note of DEMO_NOTES) {
    const content = note.content.replace(/\{\{(chat|diagram):([\w-]+)\}\}/g, (_, kind: string, key: string) => {
      const to = kind === 'chat' ? chat(key) : diagrams.get(key)!;
      return linkTo(kind === 'chat' ? 'conversations' : 'diagrams', to.id, to.title);
    });
    await at(note.daysAgo).createItem({
      type: 'note',
      title: note.title,
      content,
      conversationId: note.chat && chat(note.chat).id,
      projectId: note.project && projectId(note.project),
      tags: [DEMO_TAG],
    });
  }

  for (const [a, b] of DEMO_LINKS) await repo.linkChats(chat(a).id, chat(b).id);
  await repo.groupChats(ids(DEMO_GROUP.chats), DEMO_GROUP.name);
  for (const [tag, keys] of Object.entries(DEMO_TAGS)) await repo.addTags(ids(keys), [tag]);
  await repo.setFavorite(ids(DEMO_STARS), true);
  for (const prompt of DEMO_PROMPTS) await repo.createPrompt({ ...prompt, tags: [DEMO_TAG] });
}

/** The address in a Markdown link. */
const addressOf = (link: string): string => link.slice(link.lastIndexOf('](') + 2, -1);

/**
 * Removes everything the demo added and nothing else: items and prompts tagged `demo`, projects whose
 * description marks them as demo projects (with their memory), diagrams with sample shapes, and demo
 * conversations with their links and tags.
 */
export async function removeDemoLibrary(repo: Repository): Promise<DemoSummary> {
  const items = (await repo.listItems({ includeSuperseded: true })).filter((i) => i.tags?.includes(DEMO_TAG));
  for (const item of items) await repo.deleteItem(item.id);
  const projects = (await repo.listProjects({ includeArchived: true })).filter((p) => p.description?.startsWith(DEMO_PROJECT_PREFIX));
  for (const project of projects) await repo.deleteProject(project.id, { deleteItems: false });
  const conversations = (await repo.all()).filter((c) => isDemoConversationId(c.id));
  await repo.delete(conversations.map((c) => c.id));
  const diagrams = (await repo.listSketches()).filter((s) => s.scene.includes(`"${DEMO_ELEMENT}`));
  for (const { id } of diagrams) await repo.deleteSketch(id);
  const prompts = (await repo.listPrompts()).filter((p) => p.tags?.includes(DEMO_TAG));
  for (const { id } of prompts) await repo.deletePrompt(id);
  return { conversations: conversations.length, projects: projects.length, items: items.length, diagrams: diagrams.length, prompts: prompts.length };
}
