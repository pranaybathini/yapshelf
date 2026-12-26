import { undoChange } from '../../src/ai-changes';
import { Repository, YapShelfDB } from '../../src/db';
import { applyInbox, INBOX_FORMAT } from '../../src/inbox';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { linksIn } from '../../src/notes';
import { sketchArrows, sketchLinks, sketchText } from '../../src/sketches';
import { chatgptExport } from '../fixtures/data';

const base = parseChatGptExport(chatgptExport, 1).conversations[0]!;
const chat = (n: number) => ({ ...base, id: `chatgpt:c${n}`, sourceId: `c${n}`, title: `Chat ${n}`, url: `https://chatgpt.com/c/c${n}` });
let n = 0;
let made = 0;
const entry = (over: Record<string, unknown>) => ({ id: `entry-${String(++made).padStart(6, '0')}`, at: 1, client: 'claude-code', ...over });

async function library() {
  const repo = new Repository(new YapShelfDB(`changes-${n++}`));
  await repo.save([chat(1), chat(2), chat(3)]);
  return repo;
}
const run = (repo: Repository, ...entries: unknown[]) => applyInbox(repo, { format: INBOX_FORMAT, version: 1, entries }, new Set());
const chatRef = (i: number) => ({ kind: 'conversations', id: `chatgpt:c${i}` });

describe('what an AI app may arrange', () => {
  it('links two chats, says so in words, and takes it back', async () => {
    const repo = await library();
    const { changes, rejected } = await run(repo, entry({ op: 'link', from: chatRef(1), to: chatRef(2) }));
    expect(rejected).toEqual([]);
    expect(changes).toMatchObject([{ client: 'claude-code', text: 'Linked “Chat 1” and “Chat 2”' }]);
    expect((await repo.getMeta('chatgpt:c1'))?.links).toEqual(['chatgpt:c2']);
    await undoChange(repo, changes[0]!);
    expect((await repo.getMeta('chatgpt:c1'))?.links ?? []).toEqual([]);
  });

  it('reports nothing when the two are linked already, and removes a link when asked', async () => {
    const repo = await library();
    await repo.linkChats('chatgpt:c2', 'chatgpt:c1');
    expect((await run(repo, entry({ op: 'link', from: chatRef(1), to: chatRef(2) }))).changes).toEqual([]);
    const { changes } = await run(repo, entry({ op: 'link', from: chatRef(1), to: chatRef(2), remove: true }));
    expect(changes[0]!.text).toBe('Took away the link between “Chat 1” and “Chat 2”');
    await undoChange(repo, changes[0]!);
    expect((await repo.snapshot()).meta!.flatMap((m) => m.links ?? [])).toHaveLength(1);
  });

  it('adds a link at the end of a note and leaves the words alone', async () => {
    const repo = await library();
    const { item: note } = await repo.createItem({ type: 'note', content: 'Buy the bracket.\n\n- [ ] Call them' });
    const first = await run(repo, entry({ op: 'link', from: { kind: 'notes', id: note.id }, to: chatRef(1) }));
    const second = await run(repo, entry({ op: 'link', from: { kind: 'notes', id: note.id }, to: chatRef(2) }));
    const content = (await repo.getItem(note.id))!.content;
    expect(content).toBe('Buy the bracket.\n\n- [ ] Call them\n\nRelated: [Chat 1](yapshelf://conversations/chatgpt%3Ac1), [Chat 2](yapshelf://conversations/chatgpt%3Ac2)');
    await undoChange(repo, first.changes[0]!);
    expect(linksIn((await repo.getItem(note.id))!.content).map((l) => l.id)).toEqual(['chatgpt:c2']);
    await undoChange(repo, second.changes[0]!);
    expect((await repo.getItem(note.id))!.content).toBe('Buy the bracket.\n\n- [ ] Call them');
  });

  it('never takes out a link that you wrote yourself in a note', async () => {
    const repo = await library();
    const { item: note } = await repo.createItem({ type: 'note', content: 'See [Chat 1](yapshelf://conversations/chatgpt%3Ac1) first.' });
    const { rejected, changes } = await run(repo, entry({ op: 'link', from: { kind: 'notes', id: note.id }, to: chatRef(1), remove: true }));
    expect(changes).toEqual([]);
    expect(rejected[0]!.reason).toMatch(/in the words of the note/);
  });

  it('tags, groups, stars and files chats, and puts back only what it changed', async () => {
    const repo = await library();
    const project = await repo.createProject({ name: 'Trail app' });
    await repo.assign(project.id, ['chatgpt:c1']);
    await repo.addTags(['chatgpt:c1'], ['running']);
    await repo.groupChats(['chatgpt:c1'], 'Old');
    const { changes } = await run(
      repo,
      entry({ op: 'organize', conversationIds: ['chatgpt:c1', 'chatgpt:c2', 'chatgpt:gone'], addTags: ['running', 'maps'], favorite: true, group: 'Routes', projectId: project.id }),
    );
    expect(changes[0]!.text).toBe('Arranged 2 chats: tagged running and maps, starred, in the group Routes, in the project Trail app');
    expect(await repo.getMeta('chatgpt:c2')).toMatchObject({ tags: ['running', 'maps'], group: 'Routes' });
    expect((await repo.conversationIdsFor(project.id)).sort()).toEqual(['chatgpt:c1', 'chatgpt:c2']);
    // You go on working before you change your mind.
    await repo.addTags(['chatgpt:c2'], ['mine']);
    await undoChange(repo, changes[0]!);
    expect(await repo.getMeta('chatgpt:c1')).toMatchObject({ tags: ['running'], group: 'Old' });
    expect((await repo.getMeta('chatgpt:c1'))!.favoritedAt).toBeUndefined();
    expect(await repo.getMeta('chatgpt:c2')).toMatchObject({ tags: ['mine'] });
    expect(await repo.conversationIdsFor(project.id)).toEqual(['chatgpt:c1']);
  });

  it('files chats in a project by its name, for one that was made a line earlier', async () => {
    const repo = await library();
    const { rejected } = await run(repo, entry({ op: 'create_project', project: { name: 'Kitchen' } }), entry({ op: 'organize', conversationIds: ['chatgpt:c1'], projectName: 'kitchen' }));
    expect(rejected).toEqual([]);
    const [kitchen] = await repo.listProjects();
    expect(await repo.conversationIdsFor(kitchen!.id)).toEqual(['chatgpt:c1']);
  });

  it('changes nothing at all when the project is not there', async () => {
    const repo = await library();
    const { rejected } = await run(repo, entry({ op: 'organize', conversationIds: ['chatgpt:c1'], addTags: ['x'], projectId: 'project-gone' }));
    expect(rejected).toHaveLength(1);
    expect(await repo.getMeta('chatgpt:c1')).toBeUndefined();
  });

  it('adds a prompt and a diagram, and keeps them when you have worked on them since', async () => {
    let now = 1000;
    const repo = new Repository(new YapShelfDB(`changes-${n++}`), () => now);
    await repo.save([chat(1)]);
    const { changes } = await run(
      repo,
      entry({ op: 'create_prompt', prompt: { title: 'Review', body: 'Review {{code}}' } }),
      entry({
        op: 'create_diagram',
        diagram: {
          title: 'How a save works',
          boxes: [{ id: 'page', text: 'Chat page', link: chatRef(1) }, { id: 'db', text: 'Library', colour: 'green' }],
          arrows: [{ from: 'page', to: 'db', label: 'save' }],
        },
      }),
    );
    expect(changes.map((c) => c.text)).toEqual(['Added the prompt “Review”', 'Drew the diagram “How a save works”']);
    const [sketch] = await repo.listSketches();
    expect(sketchText(sketch!.scene)).toContain('Chat page');
    expect(sketchArrows(sketch!.scene)).toEqual([{ from: 'Chat page', to: 'Library', label: 'save' }]);
    expect(sketchLinks(sketch!.scene)).toEqual([{ kind: 'conversations', id: 'chatgpt:c1' }]);
    now += 1000;
    await repo.updateSketch(sketch!.id, { title: 'Mine now' });
    await expect(undoChange(repo, changes[1]!)).rejects.toThrow(/changed it since/);
    await undoChange(repo, changes[0]!);
    expect(await repo.listPrompts()).toEqual([]);
    expect(await repo.listSketches()).toHaveLength(1);
  });

  it('takes back a new project only while it is empty', async () => {
    const repo = await library();
    const { changes } = await run(repo, entry({ op: 'create_project', project: { name: 'Empty' } }), entry({ op: 'create_project', project: { name: 'Used' } }));
    const used = (await repo.listProjects()).find((p) => p.name === 'Used')!;
    await repo.assign(used.id, ['chatgpt:c1']);
    await undoChange(repo, changes[0]!);
    await expect(undoChange(repo, changes[1]!)).rejects.toThrow(/has something in it/);
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Used']);
  });

  it('refuses what is not allowed: archiving, deleting, a box that is not there', async () => {
    const repo = await library();
    const bad = await run(
      repo,
      entry({ op: 'delete', conversationIds: ['chatgpt:c1'] }),
      entry({ op: 'create_diagram', diagram: { title: 'x', boxes: [{ id: 'a', text: 'A' }], arrows: [{ from: 'a', to: 'b' }] } }),
      entry({ op: 'organize', conversationIds: ['chatgpt:c1'] }),
    );
    expect(bad.changes).toEqual([]);
    expect(bad.rejected).toHaveLength(3);
    expect(await repo.count()).toBe(3);
  });
});
