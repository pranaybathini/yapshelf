import { useState } from 'react';
import type { Provider } from '@yapshelf/core/schema';
import { PROVIDER_NAMES, SAVED_FROM } from '../../site/apps';
import { HERO_GRAPH } from '../hero/graph-data';

type Source = (typeof SAVED_FROM)[number] | 'file';

const { chats } = HERO_GRAPH;
const SOURCES: readonly Source[] = [...SAVED_FROM, 'file'];
const HAS_EXPORT = new Set<Source>(['chatgpt', 'claude']);
const nameOf = (source: Source) => (source === 'file' ? 'Export files' : PROVIDER_NAMES[source]);

const USES = [
  { name: 'You', text: 'Search it, read it, see how it connects' },
  { name: 'Your AI apps', text: 'Claude, Codex, Cursor and others read and tidy it' },
  { name: 'A folder you choose', text: 'A copy that survives a reinstall' },
  { name: 'Markdown files', text: 'Yours to keep and open anywhere' },
];

/** The books of the sample library on two shelves, in the order in which the chats were had. */
const PER_SHELF = Math.ceil(chats.length / 2);
const BOOK = { width: 17, step: 20, shelf: 82 };
const books = chats.map((c, i) => {
  const height = 46 + ((c.title.length * 7) % 21);
  return { app: c.app, x: (i % PER_SHELF) * BOOK.step + 2, y: 74 + Math.floor(i / PER_SHELF) * BOOK.shelf - height, height };
});

function about(source: Source | undefined): string {
  if (!source) return `${chats.length} sample chats from ${new Set(chats.map((c) => c.app)).size} apps, side by side. Choose an app to see how its chats get here.`;
  if (source === 'file') return 'ChatGPT and Claude send you a file with your whole history. Drop it in and all of it is here at once. Markdown and text files work too.';
  const here = chats.filter((c) => c.app === source).length;
  const ways = HAS_EXPORT.has(source) ? 'Save one with a click, let them save themselves or import all of them from an export file.' : 'Save one with a click or let them save themselves.';
  return `${here === 1 ? 'One of these came' : `${here} of these came`} from ${nameOf(source)}. ${ways}`;
}

/** Lines from every row on one side to the middle of the other. */
function Wires({ rows, out, on }: { rows: number; out?: boolean; /** The row that stands out. */ on?: number }) {
  return (
    <svg className="hub__wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {Array.from({ length: rows }, (_, i) => {
        const y = ((i + 0.5) / rows) * 100;
        const d = out ? `M0 50C55 50 45 ${y} 100 ${y}` : `M0 ${y}C55 ${y} 45 50 100 50`;
        const lit = on === i || (out && on !== undefined);
        return (
          <g key={i} data-on={lit || undefined}>
            <path d={d} />
            {/* A new key starts the movement again. */}
            {(lit || on === undefined) && <path key={String(on)} className="hub__pulse" d={d} pathLength={100} />}
          </g>
        );
      })}
    </svg>
  );
}

/** Where chats come from and what the library is for. Choosing an app shows its way in and its books. */
export function LibraryFlow() {
  const [source, setSource] = useState<Source>();
  const on = source && SOURCES.indexOf(source);
  const ofSource = (app: Provider) => source === 'file' ? app === 'chatgpt' || app === 'claude' : app === source;
  return (
    <div className="hub-frame">
      <div className="hub">
        <ul className="hub__sources" aria-label="Chats come from">
          {SOURCES.map((s) => (
            <li key={s}>
              <button type="button" aria-pressed={source === s} onClick={() => setSource(source === s ? undefined : s)}>
                <i className={`spine app-ink app-ink--${s === 'file' ? 'other' : s}`} aria-hidden="true" />
                {nameOf(s)}
              </button>
            </li>
          ))}
        </ul>
        <Wires rows={SOURCES.length} on={on} />
        <div className="hub__library">
          <strong>Your library</strong>
          <svg className="hub__shelf" viewBox={`0 0 ${PER_SHELF * BOOK.step + 1} 160`} aria-hidden="true" focusable="false" data-chosen={source ? true : undefined}>
            {books.map((b, i) => (
              <g key={i} data-on={ofSource(b.app) || undefined}>
                <rect className={`app-ink app-ink--${b.app}`} x={b.x} y={b.y} width={BOOK.width} height={b.height} rx="2.5" />
                <path d={`M${b.x} ${b.y + 9}h${BOOK.width}`} />
              </g>
            ))}
            <path className="hub__plank" d={`M0 75.5H${PER_SHELF * BOOK.step + 1}M0 ${75.5 + BOOK.shelf}H${PER_SHELF * BOOK.step + 1}`} />
          </svg>
          <p aria-live="polite">{about(source)}</p>
        </div>
        <Wires rows={USES.length} out on={on} />
        <ul className="hub__uses" aria-label="It is there for">
          {USES.map((u) => (
            <li key={u.name}>
              <strong>{u.name}</strong>
              <span>{u.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
