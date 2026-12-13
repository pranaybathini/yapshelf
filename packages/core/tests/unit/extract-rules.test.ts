import { describe, expect, it } from 'vitest';
import { RULES_EXTRACTOR_INFO, rulesExtractor } from '../../src/knowledge/extract';
import { extractByRules } from '../../src/knowledge/rules';
import { extractorSchema } from '../../src/model';
import { syntheticLibrary } from '../fixtures/synthetic';
import { conv } from './knowledge-fixture';

const c = conv('r1', 'Event store', 'claude', [
  'We need storage for events. How should we handle schema migrations for old events?\nCan you write the migration?',
  [
    'Postgres is the better fit here.',
    '',
    '**Decision:** use Postgres for the event store.',
    'We decided to keep events immutable. That is the plan.',
    '',
    'Next steps:',
    '- Create the events table',
    '- Write a backfill script',
    '',
    'TODO: add an index on stream_id',
    '- [ ] Benchmark inserts',
    'Open question: who owns the retention policy',
    'Idea: snapshot every 100 events',
    'TIL: Postgres JSONB keeps key order? No, it does not.',
    '',
    'See [the JSONB docs](https://www.postgresql.org/docs/current/datatype-json.html) and https://example.com/guide.',
  ].join('\n'),
  'It fails with a duplicate key error.',
  'The problem was the sequence. Here is the fix:\n\n```sql\nSELECT setval(\'events_id_seq\', max(id)) FROM events;\n```\n\n```text\nunrelated output\n```',
  'Decision: use Postgres for the event store.',
]);

describe('rules extractor', () => {
  const items = extractByRules(c);
  const of = (type: string) => items.filter((i) => i.type === type);

  it('has valid extractor info and is deterministic', async () => {
    expect(extractorSchema.safeParse(RULES_EXTRACTOR_INFO).success).toBe(true);
    expect(await rulesExtractor.extract(c)).toEqual(items);
  });

  it('finds labelled and sentence decisions, deduped', () => {
    expect(of('decision').map((i) => [i.content, i.confidence])).toEqual([
      ['use Postgres for the event store.', 0.85],
      ['We decided to keep events immutable.', 0.7],
    ]);
    expect(of('decision')[0]).toMatchObject({ messageId: 'r1-m1', quote: '**Decision:** use Postgres for the event store.', title: 'use Postgres for the event store.' });
  });

  it('finds tasks from labels, lists under a label, and checkboxes', () => {
    expect(of('task').map((i) => [i.content, i.confidence])).toEqual([
      ['Create the events table', 0.7],
      ['Write a backfill script', 0.7],
      ['add an index on stream_id', 0.8],
      ['Benchmark inserts', 0.8],
    ]);
  });

  it('finds open questions, ideas, learnings, and user questions but not requests', () => {
    const qs = of('question').map((i) => [i.content, i.confidence]);
    expect(qs).toContainEqual(['How should we handle schema migrations for old events?', 0.4]);
    expect(qs).toContainEqual(['who owns the retention policy', 0.8]);
    expect(qs.some(([q]) => String(q).startsWith('Can you'))).toBe(false);
    expect(of('idea').map((i) => i.content)).toEqual(['snapshot every 100 events']);
    expect(of('learning').map((i) => i.content)).toEqual(['Postgres JSONB keeps key order? No, it does not.']);
  });

  it('finds solutions as code after fix wording, with the code as the quote', () => {
    const sol = of('solution');
    expect(sol).toHaveLength(1);
    expect(sol[0]!.content).toContain("SELECT setval('events_id_seq'");
    expect(sol[0]!.quote!.startsWith('```sql')).toBe(true);
    expect(c.messages[3]!.content).toContain(sol[0]!.quote!);
    expect(sol[0]!.title).toBe('The problem was the sequence.');
    const short = conv('r3', 'Short', 'claude', ['My build breaks on Node 22', 'Here is the fix:\n```bash\nnvm use 22\n```']);
    expect(extractByRules(short).find((i) => i.type === 'solution')!.title).toBe('Fix: My build breaks on Node 22');
  });

  it('finds links as references with readable titles', () => {
    expect(of('reference').map((i) => [i.title, i.content])).toEqual([
      ['the JSONB docs', 'the JSONB docs: https://www.postgresql.org/docs/current/datatype-json.html'],
      ['example.com/guide', 'https://example.com/guide'],
    ]);
  });

  it('every quote is an exact passage of its message', () => {
    const byId = new Map(c.messages.map((m) => [m.id, m]));
    for (const i of items) expect(byId.get(i.messageId!)!.content.includes(i.quote!), i.quote).toBe(true);
  });

  it('ignores labels inside code, system messages and plain prose', () => {
    const quiet = conv('r2', 'Quiet', 'chatgpt', ['Hello there, nice day.', 'Example:\n```\nDecision: not real\nTODO: not real\n```\nThat is all.']);
    expect(extractByRules(quiet)).toEqual([]);
    const sys = { ...quiet, messages: [{ id: 's', role: 'system' as const, content: 'Decision: hidden system text' }] };
    expect(extractByRules(sys)).toEqual([]);
  });

  it('caps output on large synthetic conversations and stays fast', () => {
    const lib = syntheticLibrary({ conversations: 50, messagesPerConversation: 40, items: 0, projects: 0, seed: 5 });
    const start = performance.now();
    let total = 0;
    for (const conversation of lib.conversations) {
      const found = extractByRules(conversation);
      expect(found.length).toBeLessThanOrEqual(50);
      total += found.length;
    }
    expect(total).toBeGreaterThan(50);
    expect(performance.now() - start).toBeLessThan(5_000);
  });

  it('rejects when already aborted', async () => {
    const ctl = new AbortController();
    ctl.abort();
    await expect(rulesExtractor.extract(c, ctl.signal)).rejects.toThrow();
  });
});
