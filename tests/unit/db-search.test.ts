import { Repository, ThreadkeepDB } from '../../src/core/db';
import { parseChatGptExport } from '../../src/core/import/chatgpt';
import { parseClaudeExport } from '../../src/core/import/claude';
import { ConversationIndex, makeSnippet } from '../../src/core/search';
import type { Conversation } from '../../src/core/schema';
import { chatgptExport, claudeExport } from '../fixtures/data';

const chatgpt = parseChatGptExport(chatgptExport, 1).conversations;
const claude = parseClaudeExport(claudeExport, 1).conversations;

describe('repository', () => {
  let repo: Repository;
  beforeEach(() => {
    repo = new Repository(new ThreadkeepDB(`test-${Math.random()}`));
  });

  it('adds, updates and leaves newer copies alone', async () => {
    expect(await repo.save([...chatgpt, ...claude])).toEqual({ added: 4, updated: 0, unchanged: 0 });
    const newer = { ...chatgpt[0]!, title: 'Renamed', updatedAt: chatgpt[0]!.updatedAt! + 1000 };
    expect(await repo.save([newer])).toEqual({ added: 0, updated: 1, unchanged: 0 });
    expect((await repo.get(newer.id))!.title).toBe('Renamed');
    expect(await repo.save([chatgpt[0]!])).toEqual({ added: 0, updated: 0, unchanged: 1 });
    expect((await repo.get(newer.id))!.title).toBe('Renamed');
    expect(await repo.count()).toBe(4);
  });

  it('validates before writing', async () => {
    await expect(repo.save([{ ...chatgpt[0]!, messages: [] }])).rejects.toThrow(/No messages/);
    expect(await repo.count()).toBe(0);
  });

  it('deletes one or all', async () => {
    await repo.save(chatgpt);
    await repo.delete([chatgpt[0]!.id]);
    expect(await repo.count()).toBe(1);
    await repo.clear();
    expect(await repo.count()).toBe(0);
  });

  it('saves large imports in chunks', async () => {
    const many: Conversation[] = Array.from({ length: 650 }, (_, i) => ({
      ...claude[1]!,
      sourceId: `s${i}`,
      id: `claude:s${i}`,
    }));
    expect((await repo.save(many)).added).toBe(650);
  });
});

describe('search', () => {
  const index = new ConversationIndex([...chatgpt, ...claude]);

  it('finds words in messages and titles, with prefixes', () => {
    expect(index.search('monstera').map((h) => h.id)).toEqual([chatgpt[1]!.id]);
    expect(index.search('lisb')[0]!.id).toBe(claude[0]!.id);
    expect(index.search('ownership moved')[0]!.id).toBe(chatgpt[0]!.id);
  });

  it('tolerates small typos in longer words', () => {
    expect(index.search('monsterra').map((h) => h.id)).toContain(chatgpt[1]!.id);
  });

  it('filters by provider and clips', () => {
    expect(index.search('lisbon', 'chatgpt')).toHaveLength(0);
    expect(index.search('lisbon', 'claude')).toHaveLength(1);
    expect(index.search('lisbon', 'clips')).toHaveLength(0);
  });

  it('updates and removes documents', () => {
    const idx = new ConversationIndex(claude);
    idx.upsert({ ...claude[0]!, title: 'Porto weekend' });
    expect(idx.search('porto')).toHaveLength(1);
    idx.remove(claude[0]!.id);
    expect(idx.search('porto')).toHaveLength(0);
    expect(idx.size).toBe(1);
  });

  it('returns a snippet around the match', () => {
    const hit = index.search('alfama')[0]!;
    expect(hit.snippet).toMatch(/Alfama/);
    expect(makeSnippet('x'.repeat(300) + ' needle ' + 'y'.repeat(300), ['needle'])).toMatch(/^….*needle.*…$/);
    expect(index.search('   ')).toEqual([]);
  });

  it('indexes 3,000 conversations quickly', () => {
    const many = Array.from({ length: 3000 }, (_, i) => ({
      ...chatgpt[0]!,
      id: `chatgpt:n${i}`,
      sourceId: `n${i}`,
      title: `Note ${i}`,
    }));
    const start = performance.now();
    const big = new ConversationIndex(many);
    expect(big.search('ownership').length).toBe(3000);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
