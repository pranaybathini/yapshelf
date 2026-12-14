import { makeBackup } from '@yapshelf/core/import/files';
import { claudeExport, chatgptExport } from '@yapshelf/core/testing/data';
import { describeOutcome, importFile, parseOnMainThread, type ImportProgress } from '../../src/app/importer';
import { seedDemoLibrary } from '../../src/app/demo';
import { freshRepo } from './helpers';

function file(name: string, data: unknown) {
  const bytes = new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data));
  return { name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}

describe('importFile', () => {
  it('imports a Claude export and reports progress and counts', async () => {
    const repo = freshRepo();
    const stages: ImportProgress[] = [];
    const outcome = await importFile(repo, file('conversations.json', claudeExport), (p) => stages.push(p), parseOnMainThread);
    expect(outcome.kind).toBe('claude');
    expect(outcome.added).toBeGreaterThan(0);
    expect(outcome.added).toBe(await repo.count());
    expect(stages.map((s) => s.stage)).toEqual(['reading', 'parsing', 'saving', 'saving']);
    expect(stages.at(-1)).toMatchObject({ done: outcome.added, total: outcome.added });
    expect(describeOutcome(outcome)).toMatch(/^From the Claude export: \d+ new, 0 updated, 0 already here\./);
  });

  it('counts conversations that are already there on a second import', async () => {
    const repo = freshRepo();
    await importFile(repo, file('conversations.json', chatgptExport), undefined, parseOnMainThread);
    const again = await importFile(repo, file('conversations.json', chatgptExport), undefined, parseOnMainThread);
    expect(again.kind).toBe('chatgpt');
    expect(again.added).toBe(0);
    expect(again.unchanged).toBe(await repo.count());
  });

  it('restores a YapShelf backup with its projects and knowledge', async () => {
    const source = freshRepo();
    await seedDemoLibrary(source);
    const backup = makeBackup(await source.snapshot());

    const target = freshRepo();
    const stages: string[] = [];
    const outcome = await importFile(target, file('yapshelf-backup.json', backup), (p) => stages.push(p.stage), parseOnMainThread);
    expect(outcome.kind).toBe('backup');
    expect(outcome.added).toBe(backup.conversations.length);
    expect(outcome.projects).toBe(backup.projects.length);
    expect(outcome.items).toBe(backup.items.length);
    expect(stages).toContain('merging');
    expect((await target.listProjects()).length).toBe(backup.projects.length);
    expect(describeOutcome(outcome)).toContain('knowledge items');
  });

  it('refuses files that are not exports', async () => {
    const repo = freshRepo();
    await expect(importFile(repo, file('notes.txt', 'hello'), undefined, parseOnMainThread)).rejects.toThrow(/was not recognised/);
    await expect(importFile(repo, file('x.json', { hello: 1 }), undefined, parseOnMainThread)).rejects.toThrow(/not a ChatGPT or Claude export/);
    expect(await repo.count()).toBe(0);
  });
});
