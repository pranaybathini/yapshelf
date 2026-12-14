import { unzipSync, strFromU8 } from 'fflate';
import { buildVault } from '../../src/exporters/vault';
import type { Conversation } from '../../src/schema';

const conv = (n: number, title: string, text: string, provider: 'chatgpt' | 'claude' = 'chatgpt'): Conversation => ({
  id: `${provider}:c${n}-abcdef`,
  provider,
  sourceId: `c${n}-abcdef`,
  kind: 'conversation',
  title,
  createdAt: Date.UTC(2026, 0, n),
  savedAt: Date.UTC(2026, 0, n, 1),
  capturedVia: 'export',
  schemaVersion: 1,
  messages: [
    { id: 'u', role: 'user', content: text },
    { id: 'a', role: 'assistant', content: `Here is more about ${text}` },
  ],
});

const a = conv(1, 'Postgres [index] tuning #1', 'postgres index explain analyze slow query planner btree');
const b = conv(2, 'More Postgres planner notes', 'postgres query planner explain analyze index scan btree', 'claude');
const c = conv(3, 'Sourdough baking', 'sourdough starter flour hydration oven');

function files(input: Parameters<typeof buildVault>[0]) {
  const out = buildVault({ now: new Date('2026-02-01T00:00:00Z'), ...input });
  const zip = unzipSync(out.data);
  return { name: out.name, zip, text: (path: string) => strFromU8(zip[path]!), paths: Object.keys(zip).sort() };
}

describe('buildVault', () => {
  const input = {
    entries: [a, b, c].map((conversation) => ({ conversation, highlights: [] })),
    meta: [{ conversationId: a.id, tags: ['Data Base', '#sql'], note: 'Revisit btree section', favoritedAt: 5, updatedAt: 5 }],
    projects: [{ id: 'p1', name: 'Backend: speed', description: 'Make queries fast', createdAt: 1, updatedAt: 1 }],
    projectConversations: [
      { projectId: 'p1', conversationId: a.id, addedAt: 1 },
      { projectId: 'p1', conversationId: b.id, addedAt: 1 },
    ],
  } as unknown as Parameters<typeof buildVault>[0];

  it('writes one note per conversation, one per project, and a README', () => {
    const f = files(input);
    expect(f.name).toBe('yapshelf-vault-2026-02-01.zip');
    expect(f.paths.filter((p) => p.includes('/Conversations/'))).toHaveLength(3);
    expect(f.paths.filter((p) => p.includes('/Projects/'))).toEqual(['yapshelf-vault-2026-02-01/Projects/Backend speed.md']);
    expect(f.paths).toContain('yapshelf-vault-2026-02-01/README.md');
  });

  it('puts tags, projects, favourite and dates in the properties, and your note in the body', () => {
    const f = files(input);
    const path = f.paths.find((p) => p.includes('Postgres'))!;
    const note = f.text(path);
    expect(note).toMatch(/^---\ntitle: "Postgres \[index\] tuning #1"/);
    expect(note).toContain('tags: ["yapshelf", "chatgpt", "Data-Base", "sql"]');
    expect(note).toContain('projects: ["[[Backend speed]]"]');
    expect(note).toContain('favorite: true');
    expect(note).toContain('created: 2026-01-01');
    expect(note).toContain('## My notes\n\nRevisit btree section');
    expect(note).toContain('## You');
  });

  it('keeps file names usable as link targets', () => {
    const f = files(input);
    const names = f.paths.filter((p) => p.includes('/Conversations/')).map((p) => p.split('/').pop()!);
    for (const n of names) expect(n).not.toMatch(/[[\]#^|]/);
  });

  it('links similar conversations by name, and leaves the unrelated one alone', () => {
    const f = files(input);
    const notes = Object.fromEntries(f.paths.filter((p) => p.includes('/Conversations/')).map((p) => [p, f.text(p)]));
    const pg = Object.entries(notes).find(([p]) => p.includes('2026-01-01'))!;
    const planner = Object.entries(notes).find(([p]) => p.includes('2026-01-02'))!;
    const bread = Object.entries(notes).find(([p]) => p.includes('2026-01-03'))!;
    expect(pg[1]).toContain('## Related');
    expect(pg[1]).toContain(`[[${planner[0].split('/').pop()!.replace('.md', '')}]]`);
    expect(bread[1]).not.toContain('## Related');
  });

  it('project notes link to the conversations that are in the export', () => {
    const f = files(input);
    const project = f.text('yapshelf-vault-2026-02-01/Projects/Backend speed.md');
    expect(project).toContain('Make queries fast');
    expect(project.match(/\[\[/g)).toHaveLength(2);
  });

  it('can leave related links out and refuses an empty export', () => {
    const f = files({ ...input, related: 0 });
    expect(f.paths.filter((p) => p.includes('/Conversations/')).every((p) => !f.text(p).includes('## Related'))).toBe(true);
    expect(() => buildVault({ entries: [] })).toThrow(/at least one/);
  });
});
