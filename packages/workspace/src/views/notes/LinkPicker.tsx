import { linkTo, isNote, type LinkKind } from '@yapshelf/core/notes';
import { MessageSquareText, NotebookText, PenTool, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { matchesQuery } from '../../components/CommandPalette';
import { useLibrary } from '../../context';
import { formatDate, providerLabel } from '../../format';

export interface LinkChoice {
  key: string;
  kind: LinkKind;
  title: string;
  detail: string;
  markdown: string;
}

const MOST = 8;
const ICONS: Record<LinkKind, LucideIcon> = { conversations: MessageSquareText, notes: NotebookText, diagrams: PenTool };

/** What a note can point at, by name: notes and diagrams first, because there are fewer of them. */
export function useLinkChoices(query: string | undefined, self: string | undefined): LinkChoice[] {
  const { conversations, items, sketches } = useLibrary();
  return useMemo(() => {
    if (query === undefined) return [];
    const choice = (kind: LinkKind, id: string, title: string, detail: string): LinkChoice => ({ key: `${kind}:${id}`, kind, title, detail, markdown: linkTo(kind, id, title) });
    const named = <T,>(rows: readonly T[], title: (row: T) => string) => rows.filter((row) => matchesQuery(title(row), query)).slice(0, MOST);
    return [
      ...named(items.filter((i) => isNote(i) && i.id !== self), (i) => i.title).slice(0, query ? MOST : 2).map((i) => choice('notes', i.id, i.title, 'Note')),
      ...named(sketches, (s) => s.title).slice(0, query ? MOST : 2).map((s) => choice('diagrams', s.id, s.title, 'Diagram')),
      ...named(conversations, (c) => c.title).map((c) => choice('conversations', c.id, c.title, `${providerLabel(c.provider)}, ${formatDate(c.updatedAt ?? c.savedAt)}`)),
    ].slice(0, MOST);
  }, [query, self, conversations, items, sketches]);
}

/** Where a character of a text box is, measured in a copy of the box. */
function placeOf(box: HTMLTextAreaElement, at: number): { left: number; top: number } {
  const copy = document.createElement('div');
  const style = getComputedStyle(box);
  for (const name of ['font', 'letterSpacing', 'padding', 'border', 'boxSizing', 'lineHeight', 'tabSize'] as const) copy.style[name] = style[name];
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: `${box.offsetWidth}px` });
  copy.textContent = box.value.slice(0, at);
  const mark = copy.appendChild(document.createElement('span'));
  mark.textContent = '\u200b';
  box.parentElement!.append(copy);
  const place = { left: mark.offsetLeft, top: mark.offsetTop + mark.offsetHeight };
  copy.remove();
  return place;
}

export function LinkPicker({
  id,
  box,
  at,
  choices,
  active,
  onChoose,
}: {
  id: string;
  box: HTMLTextAreaElement;
  /** Where the link starts in the text. */
  at: number;
  choices: LinkChoice[];
  active: number;
  onChoose: (choice: LinkChoice) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>();
  useLayoutEffect(() => {
    const { left, top } = placeOf(box, at);
    setPlace({ left: Math.max(0, Math.min(left, box.offsetWidth - (list.current?.offsetWidth ?? 0))), top: top + 4 });
  }, [box, at]);
  return (
    <ul ref={list} id={id} role="listbox" aria-label="Link to" className="ys-note-links" style={place}>
      {choices.map((c, i) => {
        const Icon = ICONS[c.kind];
        return (
          <li
            key={c.key}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            // The caret must stay in the text.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onChoose(c)}
          >
            <Icon aria-hidden="true" />
            <span>{c.title}</span>
            <small>{c.detail}</small>
          </li>
        );
      })}
      {!choices.length && <li role="option" aria-selected="false" aria-disabled="true">Nothing with that name</li>}
    </ul>
  );
}
