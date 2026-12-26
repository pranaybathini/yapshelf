import { fittingUnit, periodAt, periodsBetween } from '@yapshelf/core/periods';
import { PROVIDERS, type Conversation } from '@yapshelf/core/schema';
import { providerLabel } from '../../format';
import { rangeLabel } from '../timeline/range';
import type { Lane } from './lanes';
import { periodLabel } from './timeline';

export type HeatColumns = 'time' | 'app';

export interface HeatTable {
  /** `short` fits above a column, `full` says exactly what it is. */
  columns: { short: string; full: string }[];
  /** The nodes in each cell, row by row. */
  cells: string[][][];
}

/** The chats of each row, divided over time or over the apps they are from. */
export function heatTable(lanes: readonly Lane[], by: HeatColumns, dates: ReadonlyMap<string, number>, chats: ReadonlyMap<string, Conversation>): HeatTable {
  const cells = (count: number, columnOf: (ref: string) => number) =>
    lanes.map((lane) => {
      const row: string[][] = Array.from({ length: count }, () => []);
      for (const n of lane.nodes) row[columnOf(n.ref)]?.push(n.id);
      return row;
    });
  if (by === 'app') {
    const apps = PROVIDERS.filter((p) => lanes.some((lane) => lane.nodes.some((n) => chats.get(n.ref)?.provider === p)));
    return { columns: apps.map((p) => ({ short: providerLabel(p), full: providerLabel(p) })), cells: cells(apps.length, (ref) => apps.indexOf(chats.get(ref)!.provider)) };
  }
  const all = lanes.flatMap((lane) => lane.nodes.map((n) => dates.get(n.ref) ?? 0));
  if (!all.length) return { columns: [], cells: cells(0, () => 0) };
  const [first, last] = [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))];
  const unit = fittingUnit(first, last, 13, ['week', 'month', 'quarter', 'year']);
  const periods = periodsBetween(first, last, unit);
  return { columns: periods.map((p, i) => ({ short: periodLabel(p.start, unit, i === 0), full: rangeLabel(p) })), cells: cells(periods.length, (ref) => periodAt(periods, dates.get(ref) ?? 0)) };
}
