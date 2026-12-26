/** Cuts time into days, weeks, months, quarters or years, in the time zone of this device. */
export type PeriodUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface Period {
  start: number;
  /** The start of the next one. */
  end: number;
}

/** The start of the period that holds `at`, moved on by a number of periods. */
function startOf(at: number, unit: PeriodUnit, move = 0): number {
  const d = new Date(at);
  const [y, m, day] = [d.getFullYear(), d.getMonth(), d.getDate()];
  // Dates and not fixed lengths: months differ, and a day is not 24 hours when the clock changes.
  if (unit === 'day') return new Date(y, m, day + move).getTime();
  if (unit === 'week') return new Date(y, m, day - ((d.getDay() + 6) % 7) + move * 7).getTime();
  if (unit === 'month') return new Date(y, m + move, 1).getTime();
  if (unit === 'quarter') return new Date(y, m - (m % 3) + move * 3, 1).getTime();
  return new Date(y + move, 0, 1).getTime();
}

/** All periods from the one with `from` to the one with `to`. Weeks start on Monday. */
export function periodsBetween(from: number, to: number, unit: PeriodUnit): Period[] {
  const periods: Period[] = [];
  for (let start = startOf(from, unit); start <= to; ) {
    const end = startOf(start, unit, 1);
    periods.push({ start, end });
    start = end;
  }
  return periods;
}

/** The position of the period that holds a moment, or -1. */
export function periodAt(periods: readonly Period[], at: number): number {
  let [low, high] = [0, periods.length - 1];
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (at < periods[middle]!.start) high = middle - 1;
    else if (at >= periods[middle]!.end) low = middle + 1;
    else return middle;
  }
  return -1;
}

const DAYS: Record<PeriodUnit, number> = { day: 1, week: 7, month: 30, quarter: 91, year: 365 };

/** The finest unit that gives at most `most` periods. The coarsest one when none does. */
export function fittingUnit(from: number, to: number, most: number, units: readonly PeriodUnit[] = ['day', 'week', 'month', 'quarter', 'year']): PeriodUnit {
  const days = (to - from) / 86_400_000;
  return units.find((unit) => days / DAYS[unit] <= most - 1) ?? units.at(-1)!;
}

/** The day in the time zone of the person, like 2025-06-21. */
export function isoDay(at: number): string {
  const d = new Date(at);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}
