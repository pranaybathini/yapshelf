import { describe, expect, it } from 'vitest';
import { fittingUnit, periodAt, periodsBetween } from '../../src/periods';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

describe('periods', () => {
  it('cuts time into days, weeks, months, quarters and years that touch each other', () => {
    for (const unit of ['day', 'week', 'month', 'quarter', 'year'] as const) {
      const list = periodsBetween(at(2025, 1, 15), at(2025, 11, 3), unit);
      expect(list[0]!.start).toBeLessThanOrEqual(at(2025, 1, 15));
      expect(list.at(-1)!.end).toBeGreaterThan(at(2025, 11, 3));
      for (let i = 1; i < list.length; i++) expect(list[i]!.start).toBe(list[i - 1]!.end);
    }
    expect(periodsBetween(at(2025, 1, 15), at(2025, 11, 3), 'month')).toHaveLength(11);
    expect(periodsBetween(at(2025, 1, 15), at(2025, 11, 3), 'quarter')).toHaveLength(4);
    expect(periodsBetween(at(2024, 12, 31), at(2025, 1, 1), 'year')).toHaveLength(2);
  });

  it('starts weeks on Monday and days at midnight, also where the clock changes', () => {
    expect(new Date(periodsBetween(at(2026, 4, 9), at(2026, 4, 9), 'week')[0]!.start).getDay()).toBe(1);
    for (const p of periodsBetween(at(2026, 3, 1), at(2026, 11, 30), 'day')) expect(new Date(p.start).getHours()).toBe(0);
  });

  it('finds the period of a moment', () => {
    const list = periodsBetween(at(2025, 1, 1), at(2025, 12, 31), 'month');
    expect(periodAt(list, at(2025, 3, 31, 23))).toBe(2);
    expect(periodAt(list, list[4]!.start)).toBe(4);
    expect(periodAt(list, at(2024, 6, 1))).toBe(-1);
    expect(periodAt(list, at(2026, 6, 1))).toBe(-1);
  });

  it('picks the finest unit that does not make too many', () => {
    expect(fittingUnit(at(2025, 1, 1), at(2025, 1, 10), 14)).toBe('day');
    expect(fittingUnit(at(2025, 1, 1), at(2025, 12, 31), 14)).toBe('month');
    expect(fittingUnit(at(2023, 1, 1), at(2025, 12, 31), 14)).toBe('quarter');
    expect(fittingUnit(at(1990, 1, 1), at(2025, 12, 31), 14)).toBe('year');
    expect(fittingUnit(at(2025, 1, 1), at(2025, 1, 3), 14, ['week', 'month'])).toBe('week');
  });
});
