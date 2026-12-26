import type { Period } from '@yapshelf/core/periods';

/** The days of a stretch of time in as few words as possible: "April 2025", "6 Apr to 21 Jun 2025". */
export function rangeLabel({ start, end }: Period, locale?: string): string {
  const [first, last] = [new Date(start), new Date(end - 1)];
  const say = (d: Date, how: Intl.DateTimeFormatOptions) => d.toLocaleDateString(locale, how);
  const oneYear = first.getFullYear() === last.getFullYear();
  if (first.getDate() === 1 && new Date(end).getDate() === 1) {
    if (oneYear && first.getMonth() === 0 && last.getMonth() === 11) return String(first.getFullYear());
    const to = say(last, { month: 'long', year: 'numeric' });
    if (oneYear && first.getMonth() === last.getMonth()) return to;
    return `${say(first, oneYear ? { month: 'long' } : { month: 'long', year: 'numeric' })} to ${to}`;
  }
  const to = say(last, { day: 'numeric', month: 'short', year: 'numeric' });
  if (oneYear && first.getMonth() === last.getMonth() && first.getDate() === last.getDate()) return to;
  return `${say(first, oneYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })} to ${to}`;
}
