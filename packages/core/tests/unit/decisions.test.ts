import { describe, expect, it } from 'vitest';
import { currentDecisions, decisionChain, findPossibleConflicts } from '../../src/knowledge/decisions';
import { DAY, T0, conv, item, project, view } from './knowledge-fixture';

const c1 = conv('c1', 'Storage', 'claude', ['Which database?', 'Postgres.']);
const d1 = item('dec-0001', { type: 'decision', title: 'Use SQLite', createdAt: T0, updatedAt: T0, supersededBy: 'dec-0002', projectId: 'proj-0001' });
const d2 = item('dec-0002', { type: 'decision', title: 'Use MySQL', createdAt: T0 + DAY, updatedAt: T0 + DAY, supersedes: 'dec-0001', supersededBy: 'dec-0003', projectId: 'proj-0001' });
const d3 = item('dec-0003', { type: 'decision', title: 'Use Postgres', createdAt: T0 + 2 * DAY, updatedAt: T0 + 2 * DAY, supersedes: 'dec-0002', projectId: 'proj-0001' });
const other = item('dec-0004', { type: 'decision', title: 'Deploy on Fridays never', createdAt: T0 + 3 * DAY, updatedAt: T0 + 3 * DAY, conversationId: c1.id });
const rejected = item('dec-0005', { type: 'decision', title: 'Rewrite in Go', review: 'rejected', projectId: 'proj-0001' });
const note = item('note-0001', { type: 'note', title: 'Not a decision', projectId: 'proj-0001' });

const v = view({
  conversations: [c1],
  projects: [project('proj-0001', 'Storage')],
  projectConversations: [{ projectId: 'proj-0001', conversationId: c1.id, addedAt: T0 }],
  items: [d1, d2, d3, other, rejected, note],
});

describe('decisionChain', () => {
  it('returns the whole history from any member, oldest first', () => {
    for (const id of ['dec-0001', 'dec-0002', 'dec-0003']) expect(decisionChain(v, id).map((i) => i.id)).toEqual(['dec-0001', 'dec-0002', 'dec-0003']);
    expect(decisionChain(v, 'dec-0004').map((i) => i.id)).toEqual(['dec-0004']);
    expect(decisionChain(v, 'nope')).toEqual([]);
  });

  it('survives loops and dangling or one-sided links', () => {
    const a = item('loop-000a', { type: 'decision', title: 'A', supersedes: 'loop-000b', supersededBy: 'loop-000b' });
    const b = item('loop-000b', { type: 'decision', title: 'B', supersedes: 'loop-000a', supersededBy: 'loop-000a' });
    const lv = view({ items: [a, b] });
    expect(decisionChain(lv, 'loop-000a').length).toBeLessThanOrEqual(2);
    const dangling = item('dang-0001', { type: 'decision', title: 'D', supersedes: 'gone-0001', supersededBy: 'gone-0002' });
    expect(decisionChain(view({ items: [dangling] }), 'dang-0001').map((i) => i.id)).toEqual(['dang-0001']);
    // B claims to replace A, but A does not point back: not followed.
    const x = item('half-000a', { type: 'decision', title: 'X' });
    const y = item('half-000b', { type: 'decision', title: 'Y', supersedes: 'half-000a' });
    expect(decisionChain(view({ items: [x, y] }), 'half-000b').map((i) => i.id)).toEqual(['half-000b']);
  });
});

describe('currentDecisions', () => {
  it('lists decisions in force, newest first, with their history', () => {
    const all = currentDecisions(v);
    expect(all.map((d) => d.item.id)).toEqual(['dec-0004', 'dec-0003']);
    expect(all[1]!.history.map((i) => i.id)).toEqual(['dec-0001', 'dec-0002', 'dec-0003']);
    expect(all[0]!.history.map((i) => i.id)).toEqual(['dec-0004']);
  });

  it('scopes to a project, including items from its conversations', () => {
    expect(currentDecisions(v, 'proj-0001').map((d) => d.item.id)).toEqual(['dec-0004', 'dec-0003']);
    expect(currentDecisions(v, 'proj-none')).toEqual([]);
  });

  it('treats a decision whose replacement is missing as current', () => {
    const lone = item('lone-0001', { type: 'decision', title: 'Lone', supersededBy: 'gone-0001' });
    expect(currentDecisions(view({ items: [lone] })).map((d) => d.item.id)).toEqual(['lone-0001']);
  });
});

describe('findPossibleConflicts', () => {
  const dec = (id: string, title: string, over = {}) => item(id, { type: 'decision', title, projectId: 'proj-0001', ...over });

  it('flags a negated twin', () => {
    const out = findPossibleConflicts([dec('c-000001', 'Use Redis for session storage'), dec('c-000002', "Don't use Redis for session storage")]);
    expect(out).toHaveLength(1);
    expect(out[0]!.reason).toMatch(/negated/);
    expect([out[0]!.a.id, out[0]!.b.id]).toEqual(['c-000001', 'c-000002']);
  });

  it('flags opposite words and different choices for the same thing', () => {
    expect(findPossibleConflicts([dec('o-000001', 'Enable telemetry in production builds'), dec('o-000002', 'Disable telemetry in production builds')])[0]!.reason).toMatch(/enable.*disable/);
    const choice = findPossibleConflicts([dec('p-000001', 'Use Postgres for the event store'), dec('p-000002', 'Use SQLite for the event store')]);
    expect(choice[0]!.reason).toMatch(/postgres.*sqlite/);
  });

  it('stays quiet for unrelated, identical, complementary, cross-project or replaced decisions', () => {
    expect(findPossibleConflicts([dec('q-000001', 'Use Postgres for the event store'), dec('q-000002', 'Ship the mobile release on Tuesday')])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000003', 'Use Postgres for the event store'), dec('q-000004', 'Use Postgres for the event store')])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000005', 'Use Postgres for the event store'), dec('q-000006', 'Use Postgres for the event store and nightly backups')])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000007', 'Use Redis for session storage'), dec('q-000008', "Don't use Redis for session storage", { projectId: 'proj-0002' })])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000009', 'Use Redis for session storage', { supersededBy: 'q-000010' }), dec('q-000010', "Don't use Redis for session storage")])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000011', 'Use Redis for session storage', { review: 'rejected' }), dec('q-000012', "Don't use Redis for session storage")])).toEqual([]);
    expect(findPossibleConflicts([item('q-000013', { type: 'note', title: 'Use Redis for session storage' }), dec('q-000014', "Don't use Redis for session storage")])).toEqual([]);
    // Same choice for different things, or ids that differ, are not conflicts.
    expect(findPossibleConflicts([dec('q-000017', 'Use raised beds for the tomato seedlings'), dec('q-000018', 'Use raised beds for the herb seedlings')])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000019', 'Use Redux for the suspense cache (8bc9)'), dec('q-000020', 'Use Redux for the suspense cache (6e5a)')])).toEqual([]);
    expect(findPossibleConflicts([dec('q-000021', 'Switch to Postgres for the event store'), dec('q-000022', 'Switch to SQLite for the event store')])).toHaveLength(1);
    // Short decisions with too few shared words are never compared.
    expect(findPossibleConflicts([dec('q-000015', 'Use Rust'), dec('q-000016', 'Use Go')])).toEqual([]);
  });

  it('groups by conversation when there is no project', () => {
    const a = item('r-000001', { type: 'decision', title: 'Use Redis for session storage', conversationId: 'claude:x1' });
    const b = item('r-000002', { type: 'decision', title: 'Never use Redis for session storage', conversationId: 'claude:x1' });
    const c = item('r-000003', { type: 'decision', title: 'Never use Redis for session storage', conversationId: 'claude:x2' });
    expect(findPossibleConflicts([a, b, c]).map((p) => [p.a.id, p.b.id])).toEqual([['r-000001', 'r-000002']]);
  });
});
