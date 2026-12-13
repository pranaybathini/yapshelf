import { Repository, YapShelfDB } from '../../src/db';
import { applyInbox, INBOX_FORMAT } from '../../src/inbox';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';

const conv = parseChatGptExport(chatgptExport, 1).conversations[0]!;
const file = (...entries: unknown[]) => ({ format: INBOX_FORMAT, version: 1, entries });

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

  it('anchors an MCP item to the message and passage it names', async () => {
    const r = repo();
    await r.save([conv]);
    const msg = conv.messages.find((m) => m.role === 'assistant')!;
    const passage = msg.content.slice(0, 40);
    const a = entry({ op: 'create_item', item: { type: 'decision', content: 'Use the quote hash', conversationId: conv.id, messageId: msg.id, passage } });
    const res = await applyInbox(r, file(a), new Set());
    expect(res.rejected).toEqual([]);
    const [item] = await r.listItems();
    expect(item).toMatchObject({ origin: 'mcp', review: 'suggested', anchor: { messageId: msg.id, scope: 'passage', quote: passage } });
  });

  it('sends an MCP item back for review when its text changes, but not for a status change', async () => {
    const r = repo();
    const { item } = await r.createItem({ type: 'task', content: 'Write the README', origin: 'mcp' });
    await r.updateItem(item.id, { review: 'approved' });
    await applyInbox(r, file(entry({ op: 'update_item', itemId: item.id, patch: { status: 'done' } })), new Set());
    expect(await r.getItem(item.id)).toMatchObject({ status: 'done', review: 'approved' });
    await applyInbox(r, file(entry({ op: 'update_item', itemId: item.id, patch: { content: 'Write the README and CONTRIBUTING' } })), new Set());
    expect(await r.getItem(item.id)).toMatchObject({ content: 'Write the README and CONTRIBUTING', review: 'suggested' });
  });

  it('files an existing highlight into a project when it is saved again from that project', async () => {
    const r = repo();
    await r.save([conv]);
    const msg = conv.messages[0]!;
    const first = await r.highlight({ conversationId: conv.id, messageId: msg.id, type: 'idea' });
    const project = await r.createProject({ name: 'Search' });
    const again = await r.highlight({ conversationId: conv.id, messageId: msg.id, type: 'idea', projectId: project.id });
    expect(again.duplicate).toBe(true);
    expect(again.item.id).toBe(first.item.id);
    expect((await r.getItem(first.item.id))!.projectId).toBe(project.id);
  });
});
