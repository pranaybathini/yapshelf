import { useMemo, useState } from 'react';

/**
 * A small working library for the home page. Sample content only: nothing here is stored or sent
 * anywhere. Search the shelf, open a chat, select a sentence and keep it as a decision; the
 * project memory fills in. It is plain React state, so it also prerenders.
 */

interface Chat {
  id: string;
  title: string;
  source: 'ChatGPT' | 'Claude';
  project: string;
  lines: { role: 'You' | 'AI'; text: string }[];
}

const CHATS: Chat[] = [
  {
    id: 'routes',
    title: 'Offline route storage',
    source: 'Claude',
    project: 'Trail app',
    lines: [
      { role: 'You', text: 'Should routes live as GPX files, or in the database?' },
      { role: 'AI', text: 'Keep routes in SQLite and export GPX on demand. That keeps search fast and sharing simple.' },
      { role: 'AI', text: 'Cache map tiles per region, and let people pick how much to keep offline.' },
    ],
  },
  {
    id: 'budget',
    title: 'Kitchen budget plan',
    source: 'ChatGPT',
    project: 'Kitchen renovation',
    lines: [
      { role: 'You', text: 'Where should the first 5,000 go?' },
      { role: 'AI', text: 'Spend on plumbing and wiring first, because everything else is built on top of them.' },
      { role: 'AI', text: 'Choose cabinets last, when you know the exact measurements.' },
    ],
  },
  {
    id: 'rust',
    title: 'Ownership and borrowing',
    source: 'Claude',
    project: 'Learning Rust',
    lines: [
      { role: 'You', text: 'Why does the compiler reject my second borrow?' },
      { role: 'AI', text: 'A value can have many readers or one writer at a time, never both.' },
      { role: 'AI', text: 'Clone only when you truly need two owners; otherwise pass a reference.' },
    ],
  },
];

export default function HeroDemo() {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(CHATS[0]!.id);
  const [kept, setKept] = useState<{ id: string; text: string; project: string }[]>([
    { id: 'seed', text: 'Use SQLite for routes; MapLibre for tiles.', project: 'Trail app' },
  ]);
  const [picked, setPicked] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CHATS;
    return CHATS.filter((c) => (c.title + c.project + c.lines.map((l) => l.text).join(' ')).toLowerCase().includes(q));
  }, [query]);
  const chat = CHATS.find((c) => c.id === openId) ?? CHATS[0]!;
  const keptHere = kept.filter((k) => k.project === chat.project);

  function keep() {
    if (!picked || kept.some((k) => k.text === picked && k.project === chat.project)) return;
    setKept([{ id: `kept-${kept.length}`, text: picked, project: chat.project }, ...kept]);
    setPicked(null);
  }

  return (
    <div className="demo" role="group" aria-label="Try YapShelf with sample chats">
      <div className="demo__bar">
        <span className="win__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <label className="demo__search">
          <span className="visually-hidden">Search the sample library</span>
          <input type="search" placeholder="Search your shelf…" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        </label>
      </div>
      <div className="demo__body">
        <ul className="demo__list" aria-label="Saved chats">
          {shown.length === 0 && <li className="demo__empty">Nothing matches “{query}”.</li>}
          {shown.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="demo__chat"
                aria-current={c.id === chat.id ? 'true' : undefined}
                onClick={() => {
                  setOpenId(c.id);
                  setPicked(null);
                }}
              >
                <span className="demo__source" data-source={c.source}>
                  {c.source}
                </span>
                <strong>{c.title}</strong>
                <span>{c.project}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="demo__reader">
          <p className="demo__hint">Select a reply to keep it.</p>
          {chat.lines.map((l, i) =>
            l.role === 'You' ? (
              <p key={i} className="demo__you">
                {l.text}
              </p>
            ) : (
              <button
                key={i}
                type="button"
                className="demo__ai"
                aria-pressed={picked === l.text}
                data-kept={kept.some((k) => k.text === l.text) || undefined}
                onClick={() => setPicked(picked === l.text ? null : l.text)}
              >
                {l.text}
              </button>
            ),
          )}
          <button type="button" className="button button--primary button--small" disabled={!picked} onClick={keep}>
            Keep as a decision
          </button>
        </div>
        <aside className="demo__memory" aria-live="polite" aria-label={`${chat.project} memory`}>
          <h3>{chat.project}</h3>
          <p className="demo__memory-title">Decisions</p>
          {keptHere.length === 0 ? (
            <p className="demo__empty">None yet. Keep something from the chat.</p>
          ) : (
            <ul>
              {keptHere.map((k) => (
                <li key={k.id}>{k.text}</li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
