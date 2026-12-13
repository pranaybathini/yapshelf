import { Repository } from '@yapshelf/core/db';
import { conversationId, SCHEMA_VERSION, type Conversation } from '@yapshelf/core/schema';
import { DEMO_CONVERSATIONS, DEMO_ITEMS, DEMO_PROJECT_PREFIX, DEMO_PROJECTS, DEMO_SUPERSEDES, type DemoConversation } from './demo-data';

/** Every demo conversation's source id starts with this, and every demo item carries DEMO_TAG. */
export const DEMO_SOURCE_PREFIX = 'demo-';
export const DEMO_TAG = 'demo';

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export interface DemoSummary {
  conversations: number;
  projects: number;
  items: number;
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
 * Adds the demo library: conversations, projects with memory, highlights, knowledge and a
 * replaced decision. Uses Repository methods only. Running it again replaces the old demo.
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

  return { conversations: conversations.length, projects: DEMO_PROJECTS.length, items: DEMO_ITEMS.length };
}

/**
 * Removes everything the demo added and nothing else: items tagged `demo`, projects whose
 * description marks them as demo projects (with their memory), and demo conversations.
 */
export async function removeDemoLibrary(repo: Repository): Promise<DemoSummary> {
  const items = (await repo.listItems({ includeSuperseded: true })).filter((i) => i.tags?.includes(DEMO_TAG));
  for (const item of items) await repo.deleteItem(item.id);
  const projects = (await repo.listProjects({ includeArchived: true })).filter((p) => p.description?.startsWith(DEMO_PROJECT_PREFIX));
  for (const project of projects) await repo.deleteProject(project.id, { deleteItems: false });
  const conversations = (await repo.all()).filter((c) => isDemoConversationId(c.id));
  await repo.delete(conversations.map((c) => c.id));
  return { conversations: conversations.length, projects: projects.length, items: items.length };
}
