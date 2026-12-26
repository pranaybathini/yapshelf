import { describe, expect, it } from 'vitest';
import { pace, REST_AFTER, scatter, threads } from '../../src/components/hero/net';

describe('the net behind the first screen', () => {
  it('is the same net on every visit, spread over the whole ground', () => {
    const points = scatter(60);
    expect(points).toEqual(scatter(60));
    expect(points).toHaveLength(60);
    for (const [left, top] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]] as const) {
      const here = points.filter((p) => p.x >= left && p.x < left + 0.5 && p.y >= top && p.y < top + 0.5);
      expect(here.length).toBeGreaterThan(8);
    }
  });

  it('joins only points that are near each other, once, and near ones more strongly', () => {
    const dots = [
      { x: 0, y: 0, depth: 0 },
      { x: 30, y: 0, depth: 0 },
      { x: 90, y: 0, depth: 0 },
      { x: 400, y: 0, depth: 0 },
    ];
    const joined = threads(dots, 100);
    expect(joined.map(({ a, b }) => [a, b])).toEqual([[0, 1], [0, 2], [1, 2]]);
    const [near, far, between] = joined.map((t) => t.strength) as [number, number, number];
    expect(near).toBeGreaterThan(between);
    expect(between).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeLessThanOrEqual(1);
  });

  it('does not join points that only look near, because one is far behind the other', () => {
    expect(threads([{ x: 0, y: 0, depth: 0 }, { x: 10, y: 0, depth: 1 }], 100)).toEqual([]);
  });

  it('comes to rest by itself within five seconds', () => {
    expect(REST_AFTER).toBeLessThanOrEqual(5000);
    expect(pace(0)).toBe(1);
    expect(pace(REST_AFTER)).toBe(0);
    expect(pace(REST_AFTER * 3)).toBe(0);
    let before = 1;
    for (let t = 0; t <= REST_AFTER; t += 100) {
      expect(pace(t)).toBeLessThanOrEqual(before);
      before = pace(t);
    }
  });
});
