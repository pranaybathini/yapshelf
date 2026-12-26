import { periodAt, periodsBetween, type Period } from '@yapshelf/core/periods';
import { Button } from '@yapshelf/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate } from '../../format';
import { levelOf } from '../export/charts';
import { countKinds, countsLabel, type LibraryEvent } from './events';
import { usePeriods } from './use-periods';

export interface CalendarYear {
  year: number;
  days: Period[];
  /** What happened on each day. */
  events: LibraryEvent[][];
  /** Weeks are columns that start on Monday. The first day is this far down. */
  offset: number;
  /** The first day of each month. */
  months: { label: string; day: number }[];
}

export function calendarOf(events: readonly LibraryEvent[], year: number): CalendarYear {
  const days = periodsBetween(new Date(year, 0, 1).getTime(), new Date(year, 11, 31).getTime(), 'day');
  const byDay: LibraryEvent[][] = days.map(() => []);
  for (const e of events) byDay[periodAt(days, e.at)]?.push(e);
  const months = Array.from({ length: 12 }, (_, m) => {
    const first = new Date(year, m, 1);
    return { label: first.toLocaleDateString(undefined, { month: 'short' }), day: periodAt(days, first.getTime()) };
  });
  return { year, days, events: byDay, offset: (new Date(year, 0, 1).getDay() + 6) % 7, months };
}

/** One year with a square for every day. Darker days have more. */
export function Calendar({ calendar, years, onYear, picked, onPick }: { calendar: CalendarYear; years: number[]; onYear: (year: number) => void; picked: Period | undefined; onPick: (range: Period | undefined) => void }) {
  const { year, days, events: byDay, offset, months } = calendar;
  const at = years.indexOf(year);
  const most = Math.max(1, ...byDay.map((d) => d.length));
  const { active, group, button } = usePeriods(days, picked, onPick, { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 });
  const column = (day: number) => Math.floor((day + offset) / 7) + 1;

  return (
    <div className="ys-calendar">
      <div className="ys-calendar__year">
        <Button size="sm" variant="ghost" icon={<ChevronLeft />} aria-label="Year before" disabled={at <= 0} onClick={() => onYear(years[at - 1]!)} />
        <strong>{year}</strong>
        <Button size="sm" variant="ghost" icon={<ChevronRight />} aria-label="Year after" disabled={at < 0 || at >= years.length - 1} onClick={() => onYear(years[at + 1]!)} />
      </div>
      <div className="ys-calendar__scroll">
        <div className="ys-calendar__months" aria-hidden="true">
          {months.map(({ label, day }) => (
            <span key={label} style={{ gridColumn: column(day) }}>
              {label}
            </span>
          ))}
        </div>
        <div className="ys-calendar__days" role="group" aria-label="Chart" {...group}>
          {days.map((d, i) => (
            <button
              key={d.start}
              {...button(i)}
              data-level={byDay[i]!.length ? levelOf(byDay[i]!.length, most) : undefined}
              aria-label={`${formatDate(d.start)}: ${countsLabel(countKinds(byDay[i]!))}`}
              style={{ gridColumn: column(i), gridRow: ((i + offset) % 7) + 1 }}
            />
          ))}
        </div>
      </div>
      <p className="ys-when__reading" aria-hidden="true">
        {active !== undefined && days[active] ? (
          <>
            <strong>{formatDate(days[active].start)}</strong> {countsLabel(countKinds(byDay[active]!))}
          </>
        ) : (
          'Click a day or drag over several, to see what is in them.'
        )}
      </p>
    </div>
  );
}
