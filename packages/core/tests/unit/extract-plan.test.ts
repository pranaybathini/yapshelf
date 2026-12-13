import { describe, expect, it } from 'vitest';
import { Repository, YapShelfDB } from '../../src/db';
import { planExtraction, rulesExtractor, type ExtractedItem, type Extractor } from '../../src/knowledge/extract';
import { itemContentHash } from '../../src/model';
import type { Conversation } from '../../src/schema';
import { conv, item } from './knowledge-fixture';

const a = conv('pa', 'Alpha', 'claude', ['Start', 'Decision: use Postgres for the event store.\nTODO: write the migration']);
const b = conv('pb', 'Beta', 'chatgpt', ['Start', 'Decision: ship on Tuesday.']);
const bad = conv('px', 'Broken', 'chatgpt', ['Start', 'Boom']);

function fake(map: Record<string, ExtractedItem[] | Error>, delay = 0): Extractor & { active: number; peak: number } {
  const ex = {
    info: { kind: 'rules' as const, name: 'fake', version: '1' },
    active: 0,
    peak: 0,
    async extract(c: Conversation, signal?: AbortSignal): Promise<ExtractedItem[]> {
      ex.active++;
      ex.peak = Math.max(ex.peak, ex.active);
      try {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (signal?.aborted) throw new Error('aborted');
        const r = map[c.id] ?? [];
        if (r instanceof Error) throw r;
        return r;
      } finally {
        ex.active--;
      }
    },
  };
  return ex;
}

describe('planExtraction', () => {
  it('turns findings into suggested NewItems with anchors and extractor info', async () => {
    const plan = await planExtraction([a], [], rulesExtractor, { projectId: 'proj-0001' });
    expect(plan.failed).toEqual([]);
    expect(plan.duplicates).toBe(0);
    expect(plan.toCreate).toEqual([
      {
        type: 'decision',
        title: 'use Postgres for the event store.',
        content: 'use Postgres for the event store.',
        conversationId: a.id,
        projectId: 'proj-0001',
        messageId: 'pa-m1',
        passage: 'Decision: use Postgres for the event store.',
        origin: 'extractor',
        extractor: rulesExtractor.info,
        confidence: 0.85,
        review: 'suggested',
      },
      expect.objectContaining({ type: 'task', content: 'write the migration', messageId: 'pa-m1', passage: 'TODO: write the migration' }),
    ]);
  });

  it('skips items already in the library (rejected ones too) and repeats within the batch', async () => {
    const existing = [
      item('ex-000001', { type: 'decision', title: 'x', content: 'use Postgres for the event store.', conversationId: a.id, review: 'rejected' }),
    ];
    expect(existing[0]!.contentHash).toBe(itemContentHash('decision', 'use Postgres for the event store.', a.id));
    const twice = fake({ [a.id]: [{ type: 'note', title: 'n', content: 'Same', confidence: 0.5 }, { type: 'note', title: 'n2', content: 'same ', confidence: 0.5 }] });
    const p1 = await planExtraction([a], existing, rulesExtractor);
    expect(p1.duplicates).toBe(1);
    expect(p1.toCreate.map((i) => i.type)).toEqual(['task']);
    const p2 = await planExtraction([a], [], twice);
    expect(p2.duplicates).toBe(1);
    expect(p2.toCreate).toHaveLength(1);
  });

  it('isolates failures per conversation and keeps input order', async () => {
    const ex = fake({
      [a.id]: [{ type: 'idea', title: 'A', content: 'A idea', confidence: 0.5 }],
      [bad.id]: new Error('model timed out'),
      [b.id]: [{ type: 'idea', title: 'B', content: 'B idea', confidence: 0.5 }],
    });
    const plan = await planExtraction([a, bad, b], [], ex, { concurrency: 3 });
    expect(plan.failed).toEqual([{ conversationId: bad.id, error: 'model timed out' }]);
    expect(plan.toCreate.map((i) => i.content)).toEqual(['A idea', 'B idea']);
  });

  it('limits concurrency', async () => {
    const many = Array.from({ length: 8 }, (_, i) => conv(`pc${i}`, `C${i}`, 'claude', ['x']));
    const ex = fake({}, 5);
    await planExtraction(many, [], ex, { concurrency: 3 });
    expect(ex.peak).toBe(3);
    const one = fake({}, 1);
    await planExtraction(many, [], one);
    expect(one.peak).toBe(2);
  });

  it('only anchors to messages and passages that exist, and clamps values', async () => {
    const ex = fake({
      [a.id]: [
        { type: 'note', title: 'ghost', content: 'Ghost', messageId: 'nope', quote: 'not in the chat', confidence: 2 },
        { type: 'note', title: 'quote only', content: 'Quote only', quote: 'TODO: write the migration', confidence: -1 },
        { type: 'note', title: 'normalized', content: 'Normalized', quote: 'decision:  USE postgres for the event store.', confidence: 0.5 },
        { type: 'note', title: 'id only', content: 'Id only', messageId: 'pa-m0', confidence: Number.NaN },
        { type: 'note', title: 'blank', content: '   ', confidence: 0.5 },
      ],
    });
    const plan = await planExtraction([a], [], ex);
    const by = new Map(plan.toCreate.map((i) => [i.title, i]));
    expect(by.get('ghost')).not.toHaveProperty('messageId');
    expect(by.get('ghost')!.confidence).toBe(1);
    expect(by.get('quote only')).toMatchObject({ messageId: 'pa-m1', passage: 'TODO: write the migration', confidence: 0 });
    expect(by.get('normalized')).toMatchObject({ messageId: 'pa-m1' });
    expect(by.get('normalized')).not.toHaveProperty('passage');
    expect(by.get('id only')).toMatchObject({ messageId: 'pa-m0' });
    expect(by.get('id only')).not.toHaveProperty('confidence');
    expect(by.has('blank')).toBe(false);
  });

  it('rejects when aborted and stops starting new conversations', async () => {
    const many = Array.from({ length: 6 }, (_, i) => conv(`pd${i}`, `D${i}`, 'claude', ['x']));
    const ex = fake({}, 10);
    const ctl = new AbortController();
    const pending = planExtraction(many, [], ex, { signal: ctl.signal, concurrency: 1 });
    setTimeout(() => ctl.abort(new Error('cancelled')), 15);
    await expect(pending).rejects.toThrow('cancelled');
    const pre = new AbortController();
    pre.abort();
    await expect(planExtraction(many, [], ex, { signal: pre.signal })).rejects.toThrow();
  });

  it('produces input that Repository.createItem accepts, with anchors', async () => {
    const repo = new Repository(new YapShelfDB(`plan-${Date.now()}`));
    await repo.save([a, b]);
    const project = await repo.createProject({ name: 'Storage' });
    const plan = await planExtraction([a, b], [], rulesExtractor, { projectId: project.id });
    for (const input of plan.toCreate) {
      const { item: created, duplicate } = await repo.createItem(input);
      expect(duplicate).toBe(false);
      expect(created.review).toBe('suggested');
      expect(created.origin).toBe('extractor');
      expect(created.anchor?.sourceStatus).toBe('ok');
      expect(created.contentHash).toBe(itemContentHash(input.type, input.content, input.conversationId));
    }
    const again = await planExtraction([a, b], (await repo.snapshot()).items, rulesExtractor);
    expect(again.toCreate).toEqual([]);
    expect(again.duplicates).toBe(plan.toCreate.length);
  });
});
