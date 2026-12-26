import { fittingUnit, isoDay, periodsBetween, type Period } from '@yapshelf/core/periods';
import { Button, Input, Select } from '@yapshelf/ui';
import { useDeferredValue, useMemo, useState } from 'react';
import { useLibrary } from '../../context';
import { monthYear } from '../../format';
import { calendarDrawing } from '../export/charts';
import { ExportButton } from '../export/ExportButton';
import type { Exportable } from '../export/exportable';
import type { Palette } from '../graph/look';
import { Bars, barsFile, countPeriods } from './Bars';
import { Calendar, calendarOf } from './Calendar';
import { countKinds, countsLabel, eventsOf, KIND_NAMES, kindLabel, KINDS } from './events';
import { rangeLabel } from './range';

const CHARTS = { calendar: 'Calendar', week: 'Weeks', month: 'Months', year: 'Years' } as const;
type Chart = keyof typeof CHARTS;

/** When things happened: a chart to see how much and when, and the list of what is in the part you pick. */
export function Timeline() {
  const lib = useLibrary();
  const [text, setText] = useState('');
  const [kind, setKind] = useState('');
  const [project, setProject] = useState('');
  const [chart, setChart] = useState<Chart>();
  const [picked, setPicked] = useState<Period>();
  const [limit, setLimit] = useState(60);
  const [chosenYear, setChosenYear] = useState<number>();

  const events = useMemo(() => eventsOf(lib, project), [lib, project]);
  const needle = useDeferredValue(text.trim().toLowerCase());
  const matching = useMemo(
    () => events.filter((e) => (!kind || e.kind === kind) && (!needle || `${e.title} ${e.body}`.toLowerCase().includes(needle))),
    [events, kind, needle],
  );
  // The dates stay when you filter, so that you can compare.
  const [last, first] = [events[0]?.at ?? 0, events.at(-1)?.at ?? 0];
  const shown: Chart = chart ?? (fittingUnit(first, last, 60, ['week', 'month', 'year']) as Chart);
  const periods = useMemo(() => (shown === 'calendar' || !last ? [] : periodsBetween(first, last, shown)), [first, last, shown]);
  const counts = useMemo(() => countPeriods(matching, periods), [matching, periods]);
  const years = useMemo(() => [...new Set(matching.map((e) => new Date(e.at).getFullYear()))].sort((a, b) => a - b), [matching]);
  const year = chosenYear !== undefined && years.includes(chosenYear) ? chosenYear : (years.at(-1) ?? new Date().getFullYear());
  const calendar = useMemo(() => (shown === 'calendar' ? calendarOf(matching, year) : undefined), [shown, matching, year]);
  const rows = useMemo(() => (picked ? matching.filter((e) => e.at >= picked.start && e.at < picked.end) : matching), [matching, picked]);
  // One month needs no headings: its name is above the list already.
  const oneMonth = !!picked && rows.length > 0 && monthYear(rows[0]!.at) === monthYear(rows.at(-1)!.at);
  const present = KIND_NAMES.filter((k) => matching.some((e) => e.kind === k));
  const pick = (range: Period | undefined) => {
    setPicked(range);
    setLimit(60);
  };

  const exportable = (palette: Palette): Exportable => {
    const days = calendar ? calendar.days : periods;
    const perDay = calendar ? calendar.events.map(countKinds) : counts;
    return {
      name: calendar ? `Calendar ${year}` : `Timeline by ${shown}`,
      draw: ({ clear }) =>
        calendar || shown === 'calendar'
          ? calendarDrawing({ title: String(year), clear, palette }, calendar!.events.map((e) => e.length), calendar!.offset, calendar!.months)
          : barsFile(counts, periods, shown, { title: `Per ${shown}`, clear, palette }),
      rows: () => [
        [calendar ? 'day' : `${shown} from`, ...present.map((k) => kindLabel(k).toLowerCase())],
        ...days.map((p, i) => [isoDay(p.start), ...present.map((k) => String(perDay[i]![k] ?? 0))]),
      ],
    };
  };

  return (
    <>
      <div className="ys-button-row">
        <Input label="Filter timeline" hideLabel placeholder="Filter timeline" value={text} onChange={(e) => setText(e.target.value)} />
        <Select
          label="Event type"
          hideLabel
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          options={['', ...KIND_NAMES].map((value) => ({ value, label: value || 'All events' }))}
        />
        <Select
          label="Timeline project"
          hideLabel
          value={project}
          onChange={(e) => setProject(e.target.value)}
          options={[{ label: 'All projects', value: '' }, ...lib.projects.map((p) => ({ value: p.id, label: p.name }))]}
        />
      </div>
      {events.length > 0 && (
        <div className="ys-when">
          <div className="ys-when__head">
            <div className="ys-segmented" role="group" aria-label="Type of chart">
              {(Object.keys(CHARTS) as Chart[]).map((c) => (
                <button key={c} type="button" aria-pressed={shown === c} onClick={() => setChart(c)}>
                  {CHARTS[c]}
                </button>
              ))}
            </div>
            {shown !== 'calendar' && present.length > 1 && (
              <ul className="ys-when__legend" aria-label="Colours">
                {present.map((k) => (
                  <li key={k}>
                    <i style={{ background: `var(--ys-chart-${KINDS[k].hue})` }} />
                    {kindLabel(k)}
                  </li>
                ))}
              </ul>
            )}
            <ExportButton what="timeline" source={exportable} />
          </div>
          {calendar ? (
            <Calendar calendar={calendar} years={years} onYear={setChosenYear} picked={picked} onPick={pick} />
          ) : (
            shown !== 'calendar' && <Bars counts={counts} periods={periods} unit={shown} picked={picked} onPick={pick} />
          )}
        </div>
      )}
      {picked && (
        <div className="ys-when__picked" role="status">
          <h2>{rangeLabel(picked)}</h2>
          <span>{countsLabel(countKinds(rows))}</span>
          <Button size="sm" onClick={() => pick(undefined)}>
            Show everything
          </Button>
        </div>
      )}
      {!rows.length && <p>{picked ? 'Nothing here. Pick another part of the chart or change the filters.' : 'No matching events. Save a conversation or adjust the filters.'}</p>}
      <div className="ys-chronicle">
        {rows.slice(0, limit).map((r, i) => (
          <div key={r.url + r.at}>
            {!oneMonth && (!i || monthYear(rows[i - 1]!.at) !== monthYear(r.at)) && <h2>{monthYear(r.at)}</h2>}
            <a href={r.url}>
              <time>{new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time>
              <div style={{ '--kind': `var(--ys-chart-${KINDS[r.kind].hue})` } as React.CSSProperties}>
                <small>{r.kind}</small>
                <strong>{r.title}</strong>
                <span>{r.body.slice(0, 150)}</span>
              </div>
            </a>
          </div>
        ))}
      </div>
      {rows.length > limit && <Button onClick={() => setLimit(limit + 60)}>Show more</Button>}
    </>
  );
}
