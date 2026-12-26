import { fittingUnit, periodsBetween } from '@yapshelf/core/periods';
import type { Conversation } from '@yapshelf/core/schema';
import { wordsOverTime, type LibraryWord, type Who } from '@yapshelf/core/words';
import { useState } from 'react';
import { plural } from '../../format';
import { href } from '../../router';
import { levelOf } from '../export/charts';
import { periodLabel } from '../graph/timeline';
import { rangeLabel } from '../timeline/range';

export interface WordTimes {
  /** `short` fits above a column, `full` says exactly what it is. */
  columns: { short: string; full: string }[];
  /** The word that peaked first is at the top. */
  rows: { word: string; counts: number[]; most: number }[];
}

/** In how many chats each word was, over the time of these chats. */
export function wordTimes(words: readonly LibraryWord[], chats: readonly Conversation[], span: { from: number; to: number }, columns: number, who?: Who): WordTimes {
  const unit = fittingUnit(span.from, span.to, columns, ['day', 'week', 'month', 'quarter', 'year']);
  const periods = periodsBetween(span.from, span.to, unit).slice(-columns);
  const rows = wordsOverTime(chats, words.map((w) => w.word), periods, { who }).map((counts, i) => {
    const most = Math.max(...counts);
    return { word: words[i]!.word, counts, most, peak: counts.indexOf(most) };
  });
  return {
    columns: periods.map((p, i) => ({ short: periodLabel(p.start, unit, i === 0), full: rangeLabel(p) })),
    // Words that peaked together keep the order of the list, the most common first.
    rows: rows.filter((r) => r.most > 0).sort((a, b) => a.peak - b.peak).map(({ word, counts, most }) => ({ word, counts, most })),
  };
}

/** A row for each word and a column for each part of time. Darker is closer to the peak of that word. */
export function WordTimeline({ times, picked }: { times: WordTimes; picked?: string }) {
  const [pointed, setPointed] = useState<{ row: number; column: number }>();
  const row = pointed && times.rows[pointed.row];
  return (
    <>
      <div className="ys-word-times" onPointerLeave={() => setPointed(undefined)}>
        <table aria-label="Chats with each word over time">
          <thead>
            <tr>
              <th scope="col">
                <span className="ys-visually-hidden">Word</span>
              </th>
              {times.columns.map((c) => (
                <th scope="col" key={c.full}>
                  {c.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {times.rows.map((r, at) => (
              <tr key={r.word} data-picked={r.word === picked}>
                <th scope="row">
                  <a className="ys-word-table__word" href={href({ name: 'insights', tab: 'words', word: r.word })} aria-current={r.word === picked || undefined}>
                    {r.word}
                  </a>
                </th>
                {r.counts.map((n, column) => (
                  <td key={times.columns[column]!.full} data-level={n ? levelOf(n, r.most) : undefined} onPointerEnter={() => setPointed({ row: at, column })}>
                    {n || ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ys-cloud__reading" aria-hidden="true">
        {pointed && row ? (
          <>
            <strong>{row.word}</strong> {plural(row.counts[pointed.column]!, 'chat')}, {times.columns[pointed.column]!.full}
          </>
        ) : (
          'The number of chats with each word. The darkest square of a row is when that word came up the most.'
        )}
      </p>
    </>
  );
}
