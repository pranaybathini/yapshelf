import { describe, expect, it } from 'vitest';
import { draftProjectMemory } from '../../src/knowledge/memory';
import { DAY, T0, conv, item, project, view } from './knowledge-fixture';

const c1 = conv('c1', 'Planning', 'chatgpt', ['Plan?', 'Sure.']);
const v = view({
  conversations: [c1],
  projects: [{ ...project('proj-0001', 'Launch'), description: 'Ship the v2 site.' }, project('proj-0002', 'Empty')],
  projectConversations: [{ projectId: 'proj-0001', conversationId: c1.id, addedAt: T0 }],
  items: [
    item('dec-old01', { type: 'decision', title: 'Launch in May', projectId: 'proj-0001', supersededBy: 'dec-new01' }),
    item('dec-new01', { type: 'decision', title: 'Launch in June', content: 'Launch in June after the beta.', projectId: 'proj-0001', supersedes: 'dec-old01', createdAt: T0 + DAY, updatedAt: T0 + DAY }),
    item('q-open001', { type: 'question', title: 'Who writes the docs?', status: 'open', conversationId: c1.id }),
    item('q-done001', { type: 'question', title: 'Which CDN?', status: 'done', projectId: 'proj-0001' }),
    item('t-open001', { type: 'task', title: 'Book the venue', status: 'open', projectId: 'proj-0001' }),
    item('learn0001', { type: 'learning', title: 'DNS takes a day', content: 'DNS changes take up to a day to spread.', projectId: 'proj-0001' }),
    item('sol-00001', { type: 'solution', title: 'Fix the build', content: 'Pin the Node version:\n```\nnvm use 22\n```', projectId: 'proj-0001' }),
    item('ref-00001', { type: 'reference', title: 'Style guide', content: 'https://example.com/style', projectId: 'proj-0001' }),
    item('rej-00001', { type: 'learning', title: 'REJECTED_SECRET', review: 'rejected', projectId: 'proj-0001' }),
    item('sug-00001', { type: 'decision', title: 'SUGGESTED_ONLY', review: 'suggested', projectId: 'proj-0001' }),
    item('oth-00001', { type: 'decision', title: 'Other project', projectId: 'proj-0002', review: 'rejected' }),
  ],
});

describe('draftProjectMemory', () => {
  const md = draftProjectMemory(v, 'proj-0001', new Date(Date.UTC(2026, 3, 2)));

  it('builds the sections from approved items only', () => {
    expect(md).toContain('# Launch\n');
    expect(md).toContain('2026-04-02');
    expect(md).toContain('Ship the v2 site.');
    expect(md).toContain('## Current decisions\n\n- **Launch in June**: Launch in June after the beta. (replaces: Launch in May)');
    expect(md).toContain('## Open questions and tasks');
    expect(md).toContain('- [ ] Question: **Who writes the docs?**');
    expect(md).toContain('- [ ] Task: **Book the venue**');
    expect(md).not.toContain('Which CDN');
    expect(md).toContain('## Key learnings');
    expect(md).toContain('**DNS takes a day**: DNS changes take up to a day to spread.');
    expect(md).toContain('**Fix the build**: Pin the Node version: (code)');
    expect(md).toContain('## References\n\n- **Style guide**: https://example.com/style');
    expect(md).not.toContain('REJECTED_SECRET');
    expect(md).not.toContain('SUGGESTED_ONLY');
    expect(md).not.toMatch(/^- \*\*Launch in May/m);
  });

  it('is deterministic and says when there is nothing to draft from', () => {
    expect(draftProjectMemory(v, 'proj-0001', new Date(Date.UTC(2026, 3, 2)))).toBe(md);
    const empty = draftProjectMemory(v, 'proj-0002', new Date(T0));
    expect(empty).toContain('No approved decisions');
    expect(empty).not.toContain('Other project');
  });

  it('escapes untrusted titles and refuses unknown projects', () => {
    const v2 = view({ projects: [project('proj-0003', '# Evil `name`')], items: [item('x-0000001', { type: 'learning', title: '[click](javascript:alert(1))', projectId: 'proj-0003' })] });
    const out = draftProjectMemory(v2, 'proj-0003', new Date(T0));
    expect(out).toContain('# \\# Evil \\`name\\`');
    expect(out).toContain('\\[click\\](javascript:alert(1))');
    expect(() => draftProjectMemory(v, 'proj-none', new Date(T0))).toThrow(/no longer/);
  });
});
