import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { buildContextPackage } from '../src/context';
import { planExtraction, rulesExtractor } from '../src/knowledge/extract';
import { currentDecisions, findPossibleConflicts } from '../src/knowledge/decisions';
import { draftProjectMemory } from '../src/knowledge/memory';
import { LibraryIndex, type LibrarySearchOptions } from '../src/search';
import { LibraryView } from '../src/snapshot';
import { syntheticLibrary } from '../tests/fixtures/synthetic';
import { QUERIES, collect, heapUsed, mb, median, ms, percentile, time, timeAsync } from './measure';

const SIZE = { conversations: 1_000, messagesPerConversation: 30, items: 5_000, projects: 20, seed: 2026 };
const out = (line = ''): void => void process.stdout.write(`${line}\n`);

describe('core at library scale', () => {
  it(`1,000 conversations / 30,000 messages / 5,000 items`, async () => {
    const gcAvailable = collect();
    const h0 = heapUsed();
    const gen = time(() => syntheticLibrary(SIZE));
    const lib = gen.value;
    const h1 = heapUsed();
    const json = time(() => JSON.stringify(lib));
    const jsonBytes = Buffer.byteLength(json.value, 'utf8');
    const messageCount = lib.conversations.reduce((n, c) => n + c.messages.length, 0);

    // Index: build three times, keep the median; measure the heap of one live index.
    const builds: number[] = [];
    for (let i = 0; i < 3; i++) builds.push(time(() => new LibraryIndex(lib)).ms);
    const h2 = heapUsed();
    const built = time(() => new LibraryIndex(lib));
    const index = built.value;
    const h3 = heapUsed();
    builds.push(built.ms);

    const view = time(() => new LibraryView(lib));
    const v = view.value;
    const project = [...lib.projects].sort((a, b) => v.conversationIdsFor(b.id).length - v.conversationIdsFor(a.id).length)[0]!;

    // Queries: plain and filtered variants, five runs each after a warm-up run.
    const variants: LibrarySearchOptions[] = [{}, { provider: 'claude' }, { projectId: project.id }, { kinds: ['item'] }, { itemType: 'decision' }];
    const latencies: number[] = [];
    let totalHits = 0;
    for (const q of QUERIES) {
      for (const opts of variants) {
        index.search(q, opts);
        for (let r = 0; r < 5; r++) {
          const t = time(() => index.search(q, opts));
          latencies.push(t.ms);
          if (r === 0 && Object.keys(opts).length === 0) totalHits += t.value.total;
        }
      }
    }

    const upsert = time(() => index.upsertConversation({ ...lib.conversations[0]!, title: 'Renamed for the benchmark' }));

    const ctxRuns: Record<'excerpts' | 'full' | 'none', number[]> = { excerpts: [], full: [], none: [] };
    let ctxChars = 0;
    let ctxTruncated = false;
    for (const mode of ['none', 'excerpts', 'full'] as const) {
      for (let r = 0; r < 5; r++) {
        const t = time(() => buildContextPackage(v, { projectId: project.id, transcripts: mode, now: new Date(0) }));
        ctxRuns[mode].push(t.ms);
        if (mode === 'excerpts') {
          ctxChars = t.value.chars;
          ctxTruncated = t.value.truncated;
        }
      }
    }

    const memory = time(() => draftProjectMemory(v, project.id, new Date(0)));
    const decisions = time(() => currentDecisions(v));
    const conflicts = time(() => findPossibleConflicts(lib.items));
    const plan = await timeAsync(() => planExtraction(lib.conversations, lib.items, rulesExtractor, { concurrency: 4 }));

    const cpu = os.cpus();
    out();
    out('YapShelf core benchmark');
    out(`Machine: ${cpu.length} CPUs (${cpu[0]?.model ?? 'unknown'}), ${mb(os.totalmem())} RAM, Node ${process.version}, ${os.platform()} ${os.arch()}`);
    out(`Heap measurements: ${gcAvailable ? 'after forced GC' : 'WITHOUT forced GC (run with --expose-gc for stable numbers)'}`);
    out();
    out(`Library: ${lib.conversations.length} conversations, ${messageCount} messages, ${lib.items.length} items, ${lib.projects.length} projects`);
    out(`  generate synthetic library      ${ms(gen.ms)}   heap +${mb(h1 - h0)}`);
    out(`  snapshot JSON size              ${mb(jsonBytes)} (stringify ${ms(json.ms)})`);
    out(`LibraryIndex (${index.size} documents)`);
    out(`  build (median of ${builds.length})            ${ms(median(builds))}   [${builds.map((b) => b.toFixed(0)).join(', ')} ms]`);
    out(`  heap of one index               +${mb(h3 - h2)}`);
    out(`  queries: ${QUERIES.length} queries x ${variants.length} filter variants x 5 runs = ${latencies.length}`);
    out(`  query latency median            ${ms(median(latencies))}`);
    out(`  query latency p95               ${ms(percentile(latencies, 95))}`);
    out(`  query latency max               ${ms(Math.max(...latencies))}`);
    out(`  hits per unfiltered query (avg) ${(totalHits / QUERIES.length).toFixed(0)}`);
    out(`  upsert one conversation         ${ms(upsert.ms)}`);
    out(`LibraryView build                 ${ms(view.ms)}`);
    out(`Context package, largest project (${v.conversationIdsFor(project.id).length} conversations, ${v.itemsFor(project.id).length} items)`);
    for (const mode of ['none', 'excerpts', 'full'] as const) out(`  transcripts=${mode.padEnd(8)} median   ${ms(median(ctxRuns[mode]))}`);
    out(`  excerpts package size           ${ctxChars} chars, truncated=${ctxTruncated}`);
    out(`Knowledge`);
    out(`  draftProjectMemory              ${ms(memory.ms)}`);
    out(`  currentDecisions (all)          ${ms(decisions.ms)} -> ${decisions.value.length}`);
    out(`  findPossibleConflicts (all)     ${ms(conflicts.ms)} -> ${conflicts.value.length}`);
    out(`  planExtraction, rules, 1,000 conversations  ${ms(plan.ms)} -> ${plan.value.toCreate.length} new, ${plan.value.duplicates} duplicates`);
    out();

    expect(messageCount).toBe(30_000);
    expect(index.size).toBe(1_000 + 30_000 + 5_000);
  });
});
