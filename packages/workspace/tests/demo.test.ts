import { describe, expect, it } from 'vitest';
import { seedDemo } from '../dev/demo-data';
import { newRepo } from './helpers';

describe('playground demo data', () => {
  it('seeds through the real Repository without errors', async () => {
    const repo = newRepo();
    await seedDemo(repo);
    const projects = await repo.listProjects();
    expect(projects.map((p) => p.name).sort()).toEqual(['Lisbon in May', 'Reading app launch']);
    const items = await repo.listItems({ includeSuperseded: true });
    expect(items.filter((i) => i.supersededBy)).toHaveLength(1);
    expect(items.filter((i) => i.review === 'suggested').length).toBeGreaterThan(0);
    expect(items.every((i) => !i.anchor || i.anchor.sourceStatus === 'ok')).toBe(true);
    expect(await repo.memoryRevisions(projects.find((p) => p.name === 'Reading app launch')!.id)).toHaveLength(2);
  });
});
