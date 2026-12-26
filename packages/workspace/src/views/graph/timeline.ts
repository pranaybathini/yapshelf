import type { KnowledgeGraph } from '@yapshelf/core/graph';
import { fittingUnit, periodsBetween, type PeriodUnit } from '@yapshelf/core/periods';
import type { Place } from './forces';
import type { Lane } from './lanes';
import type { Shape } from './shapes';

const GAP = 11;
/** Rows are stretched towards this height, as a part of the width, when there are few chats. */
const TALL = 0.8;
const TALLEST_ROW = GAP * 10;

/** The short name of a period, with the year where a new one starts. */
export function periodLabel(start: number, unit: PeriodUnit, first: boolean): string {
  const d = new Date(start);
  if (unit === 'year') return String(d.getFullYear());
  if (unit === 'day' || unit === 'week') return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return d.toLocaleDateString(undefined, first || d.getMonth() === 0 ? { month: 'short', year: 'numeric' } : { month: 'short' });
}

/** Every chat at its date, in the row of its topic. Chats of the same days stand above each other. */
export function timelineShape(graph: KnowledgeGraph, lanes: readonly Lane[], dates: ReadonlyMap<string, number>): Shape | undefined {
  const all = lanes.flatMap((lane) => lane.nodes.map((n) => dates.get(n.ref) ?? 0));
  if (!all.length) return;
  const [first, last] = [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))];
  const unit = fittingUnit(first, last, 14);
  const periods = periodsBetween(first, last, unit);
  const [from, to] = [periods[0]!.start, periods.at(-1)!.end];
  const width = Math.max(560, Math.sqrt(all.length) * 46);
  const xOf = (date: number) => ((date - from) / (to - from)) * width;

  const index = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const places: Place[] = graph.nodes.map(() => ({ x: 0, y: 0 }));
  const stacks = lanes.map((lane) => {
    const dots = lane.nodes.map((n) => ({ i: index.get(n.id)!, x: xOf(dates.get(n.ref) ?? 0) })).sort((a, b) => a.x - b.x);
    const placed: Place[] = [];
    let near = 0;
    let reach = 1;
    for (const { x } of dots) {
      while (placed[near] && placed[near]!.x <= x - GAP) near++;
      // From the middle of the row outwards, the first spot that is free.
      let y = 0;
      for (let k = 1; placed.slice(near).some((p) => Math.hypot(p.x - x, p.y - y) < GAP); k++) y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * GAP;
      placed.push({ x, y });
      reach = Math.max(reach, Math.abs(y) / GAP);
    }
    return { lane, dots, placed, height: (reach * 2 + 3) * GAP };
  });

  const spare = Math.max(0, width * TALL - stacks.reduce((sum, s) => sum + s.height, 0)) / stacks.length;
  let top = 0;
  const rows = stacks.map(({ lane, dots, placed, height }) => {
    const bottom = top + Math.max(height, Math.min(TALLEST_ROW, height + spare));
    dots.forEach(({ i }, d) => (places[i] = { x: placed[d]!.x, y: (top + bottom) / 2 + placed[d]!.y }));
    const row = { label: lane.label, cluster: lane.cluster, top, bottom };
    top = bottom;
    return row;
  });
  return {
    gap: GAP,
    places,
    chart: { width, lanes: rows, ticks: periods.map((p, i) => ({ x: xOf(p.start), label: periodLabel(p.start, unit, i === 0) })) },
  };
}
