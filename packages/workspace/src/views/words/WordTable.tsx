import type { LibraryWord } from '@yapshelf/core/words';
import { useMemo, useState } from 'react';
import { formatDate, formatNumber } from '../../format';
import { href } from '../../router';

const COLUMNS = {
  word: { label: 'Word', value: (w: LibraryWord) => w.word },
  chats: { label: 'Chats', value: (w: LibraryWord) => w.chats },
  times: { label: 'Times said', value: (w: LibraryWord) => w.times },
  yours: { label: 'By you', value: (w: LibraryWord) => w.yours },
  theirs: { label: 'By the AI', value: (w: LibraryWord) => w.times - w.yours },
  first: { label: 'First', value: (w: LibraryWord) => w.first },
  last: { label: 'Last', value: (w: LibraryWord) => w.last },
} as const;
type Column = keyof typeof COLUMNS;
const NAMES = Object.keys(COLUMNS) as Column[];

/** The words as rows, sorted by any column. `sides` is off when only one side is counted. */
export function WordTable({ words, most, picked, sides }: { words: readonly LibraryWord[]; most: number; picked?: string; sides: boolean }) {
  const [sort, setSort] = useState<{ by: Column; up: boolean }>({ by: 'chats', up: false });
  const names = sides ? NAMES : NAMES.filter((n) => n !== 'yours' && n !== 'theirs');
  const rows = useMemo(() => {
    const { value } = COLUMNS[sort.by];
    const sign = sort.up ? 1 : -1;
    // Words that are equal keep their order, the most common first.
    return [...words]
      .sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        return sign * (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number));
      })
      .slice(0, most);
  }, [words, sort, most]);
  return (
    <div className="ys-word-table">
      <table aria-label="Words">
        <thead>
          <tr>
            {names.map((name) => (
              <th key={name} scope="col" aria-sort={sort.by === name ? (sort.up ? 'ascending' : 'descending') : undefined}>
                <button type="button" onClick={() => setSort({ by: name, up: sort.by === name ? !sort.up : name === 'word' })}>
                  {COLUMNS[name].label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.word} data-picked={w.word === picked}>
              {names.map((name) => (
                <td key={name}>
                  {name === 'word' ? (
                    <a className="ys-word-table__word" href={href({ name: 'insights', tab: 'words', word: w.word })} aria-current={w.word === picked || undefined}>
                      {w.word}
                    </a>
                  ) : name === 'first' || name === 'last' ? (
                    formatDate(w[name])
                  ) : (
                    formatNumber(COLUMNS[name].value(w) as number)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
