import type { Drawing } from '@yapshelf/core/drawing';
import { periodAt, type Period, type PeriodUnit } from '@yapshelf/core/periods';
import { useLayoutEffect, useRef } from 'react';
import { formatNumber } from '../../format';
import { barsDrawing } from '../export/charts';
import { HUES, type Palette } from '../graph/look';
import { countsLabel, KIND_NAMES, kindLabel, KINDS, type Counts, type Kind, type LibraryEvent } from './events';
import { rangeLabel } from './range';
import { usePeriods } from './use-periods';

/** Round steps for the scale: at most four lines above zero, and never half a chat. */
export function scaleFor(most: number): number[] {
  const rough = Math.max(1, most / 4);
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(most / step) }, (_, i) => (i + 1) * step);
}

/** How much of each kind there is in each period. */
export function countPeriods(events: readonly LibraryEvent[], periods: readonly Period[]): Counts[] {
  const all: Counts[] = periods.map(() => ({}));
  for (const e of events) {
    const period = all[periodAt(periods, e.at)];
    if (period) period[e.kind] = (period[e.kind] ?? 0) + 1;
  }
  return all;
}

/** The same chart for a file. */
export function barsFile(counts: readonly Counts[], periods: readonly Period[], unit: PeriodUnit, page: { title: string; clear: boolean; palette: Palette }): Drawing {
  const color = (kind: Kind) => page.palette.hues[HUES.indexOf(KINDS[kind].hue)]!;
  const labels = labelEvery(periods, unit);
  const present = KIND_NAMES.filter((k) => counts.some((c) => c[k]));
  return barsDrawing(
    page,
    counts.map((c, i) => ({ label: labels.get(i), parts: KIND_NAMES.filter((k) => c[k]).map((k) => ({ value: c[k]!, color: color(k) })) })),
    scaleFor(Math.max(1, ...counts.map(total))),
    present.length > 1 ? present.map((k) => ({ label: kindLabel(k), color: color(k) })) : [],
  );
}

const total = (counts: Counts) => Object.values(counts).reduce((a, b) => a + b, 0);

/** How much there is per week, month or year, stacked by what it is. */
export function Bars({ counts, periods, unit, picked, onPick }: { counts: Counts[]; periods: Period[]; unit: PeriodUnit; picked: Period | undefined; onPick: (range: Period | undefined) => void }) {
  const totals = counts.map(total);
  const scale = scaleFor(Math.max(1, ...totals));
  const top = scale.at(-1)!;
  const { active, group, button } = usePeriods(periods, picked, onPick, { ArrowLeft: -1, ArrowRight: 1 });

  // The newest part first, when there is more than fits.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [periods.length]);

  const labelled = labelEvery(periods, unit);
  return (
    <div className="ys-bars-chart">
      <div className="ys-bars-chart__scale" aria-hidden="true">
        {[0, ...scale].map((n) => (
          <span key={n} style={{ bottom: `${(n / top) * 100}%` }}>
            {formatNumber(n)}
          </span>
        ))}
      </div>
      <div className="ys-bars-chart__scroll" ref={scroller}>
        <div className="ys-bars-chart__plot" role="group" aria-label="Chart" data-picked={!!picked} style={{ minWidth: periods.length * 7 }} {...group}>
          {scale.map((n) => (
            <i key={n} className="ys-bars-chart__line" style={{ bottom: `${(n / top) * 100}%` }} />
          ))}
          {periods.map((p, i) => (
            <button key={p.start} {...button(i)} aria-label={`${rangeLabel(p)}: ${countsLabel(counts[i]!)}`}>
              <span className="ys-bars-chart__bar" style={{ height: `${(totals[i]! / top) * 100}%` }}>
                {KIND_NAMES.filter((k) => counts[i]![k]).map((k) => (
                  <span key={k} style={{ flexGrow: counts[i]![k], background: `var(--ys-chart-${KINDS[k].hue})` }} />
                ))}
              </span>
              {labelled.has(i) && (
                <span className="ys-bars-chart__date" aria-hidden="true">
                  {labelled.get(i)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="ys-when__reading" aria-hidden="true">
        {active !== undefined && periods[active] ? (
          <>
            <strong>{rangeLabel(periods[active])}</strong> {countsLabel(counts[active]!)}
          </>
        ) : (
          'Click a bar or drag over several, to see what is in them.'
        )}
      </p>
    </div>
  );
}

/** Dates under the bars, far enough apart that they never touch. The year stands below where a new one starts. */
export function labelEvery(periods: readonly Period[], unit: PeriodUnit): Map<number, string> {
  const labels = new Map<number, string>();
  const spacing = Math.max(1, Math.ceil(periods.length / 10));
  let last = -Infinity;
  let year: number | undefined;
  periods.forEach((p, i) => {
    const d = new Date(p.start);
    const before = i ? new Date(periods[i - 1]!.start) : undefined;
    const starts = unit === 'year' || unit === 'month' || !before || before.getMonth() !== d.getMonth();
    if (!starts) return;
    // The first month is often cut off. It gives way to a whole one right after it.
    if (last === 0 && i < spacing) {
      labels.delete(0);
      year = undefined;
    } else if (i - last < spacing) return;
    const month = d.toLocaleDateString(undefined, { month: 'short' });
    labels.set(i, unit === 'year' ? String(d.getFullYear()) : d.getFullYear() === year ? month : `${month}\n${d.getFullYear()}`);
    year = d.getFullYear();
    last = i;
  });
  return labels;
}
