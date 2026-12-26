import { plural } from '../../format';
import { levelOf } from '../export/charts';
import type { HeatColumns, HeatTable } from './heat-table';
import type { Lane, Listing } from './lanes';

/** How many chats each topic has per month or per app. Darker is more. Every number is there to read as well. */
export function Heatmap({ lanes, table, by, onBy, rows, picked, onPick }: { lanes: Lane[]; table: HeatTable; by: HeatColumns; onBy: (by: HeatColumns) => void; rows: 'Topics' | 'Providers'; picked: Listing | undefined; onPick: (cell: Listing) => void }) {
  const most = Math.max(1, ...table.cells.flat().map((c) => c.length));

  return (
    <div className="ys-heat">
      {rows === 'Topics' && (
        <div className="ys-segmented" role="group" aria-label="Columns">
          <button type="button" aria-pressed={by === 'time'} onClick={() => onBy('time')}>
            Over time
          </button>
          <button type="button" aria-pressed={by === 'app'} onClick={() => onBy('app')}>
            By app
          </button>
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="ys-visually-hidden">{rows}</span>
            </th>
            {table.columns.map((c) => (
              <th scope="col" key={c.full}>
                {c.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lanes.map((lane, l) => (
            <tr key={lane.cluster}>
              <th scope="row" title={lane.label}>
                {lane.label}
              </th>
              {table.cells[l]!.map((ids, c) => {
                const title = `${lane.label} · ${table.columns[c]!.full}`;
                return (
                  <td key={table.columns[c]!.full}>
                    {ids.length > 0 && (
                      <button
                        type="button"
                        data-level={levelOf(ids.length, most)}
                        aria-pressed={picked?.title === title}
                        aria-label={`${title}: ${plural(ids.length, 'chat')}`}
                        onClick={() => onPick({ title, ids })}
                      >
                        {ids.length}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
