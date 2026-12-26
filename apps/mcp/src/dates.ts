import { isoDay } from '@yapshelf/core/periods';
import type { Conversation } from '@yapshelf/core/schema';
import { z } from 'zod';
import { InvalidDateError } from './format';

/** Whole days in the time zone of this computer, which is the one the person thinks in. */
export interface Dates {
  since?: string;
  until?: string;
}

export const DATES = {
  since: z.string().trim().max(40).optional().describe('First day to include, as YYYY-MM-DD.'),
  until: z.string().trim().max(40).optional().describe('Last day to include, as YYYY-MM-DD.'),
};

function dayStart(value: string, name: string, move = 0): number {
  const [, y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) ?? [];
  const at = new Date(Number(y), Number(m) - 1, Number(d));
  // 31 February would quietly become 3 March.
  if (!y || isoDay(at.getTime()) !== value) throw new InvalidDateError(`${name} must be a real day written as YYYY-MM-DD, for example 2026-03-01.`);
  return new Date(Number(y), Number(m) - 1, Number(d) + move).getTime();
}

/** Tells whether a moment is in the period, or undefined when any moment is. */
export function during({ since, until }: Dates): ((at: number | undefined) => boolean) | undefined {
  if (!since && !until) return undefined;
  const from = since ? dayStart(since, 'since') : -Infinity;
  const to = until ? dayStart(until, 'until', 1) : Infinity;
  if (to <= from) throw new InvalidDateError('until is before since. Swap them.');
  return (at) => at !== undefined && at >= from && at < to;
}

/** True when the chat was started, continued or written in then. */
export const happened = (c: Conversation, then: (at: number | undefined) => boolean): boolean =>
  then(c.createdAt ?? c.savedAt) || then(c.updatedAt) || c.messages.some((m) => then(m.createdAt));
