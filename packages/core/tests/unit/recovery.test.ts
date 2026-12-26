import Dexie from 'dexie';
import { strFromU8, unzipSync, zipSync } from 'fflate';
import { Repository, YapShelfDB } from '../../src/db';
import { LibraryView } from '../../src/snapshot';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';
import { receive, recover, resolveRecovery, sourceKey } from '../../src/recovery';
import { handoff, verifyHandoff } from '../../src/handoff';
import { stableHash } from '../../src/model';
const chat = parseChatGptExport(chatgptExport, 1).conversations[0]!;
const fresh = () => new Repository(new YapShelfDB(crypto.randomUUID()));
it('opens a v7 database without losing chats or stored media', async () => {
  const name = crypto.randomUUID(),
    old = new Dexie(name);
  old
    .version(7)
    .stores({ conversations: 'id, provider, kind, savedAt, updatedAt', images: '[conversationId+url], conversationId' });
  await old.table('conversations').put(chat);
  await old.table('images').put({ conversationId: chat.id, url: 'https://chatgpt.com/a', size: 5 });
  old.close();
  const repo = new Repository(new YapShelfDB(name));
  expect(await repo.get(chat.id)).toEqual(chat);
  expect((await repo.getImage(chat.id, 'https://chatgpt.com/a'))?.size).toBe(5);
  expect(await repo.database.recovery.count()).toBe(0);
  expect(await repo.database.receipts.count()).toBe(0);
  expect(repo.database.verno).toBe(9);
});
it('quarantines shorter imports, protects a stale review and keeps project links after approval', async () => {
  const repo = fresh();
  await receive(repo, [chat]);
  const p = await repo.createProject({ name: 'My work' });
  await repo.assign(p.id, [chat.id]);
  const shorter = { ...chat, updatedAt: Date.now(), messages: chat.messages.slice(0, 1) };
  for (let i = 0; i < 2; i++) expect((await receive(repo, [shorter], { importing: true })).review).toBe(1);
  expect(await repo.get(chat.id)).toEqual(chat);
  expect(await repo.database.recovery.count()).toBe(1);
  const row = (await repo.database.recovery.get(chat.id))!;
  await expect(resolveRecovery(repo, row, 'apply', shorter)).rejects.toThrow('changed');
  await resolveRecovery(repo, row, 'apply', chat);
  expect(await repo.get(chat.id)).toEqual(shorter);
  expect(await repo.projectIdsFor(chat.id)).toEqual([p.id]);
  expect((await receive(repo, [shorter])).unchanged).toBe(1);
  expect(await repo.database.recovery.count()).toBe(0);
});
it('auto-appends messages and never replaces edited text without review', async () => {
  const repo = fresh();
  await receive(repo, [chat]);
  const longer = { ...chat, messages: [...chat.messages, { id: 'x', role: 'user' as const, content: 'Next' }] };
  expect((await receive(repo, [longer])).updated).toBe(1);
  const edited = { ...longer, messages: longer.messages.map((m) => ({ ...m, content: 'Changed' })) };
  await receive(repo, [edited]);
  await resolveRecovery(repo, (await repo.database.recovery.get(chat.id))!, 'dismiss');
  expect(await repo.get(chat.id)).toEqual(longer);
  await repo.delete([chat.id]);
  expect(await repo.database.receipts.count()).toBe(0);
});
describe('automatic saves add new messages and keep everything saved before', () => {
  const copy = (text: string, sourceId = 'garden') => ({
    ...chat,
    id: 'claude:' + sourceId,
    provider: 'claude' as const,
    sourceId,
    updatedAt: undefined,
    // "q1=Hello" is a question with the id q1. Without "=", the text is the id.
    messages: text.split(' ').map((part) => {
      const [id, content = id] = part.split('=') as [string, string?];
      return { id, role: id.includes('q') ? ('user' as const) : ('assistant' as const), content: content! };
    }),
  });
  const after = async (saved: string, ...pages: string[]) => {
    const repo = fresh();
    await receive(repo, [copy(saved)]);
    for (const page of pages) await receive(repo, [copy(page)], { appendNew: true });
    const stored = (await repo.get('claude:garden'))!;
    const review = (await repo.database.recovery.get('claude:garden'))?.candidate;
    const text = (c: typeof stored) => c.messages.map((m) => (m.content === m.id ? m.id : `${m.id}=${m.content}`)).join(' ');
    return { saved: text(stored), review: review ? text(review) : null };
  };

  it.each([
    ['a follow-up', 'q1 a1', ['q1 a1 q2 a2'], 'q1 a1 q2 a2'],
    ['an edited first question', 'q1 a1 q2 a2', ['q3 a3'], 'q1 a1 q2 a2 q3 a3'],
    ['an edited later question', 'q1 a1 q2 a2 q3 a3', ['q1 a1 q4 a4'], 'q1 a1 q2 a2 q3 a3 q4 a4'],
    ['a follow-up after an edit', 'q1 a1 q2 a2', ['q3 a3', 'q3 a3 q4 a4'], 'q1 a1 q2 a2 q3 a3 q4 a4'],
    ['a second version of the last reply', 'q1 a1', ['q1 a2'], 'q1 a1 a2'],
    ['a long chat with only the end on the page', 'q1 a1 q2 a2', ['a2 q3 a3'], 'q1 a1 q2 a2 q3 a3'],
    ['older messages that load later', 'q2 a2', ['q1 a1 q2 a2 q3 a3'], 'q1 a1 q2 a2 q3 a3'],
    ['a middle part that loads later', 'q1 a1 q3 a3', ['q1 a1 q2 a2 q3 a3'], 'q1 a1 q2 a2 q3 a3'],
    ['the same words asked again', 'q1=Thanks a1', ['q1=Thanks a1 q2=Thanks a2'], 'q1=Thanks a1 q2=Thanks a2'],
    ['nothing new', 'q1 a1 q2 a2', ['q1 a1', 'q2 a2'], 'q1 a1 q2 a2'],
    ['a question whose id differs from the export', 'q1=Hi a1', ['q9=Hi a1 q2 a2'], 'q1=Hi a1 q2 a2'],
  ])('%s', async (_name, saved, pages, expected) => {
    expect(await after(saved, ...pages)).toEqual({ saved: expected, review: null });
  });

  it('adds new messages and asks only about saved words that changed', async () => {
    expect(await after('q1 a1 q2 a2', 'q1 a1=New q3 a3')).toEqual({
      saved: 'q1 a1 q2 a2 q3 a3',
      review: 'q1 a1=New q2 a2 q3 a3',
    });
  });

  it.each([
    ['ids that only count places on the page', 'garden-1 garden-2 garden-3 garden-4', 'garden-1=x garden-2=y'],
    ['one copy with ids and one without', 'q1 a1', 'garden-1 garden-2'],
    ['a different order', 'q1 a1 q2 a2', 'q2 a2 q1 a1 q3 a3'],
  ])('asks for a review when it cannot match the messages: %s', async (_name, saved, page) => {
    expect(await after(saved, page)).toEqual({ saved, review: page });
  });

  it('keeps a highlight on an older message and the newest date', async () => {
    const repo = fresh();
    await receive(repo, [{ ...copy('q1 a1'), updatedAt: 20 }]);
    const { item } = await repo.highlight({ conversationId: 'claude:garden', messageId: 'a1', passage: 'a1', type: 'idea' });
    const result = await receive(repo, [{ ...copy('q2 a2'), updatedAt: 10 }], { appendNew: true });
    expect(result).toMatchObject({ updated: 1, review: 0 });
    expect(await repo.get('claude:garden')).toMatchObject({ updatedAt: 20, messages: { length: 4 } });
    expect(await repo.getItem(item.id)).toMatchObject({ anchor: { messageId: 'a1', sourceStatus: 'ok' } });
  });
});
describe('chats from sites that give their messages no id', () => {
  // The page names a message after its words, and counts when they come up again.
  const page = (...said: string[]) => {
    const seen = new Map<string, number>();
    return {
      ...chat,
      id: 'gemini:garden',
      provider: 'gemini' as const,
      sourceId: 'garden',
      updatedAt: undefined,
      messages: said.map((content, i) => {
        const role = i % 2 ? ('assistant' as const) : ('user' as const);
        const key = `${role}-${stableHash(content)}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        return { id: `${key}-${seen.get(key)}`, role, content };
      }),
    };
  };
  const after = async (...pages: string[][]) => {
    const repo = fresh();
    for (const said of pages) await receive(repo, [page(...said)], { appendNew: true });
    const messages = (await repo.get('gemini:garden'))!.messages;
    expect(new Set(messages.map((m) => m.id)).size).toBe(messages.length);
    expect(await repo.database.recovery.count()).toBe(0);
    return { repo, messages, said: messages.map((m) => m.content) };
  };

  it('adds what follows, also when only the end is on the page and the same words come again', async () => {
    const end = ['Thanks', 'Two', 'Thanks', 'Three'];
    expect((await after(['Thanks', 'One', 'Thanks', 'Two'], end, end)).said).toEqual(['Thanks', 'One', 'Thanks', 'Two', 'Thanks', 'Three']);
  });

  it('keeps a reply with its question when many replies are the same', async () => {
    const end = ['Second', 'Done.', 'Third', 'Done.'];
    expect((await after(['First', 'Done.', 'Second', 'Done.'], end, end)).said).toEqual(['First', 'Done.', 'Second', 'Done.', 'Third', 'Done.']);
  });

  it('completes a reply that was saved half written, and a highlight on it stays', async () => {
    const { repo, messages } = await after(['Rice?', 'Boil the wat']);
    const { item } = await repo.highlight({ conversationId: 'gemini:garden', messageId: messages[1]!.id, passage: 'Boil', type: 'idea' });
    for (let i = 0; i < 2; i++) await receive(repo, [page('Rice?', 'Boil the **water** first.', 'And salt?', 'Yes.')], { appendNew: true });
    const now = (await repo.get('gemini:garden'))!.messages;
    expect(now.map((m) => m.content)).toEqual(['Rice?', 'Boil the **water** first.', 'And salt?', 'Yes.']);
    expect(now[1]!.id).toBe(messages[1]!.id);
    expect(await repo.getItem(item.id)).toMatchObject({ anchor: { sourceStatus: 'ok' } });
    expect(await repo.database.recovery.count()).toBe(0);
  });

  it('keeps every version of a reply that was written again', async () => {
    expect((await after(['Name a fruit', 'Apple'], ['Name a fruit', 'Pear'])).said).toEqual(['Name a fruit', 'Apple', 'Pear']);
  });

  it('knows a picture whose address is new on every visit, and tells two pictures apart', async () => {
    const visit = (n: number) => ['Draw a cat', `![A cat](https://pictures.example/a?visit=${n})`, 'Again', `![A cat](https://pictures.example/b?visit=${n})`];
    expect((await after(visit(1), visit(2), visit(3))).said).toEqual(visit(1));
  });
});
it('distinguishes reminders, excerpts and matching full conversations', async () => {
  const repo = fresh();
  const url = 'https://chatgpt.com/c/' + chat.sourceId;
  expect(sourceKey(url + '?x=1')).toBe(chat.id);
  expect(() => sourceKey('https://chatgpt.com.example.org/c/abc')).toThrow();
  const projectId = (await repo.createProject({ name: 'Local' })).id;
  await recover(repo, { url, text: '', projectId });
  expect(await repo.count()).toBe(0);
  await receive(repo, [chat]);
  const reminder = (await repo.database.recovery.toArray())[0]!;
  await resolveRecovery(repo, reminder, 'apply', chat);
  expect(await repo.projectIdsFor(chat.id)).toEqual([projectId]);
  await recover(repo, { text: '## Hello', url });
  expect(await repo.count()).toBe(2);
  await repo.clear();
  expect(await repo.database.recovery.count()).toBe(0);
  expect(await repo.database.receipts.count()).toBe(0);
});
it('exports offline evidence, detects damaged files and inventories missing pictures', async () => {
  const repo = fresh();
  const url = 'https://chatgpt.com/pic.png';
  const c = {
    ...chat,
    messages: [
      { id: 'photo', role: 'user' as const, content: '## Heading\n![photo](' + url + ') ![lost](https://example.com/missing)' },
    ],
  };
  const saved = await receive(repo, [c], {
    pictures: [{ conversationId: c.id, url, type: 'image/png', bytes: new Uint8Array([1, 2, 3]), size: 3, savedAt: 1 }],
  });
  expect(saved.receipt).toMatchObject({ bytes: 3, local: 1, total: 2 });
  const p = await repo.createProject({ name: 'Research' });
  await repo.assign(p.id, [chat.id]);
  await repo.createItem({ type: 'decision', content: 'Keep it local', projectId: p.id });
  const zip = await handoff(repo, new LibraryView(await repo.snapshot()), p.id);
  expect(await verifyHandoff(zip.bytes)).toBe(3);
  const files = unzipSync(zip.bytes);
  expect(strFromU8(files['chats/1.md']!)).toContain('../media/1.png');
  expect(strFromU8(files['Handoff.md']!)).toContain('Keep it local');
  expect(zip.missing).toBe(1);
  files['media/1.png'] = new Uint8Array([0]);
  await expect(verifyHandoff(zipSync(files, { level: 0 }))).rejects.toThrow('damaged');
});

it('replaces shorter manual captures when enabled and clears only their review', async () => {
  const repo = fresh();
  await receive(repo, [chat]);
  const shorter = { ...chat, messages: chat.messages.slice(0, 1) };
  expect((await receive(repo, [shorter], { importing: true, replaceIncoming: true })).review).toBe(1);
  const result = await receive(repo, [shorter], { replaceIncoming: true, warnings: ['Partial'] });
  expect(result).toMatchObject({ updated: 1, review: 0, receipt: { count: 1, warnings: ['Partial'] } });
  expect(await repo.get(chat.id)).toEqual(shorter);
  expect(await repo.database.recovery.get(chat.id)).toBeUndefined();
});
