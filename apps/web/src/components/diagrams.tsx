import type { ReactNode } from 'react';

/**
 * The drawings on the site. They are lists in HTML with lines beside them, so the words keep their size on
 * a phone, can be selected and are read in the right order by a screen reader.
 */

export interface Stop {
  name: ReactNode;
  text: string;
  /** What happens on the way to the next one. */
  then?: string;
  /** The way does not get this far. */
  off?: boolean;
}

/** Steps in a row, or in a column where there is little room. Every box is as large as the others. */
export function Route({ label, stops, inside }: { label: string; stops: Stop[]; /** A frame around the steps, with its name. */ inside?: string }) {
  const row = (
    <div className="route-frame">
      <ol className="route" aria-label={label} data-stops={stops.length}>
        {stops.map((s, i) => (
          <li key={i} className="route__stop" data-off={s.off || undefined}>
            <strong>{s.name}</strong>
            <span>{s.text}</span>
            {s.then && <em className="route__then">{s.then}</em>}
          </li>
        ))}
      </ol>
    </div>
  );
  if (!inside) return row;
  return (
    <div className="boundary">
      <p className="boundary__name">{inside}</p>
      {row}
    </div>
  );
}

/** A decision that was replaced, with both versions kept. Sample content. */
export function DecisionHistory() {
  return (
    <ol className="decisions" aria-label="A decision and the one it replaced">
      <li data-current>
        <span className="decisions__state">Stands</span>
        <strong>Store routes in SQLite, export GPX on demand</strong>
        <span>From Offline route storage, a Claude chat</span>
      </li>
      <li>
        <span className="decisions__state">Replaced</span>
        <strong>Store routes as GPX files on disk</strong>
        <span>From Trail app data model, a ChatGPT chat</span>
      </li>
    </ol>
  );
}
