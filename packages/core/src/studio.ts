import type { Prompt } from './model';
import type { YapShelfDB } from './db';

export interface Revision {
  id: string;
  promptId: string;
  at: number;
  snapshot: Prompt;
}
export interface Workflow {
  id: string;
  title: string;
  steps: string[];
}
export interface Branch {
  id: string;
  conversationId: string;
  messageId: string;
  title: string;
  turns: { role: 'user' | 'assistant'; content: string }[];
  at: number;
}

export async function saveBranch(db: YapShelfDB, branch: Branch) {
  await db.transaction('rw', db.conversations, db.branches, async () => {
    const chat = await db.conversations.get(branch.conversationId);
    if (!chat?.messages.some((m) => m.id === branch.messageId)) throw Error('Source message unavailable.');
    if (!branch.title.trim() || !branch.turns.length || branch.turns.some((t) => !t.content.trim()))
      throw Error('Name the branch and complete each turn.');
    await db.branches.put(branch);
  });
}
export async function saveWorkflow(db: YapShelfDB, flow: Workflow) {
  await db.transaction('rw', db.prompts, db.workflows, async () => {
    if (!flow.title.trim() || !flow.steps.length) throw Error('Name the collection and add a step.');
    if ((await db.prompts.bulkGet(flow.steps)).some((p) => !p)) throw Error('A prompt has been removed.');
    await db.workflows.put(flow);
  });
}

export interface StudioData {
  branches: Branch[];
  workflows: Workflow[];
  history: Revision[];
}
export async function readStudio(db: YapShelfDB): Promise<StudioData> {
  const [branches, workflows, history] = await Promise.all([
    db.branches.toArray(),
    db.workflows.toArray(),
    db.promptHistory.toArray(),
  ]);
  return { branches, workflows, history };
}
export async function mergeStudio(db: YapShelfDB, data: StudioData) {
  return db.transaction('rw', [db.branches, db.workflows, db.promptHistory, db.prompts, db.conversations], async () => {
    const prompts = new Set(await db.prompts.toCollection().primaryKeys());
    for (const b of data.branches) {
      const chat = await db.conversations.get(b.conversationId);
      const current = await db.branches.get(b.id);
      if (chat?.messages.some((m) => m.id === b.messageId) && (!current || current.at < b.at)) await db.branches.put(b);
    }
    for (const flow of data.workflows) {
      if (flow.steps.every((id) => prompts.has(id)) && !(await db.workflows.get(flow.id))) await db.workflows.add(flow);
    }
    for (const rev of data.history) {
      if (prompts.has(rev.promptId) && rev.snapshot.id === rev.promptId && !(await db.promptHistory.get(rev.id)))
        await db.promptHistory.add(rev);
    }
  });
}
