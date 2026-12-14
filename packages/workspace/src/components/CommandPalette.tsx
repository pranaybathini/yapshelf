import { Dialog, Kbd } from '@yapshelf/ui';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLibrary } from '../context';
import { conversationTime } from '../data/store';
import { navigate } from '../router';

export interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  run: () => void;
}

/** Case-insensitive match of every word of the query against the label. */
export function matchesQuery(label: string, query: string): boolean {
  const hay = label.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

const MAX_CONVERSATIONS = 8;

/**
 * Cmd/Ctrl+K: jump to any section, run a command, or open a saved conversation by title.
 * Everything it lists is a real action; there are no placeholder entries.
 */
export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: PaletteCommand[] }) {
  // Mounted only while open, so the query and selection start fresh every time.
  return open ? <PaletteDialog onClose={onClose} commands={commands} /> : null;
}

function PaletteDialog({ onClose, commands }: { onClose: () => void; commands: PaletteCommand[] }) {
  const library = useLibrary();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const entries = useMemo<PaletteCommand[]>(() => {
    const own = commands.filter((c) => matchesQuery(`${c.group} ${c.label}`, query));
    const chats = query.trim()
      ? library.conversations
          .filter((c) => matchesQuery(c.title, query))
          .slice(0, MAX_CONVERSATIONS)
          .map<PaletteCommand>((c) => ({
            id: `chat:${c.id}`,
            group: 'Conversations',
            label: c.title,
            hint: new Date(conversationTime(c)).toLocaleDateString(),
            run: () => navigate({ name: 'conversations', id: c.id }),
          }))
      : [];
    return [...own, ...chats];
  }, [commands, library.conversations, query]);

  const index = Math.min(active, Math.max(entries.length - 1, 0));
  const choose = (entry: PaletteCommand | undefined) => {
    if (!entry) return;
    onClose();
    entry.run();
  };

  useEffect(() => {
    document.getElementById(`${listId}-${index}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [index, listId]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(entries.length ? (index + 1) % entries.length : 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(entries.length ? (index - 1 + entries.length) % entries.length : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(entries[index]);
    }
  };

  let lastGroup = '';
  return (
    <Dialog open onClose={onClose} title={<span className="ys-visually-hidden">Command palette</span>} size="md" className="ys-palette" initialFocus={input}>
      <div className="ys-palette__body" onKeyDown={onKeyDown}>
        <input
          ref={input}
          className="ys-palette__input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={entries.length ? `${listId}-${index}` : undefined}
          aria-label="Type a command or search your conversations"
          placeholder="Type a command or search conversations…"
          value={query}
          onChange={(e) => {
            setQuery(e.currentTarget.value);
            setActive(0);
          }}
          autoComplete="off"
          spellCheck={false}
        />
        <ul id={listId} role="listbox" aria-label="Results" className="ys-palette__list">
          {entries.length === 0 ? (
            <li className="ys-palette__empty" role="presentation">
              Nothing matches “{query}”.
            </li>
          ) : null}
          {entries.map((entry, i) => {
            const header = entry.group !== lastGroup ? entry.group : null;
            lastGroup = entry.group;
            return (
              <li key={entry.id} role="presentation">
                {header ? <div className="ys-palette__group" role="presentation">{header}</div> : null}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === index}
                  className={`ys-palette__item${i === index ? ' is-active' : ''}`}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(entry)}
                >
                  {entry.icon ? <span className="ys-palette__icon" aria-hidden="true">{entry.icon}</span> : null}
                  <span className="ys-palette__label">{entry.label}</span>
                  {entry.hint ? <span className="ys-palette__hint">{entry.hint}</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="ys-palette__foot" aria-hidden="true">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> move</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>Esc</Kbd> close</span>
        </div>
      </div>
    </Dialog>
  );
}
