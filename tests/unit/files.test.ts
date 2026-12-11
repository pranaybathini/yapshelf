import { strToU8, zipSync } from 'fflate';
import { exportAllZip } from '../../src/core/export';
import { importFromBytes, ImportError, makeBackup } from '../../src/core/import/files';
import { parseChatGptExport } from '../../src/core/import/chatgpt';
import { chatgptExport, claudeExport } from '../fixtures/data';
import { unzipSync, strFromU8 } from 'fflate';

const json = (data: unknown) => strToU8(JSON.stringify(data));

describe('importing files', () => {
  it('reads a ChatGPT conversations.json', () => {
    const r = importFromBytes(json(chatgptExport), 'conversations.json');
    expect(r.kind).toBe('chatgpt');
    expect(r.conversations).toHaveLength(2);
    expect(r.skipped).toBe(1);
  });

  it('reads the ChatGPT .zip without unzipping, ignoring other files', () => {
    const zip = zipSync({
      'conversations.json': json(chatgptExport),
      'chat.html': strToU8('<html></html>'),
      'user.json': json({ id: 'u' }),
    });
    const r = importFromBytes(zip, 'export.zip');
    expect(r.kind).toBe('chatgpt');
    expect(r.conversations).toHaveLength(2);
  });

  it('reads split ChatGPT exports (conversations-000.json, -001)', () => {
    const zip = zipSync({
      'conversations-000.json': json([chatgptExport[0]]),
      'conversations-001.json': json([chatgptExport[1]]),
    });
    expect(importFromBytes(zip, 'export.zip').conversations).toHaveLength(2);
  });

  it('reads a Claude .zip', () => {
    const zip = zipSync({ 'conversations.json': json(claudeExport), 'users.json': json([]) });
    const r = importFromBytes(zip, 'data.zip');
    expect(r.kind).toBe('claude');
    expect(r.conversations).toHaveLength(2);
  });

  it('round-trips its own export .zip', () => {
    const conversations = parseChatGptExport(chatgptExport, 7).conversations;
    const zip = exportAllZip(conversations, new Date('2026-01-01T00:00:00Z'));
    const r = importFromBytes(zip, 'threadkeep-export.zip');
    expect(r.kind).toBe('backup');
    expect(r.conversations).toEqual(expect.arrayContaining(conversations));
  });

  it('skips invalid entries inside a backup', () => {
    const good = parseChatGptExport(chatgptExport, 7).conversations[0]!;
    const backup = makeBackup([good, { ...good, id: 'wrong' } as never]);
    const r = importFromBytes(json(backup), 'b.json');
    expect(r.conversations).toHaveLength(1);
    expect(r.skipped).toBe(1);
  });

  it('explains unsupported files', () => {
    expect(() => importFromBytes(strToU8('hello'), 'notes.txt')).toThrow(ImportError);
    expect(() => importFromBytes(json({ a: 1 }), 'x.json')).toThrow(/not a ChatGPT or Claude export/);
    expect(() => importFromBytes(json([]), 'x.json')).toThrow(/no conversations/);
    expect(() => importFromBytes(zipSync({ 'readme.txt': strToU8('x') }), 'x.zip')).toThrow(/No conversations.json/);
    expect(() => importFromBytes(json({ format: 'threadkeep-backup', version: 2, conversations: [] }), 'b.json')).toThrow(
      /newer version/,
    );
  });

  it('export .zip groups Markdown by provider and includes a backup', () => {
    const conversations = parseChatGptExport(chatgptExport, 7).conversations;
    const files = unzipSync(exportAllZip(conversations, new Date('2026-01-01T00:00:00Z')));
    const names = Object.keys(files).sort();
    expect(names).toContain('threadkeep/threadkeep-backup.json');
    expect(names.filter((n) => n.startsWith('threadkeep/ChatGPT/') && n.endsWith('.md'))).toHaveLength(2);
    const md = strFromU8(files[names.find((n) => n.includes('Rust borrow'))!]!);
    expect(md).toContain('# Rust borrow checker help');
  });
});
