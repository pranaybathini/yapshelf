import { Repository, YapShelfDB } from '../../src/db';
import { applyInbox, INBOX_FORMAT } from '../../src/inbox';

let n = 0;
const repo = () => new Repository(new YapShelfDB(`inbox-${n++}`));
const entry = (over: Record<string, unknown>) => ({ id: `entry-${Math.random().toString(36).slice(2, 10)}`, at: 1, ...over });

describe('MCP inbox', () => {
  it('applies valid entries as suggestions and skips applied ones', async () => {
    const r = repo();
    const a = entry({ op: 'create_item', client: 'claude-desktop', item: { type: 'learning', content: 'Index the quoteHash' } });
    const p = entry({ op: 'create_project', project: { name: 'From MCP' } });
    const res = await applyInbox(r, { format: INBOX_FORMAT, version: 1, entries: [a, p, { junk: true }] }, new Set());
    expect(res.applied).toEqual([a.id, p.id]);
    expect(res.rejected).toHaveLength(1);
    const [item] = await r.listItems();
    expect(item).toMatchObject({ origin: 'mcp', review: 'suggested', extractor: { kind: 'mcp', name: 'claude-desktop' } });
    expect((await r.listProjects())[0]!.name).toBe('From MCP');
    const again = await applyInbox(r, { format: INBOX_FORMAT, version: 1, entries: [a] }, new Set([a.id]));
    expect(again.applied).toEqual([]);
    expect(await r.listItems()).toHaveLength(1);
  });

  it('never lets MCP edit items the user wrote', async () => {
    const r = repo();
    const { item } = await r.createItem({ type: 'decision', content: 'Mine' });
    const u = entry({ op: 'update_item', itemId: item.id, patch: { content: 'Overwritten' } });
    const res = await applyInbox(r, { format: INBOX_FORMAT, version: 1, entries: [u] }, new Set());
    expect(res.rejected[0]!.reason).toMatch(/only edit items it created/);
    expect((await r.getItem(item.id))!.content).toBe('Mine');
  });

  it('rejects a file that is not an inbox', async () => {
    expect((await applyInbox(repo(), { entries: 'x' }, new Set())).rejected).toHaveLength(1);
  });
});
