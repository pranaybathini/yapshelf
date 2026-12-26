import { Repository, YapShelfDB } from '../../src/db';
import { LIMITS_V2 } from '../../src/model';
import { isNote, linkTo, linksIn, notesAbout, parseLink, titleOfNote } from '../../src/notes';
import { conv } from './knowledge-fixture';

let n = 0;
let t = 1_000;
const freshRepo = () => new Repository(new YapShelfDB(`notes-${Date.now()}-${n++}`), () => (t += 10));

describe('links in notes', () => {
  it('writes and reads a link to a chat, a note and a diagram', () => {
    const link = linkTo('conversations', 'chatgpt:a/b c', 'Beds [north] & paths');
    expect(link).toBe('[Beds north & paths](yapshelf://conversations/chatgpt%3Aa%2Fb%20c)');
    expect(linksIn(`See ${link} and ${linkTo('diagrams', 'sketch-0001', '')}.`)).toEqual([
      { kind: 'conversations', id: 'chatgpt:a/b c' },
      { kind: 'diagrams', id: 'sketch-0001' },
    ]);
    expect(linkTo('notes', 'note-00001', '')).toBe('[Untitled](yapshelf://notes/note-00001)');
  });

  it('knows no other address', () => {
    for (const href of ['yapshelf://settings/x', 'yapshelf://notes/', 'https://example.com/notes/a', 'javascript:alert(1)', 'yapshelf://notes/%E0%A4%A']) {
      expect(parseLink(href)).toBeUndefined();
    }
  });
});

describe('notes', () => {
  it('are named after their first line', () => {
    expect(titleOfNote('\n# Watering plan\nTwice a week')).toBe('Watering plan');
    expect(titleOfNote(`- [ ] Ask about ${linkTo('conversations', 'claude:a', 'Bean beds')}\n- [ ] x`)).toBe('Ask about Bean beds');
    expect(titleOfNote('  ')).toBe('Untitled');
  });

  it('may be only a name for now', async () => {
    const repo = freshRepo();
    expect((await repo.createItem({ type: 'note', title: 'Shed', content: '', separate: true })).item.title).toBe('Shed');
    await expect(repo.createItem({ type: 'note', title: 'Shed', content: '' })).rejects.toThrow('Write something first.');
  });

  it('are what you wrote yourself, not highlights or suggestions', async () => {
    const repo = freshRepo();
    const chat = conv('a', 'Beds', 'chatgpt', ['Where do the beans go?', 'On the south side.']);
    await repo.save([chat]);
    const { item: own } = await repo.createItem({ type: 'note', content: 'Beans need sun' });
    const { item: highlight } = await repo.createItem({ type: 'note', content: '', conversationId: chat.id, messageId: chat.messages[1]!.id });
    const { item: suggested } = await repo.createItem({ type: 'note', content: 'From an AI app', origin: 'mcp' });
    const { item: task } = await repo.createItem({ type: 'task', content: 'Buy beans' });
    expect([own, highlight, suggested, task].map(isNote)).toEqual([true, false, false, false]);
    const { item: linked } = await repo.createItem({ type: 'note', content: `About ${linkTo('conversations', chat.id, chat.title)}` });
    const { item: filed } = await repo.createItem({ type: 'note', content: 'Filed under the chat', conversationId: chat.id });
    const about = notesAbout(await repo.listItems(), chat.id).map((i) => i.id);
    expect(about.sort()).toEqual([linked.id, filed.id].sort());
  });

  it('two notes may start with the same words', async () => {
    const repo = freshRepo();
    const a = await repo.createItem({ type: 'note', content: 'Monday', separate: true });
    const b = await repo.createItem({ type: 'note', content: 'Monday', separate: true });
    expect(b.duplicate).toBe(false);
    expect(b.item.id).not.toBe(a.item.id);
  });

  it('can be long', async () => {
    const repo = freshRepo();
    const { item } = await repo.createItem({ type: 'note', content: 'x' });
    const long = 'word '.repeat(30_000);
    expect((await repo.updateItem(item.id, { content: long })).content).toBe(long);
    await expect(repo.updateItem(item.id, { content: 'x'.repeat(LIMITS_V2.noteContentLength + 1) })).rejects.toThrow();
  });

  it('are one line in the activity, however often they are saved while you write', async () => {
    const repo = freshRepo();
    const { item } = await repo.createItem({ type: 'note', content: 'M' });
    for (const content of ['Mo', 'Mon', 'Mond']) await repo.updateItem(item.id, { content });
    const seen = (await repo.recentActivity()).map((a) => a.kind);
    expect(seen).toEqual(['item.updated', 'item.created']);
    t += 3_600_000;
    await repo.updateItem(item.id, { content: 'Monday' });
    expect((await repo.recentActivity()).filter((a) => a.kind === 'item.updated')).toHaveLength(2);
  });
});
