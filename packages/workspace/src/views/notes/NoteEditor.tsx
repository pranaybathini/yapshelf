import { LIMITS_V2, type KnowledgeItem } from '@yapshelf/core/model';
import { isNote, linksIn, titleOfNote, type LibraryLink } from '@yapshelf/core/notes';
import { textStats } from '@yapshelf/core/stats';
import { ConfirmDialog, IconButton, Markdown, Select } from '@yapshelf/ui';
import { ArrowLeft, Bold, Code, Copy, Heading, Italic, Link, List, ListChecks, Quote, Trash2 } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useActions, useLibrary } from '../../context';
import type { LibraryState } from '../../data/store';
import { formatDateTime, plural } from '../../format';
import { href, libraryHref, navigate } from '../../router';
import { apply, lineMarked, linkBeingTyped, nextLine, taskTicked, wrapped, type Edit } from './edit';
import { LinkPicker, useLinkChoices, type LinkChoice } from './LinkPicker';
import { useNote } from './useNote';

type Change = (value: string, start: number, end: number) => Edit;
const TOOLS: { label: string; icon: typeof Bold; keys?: string; change: Change }[] = [
  { label: 'Bold', icon: Bold, keys: 'b', change: (v, a, b) => wrapped(v, a, b, '**') },
  { label: 'Italic', icon: Italic, keys: 'i', change: (v, a, b) => wrapped(v, a, b, '_') },
  { label: 'Heading', icon: Heading, change: (v, a, b) => lineMarked(v, a, b, '## ') },
  { label: 'List', icon: List, change: (v, a, b) => lineMarked(v, a, b, '- ') },
  { label: 'To-do', icon: ListChecks, change: (v, a, b) => lineMarked(v, a, b, '- [ ] ') },
  { label: 'Quote', icon: Quote, change: (v, a, b) => lineMarked(v, a, b, '> ') },
  { label: 'Code', icon: Code, change: (v, a, b) => wrapped(v, a, b, '`') },
  { label: 'Link to a chat, note or diagram', icon: Link, change: (_, a, b) => ({ from: a, to: b, text: '[[', select: [a + 2, a + 2] }) },
];

export function NoteEditor({ item, start, onCreated, onDeleted }: { item?: KnowledgeItem; start: string; onCreated: (id: string) => void; onDeleted: () => void }) {
  const library = useLibrary();
  const actions = useActions();
  const { text, state, change, save, stop } = useNote(item, start, onCreated);
  // A note you already have opens as a page to read. Click in it to write.
  const [reading, setReading] = useState(() => !!item?.content.trim());
  const [deleting, setDeleting] = useState(false);
  const [caret, setCaret] = useState<number>();
  const [active, setActive] = useState(0);
  const [box, setBox] = useState<HTMLTextAreaElement | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const picker = useId();

  const typed = caret === undefined ? undefined : linkBeingTyped(text.content, caret);
  const choices = useLinkChoices(typed?.query, item?.id);
  const words = useMemo(() => textStats(text.content).words, [text.content]);

  // A new note is for writing in at once. One that exists is for reading first on a phone, so its keyboard stays away.
  useEffect(() => {
    if (!item) title.current?.focus();
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    if (box) fitHeight(box);
  }, [box, text.content]);

  const write = () => {
    // Before the click ends, so that a phone shows its keyboard.
    flushSync(() => setReading(false));
    textBox.current?.focus();
  };
  const onPageClick = (e: MouseEvent<HTMLElement>) => {
    const busy = (e.target as Element).closest('a, button, input, summary') || !getSelection()?.isCollapsed;
    if (!busy) write();
  };
  const put = (next: Edit) => {
    if (!box) return;
    apply(box, next);
    change({ content: box.value });
    setCaret(box.selectionStart);
    setActive(0);
  };
  const edit = (make: Change) => box && put(make(box.value, box.selectionStart, box.selectionEnd));
  const choose = (choice: LinkChoice | undefined) => {
    if (!choice || !typed) return;
    const end = typed.from + choice.markdown.length;
    put({ from: typed.from, to: caret!, text: choice.markdown, select: [end, end] });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (typed) {
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (step && choices.length) {
        e.preventDefault();
        return setActive((active + step + choices.length) % choices.length);
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && choices.length) {
        e.preventDefault();
        return choose(choices[active] ?? choices[0]);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        return setCaret(undefined);
      }
    }
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
    const tool = mod && TOOLS.find((t) => t.keys === e.key.toLowerCase());
    if (tool) {
      e.preventDefault();
      // Ctrl/⌘ B is also the sidebar, outside of the text.
      e.stopPropagation();
      edit(tool.change);
    } else if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Enter' && !e.shiftKey && !mod && box && box.selectionStart === box.selectionEnd) {
      const next = nextLine(box.value, box.selectionStart);
      if (!next) return;
      e.preventDefault();
      put(next);
    }
  };

  return (
    <article className="ys-note">
      <div className="ys-note__bar">
        <a className="ys-button ys-button--ghost ys-button--sm ys-note__back" href={href({ name: 'notes' })}>
          <ArrowLeft aria-hidden="true" /> All notes
        </a>
        <div className="ys-segmented" role="group" aria-label="Write or read">
          <button type="button" aria-pressed={!reading} onClick={write}>
            Write
          </button>
          <button type="button" aria-pressed={reading} onClick={() => setReading(true)}>
            Read
          </button>
        </div>
        <span className="ys-note__state ys-muted ys-small" role="status">
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Not saved' : ''}
        </span>
        <IconButton size="sm" variant="ghost" label="Copy as Markdown" icon={<Copy />} disabled={!text.content} onClick={() => void actions.copyText(text.content, 'Note copied').catch(() => undefined)} />
        <IconButton size="sm" variant="ghost" label="Delete note" icon={<Trash2 />} disabled={!item} onClick={() => setDeleting(true)} />
      </div>

      <input
        ref={title}
        className="ys-note__title"
        aria-label="Note title"
        placeholder={text.content.trim() ? titleOfNote(text.content) : 'Untitled'}
        maxLength={LIMITS_V2.itemTitleLength}
        value={text.title}
        onChange={(e) => change({ title: e.target.value })}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          box?.focus();
        }}
      />

      {reading ? (
        // The Write button does the same for the keyboard.
        <div className="ys-note__read" onClick={onPageClick}>{text.content.trim() ? <Markdown source={text.content} resolveLink={libraryHref} onTask={(index, done) => change({ content: taskTicked(text.content, index, done) })} /> : <p className="ys-muted">Nothing written yet.</p>}</div>
      ) : (
        <>
          <div className="ys-note__tools" role="group" aria-label="Format">
            {TOOLS.map(({ label, icon: Icon, change: make }) => (
              <button key={label} type="button" aria-label={label} title={label} onPointerDown={(e) => e.preventDefault()} onClick={() => edit(make)}>
                <Icon aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="ys-note__write">
            <textarea
              ref={(el) => {
                textBox.current = el;
                setBox(el);
              }}
              className="ys-note__text"
              aria-label="Note text"
              aria-autocomplete="list"
              aria-controls={typed ? picker : undefined}
              aria-activedescendant={typed && choices.length ? `${picker}-${active}` : undefined}
              placeholder="Write in Markdown. Type [[ to link to a chat, a note or a diagram."
              maxLength={LIMITS_V2.noteContentLength}
              value={text.content}
              onChange={(e) => {
                change({ content: e.target.value });
                setCaret(e.target.selectionStart);
                setActive(0);
              }}
              onBlur={() => setCaret(undefined)}
              onKeyDown={onKeyDown}
            />
            {typed && box && <LinkPicker id={picker} box={box} at={typed.from} choices={choices} active={active} onChoose={choose} />}
          </div>
        </>
      )}

      <footer className="ys-note__foot">
        <Select
          label="Project"
          value={text.projectId ?? ''}
          onChange={(e) => change({ projectId: e.target.value || undefined })}
          options={[{ value: '', label: 'No project' }, ...library.projects.filter((p) => !p.archivedAt || p.id === text.projectId).map((p) => ({ value: p.id, label: p.name }))]}
        />
        <p className="ys-muted ys-small">
          {plural(words, 'word')}
          {item && `. Changed ${formatDateTime(item.updatedAt)}`}
        </p>
      </footer>
      <Linked library={library} content={text.content} self={item} />

      {item && (
        <ConfirmDialog
          open={deleting}
          title={`Delete “${item.title}”?`}
          message="The note is removed from your library. It is still in any backup you made earlier."
          confirmLabel="Delete"
          onCancel={() => setDeleting(false)}
          onConfirm={async () => {
            await stop();
            try {
              await actions.deleteItem(item.id);
              onDeleted();
              navigate({ name: 'notes' });
            } catch {
              // Reported in the notice region.
            }
          }}
        />
      )}
    </article>
  );
}

/** The box grows with the text; the page scrolls, not the box. */
function fitHeight(box: HTMLTextAreaElement) {
  box.style.height = 'auto';
  box.style.height = `${box.scrollHeight}px`;
}

function titleOf(library: LibraryState, { kind, id }: LibraryLink): string | undefined {
  if (kind === 'conversations') return library.conversationsById.get(id)?.title;
  return kind === 'notes' ? library.items.find((i) => i.id === id)?.title : library.sketches.find((s) => s.id === id)?.title;
}

/** What this note points at, and the notes that point at it. */
function Linked({ library, content, self }: { library: LibraryState; content: string; self?: KnowledgeItem }) {
  const about = self?.conversationId;
  const out = useMemo(() => {
    const seen = new Map<string, LibraryLink>();
    for (const link of linksIn(content)) seen.set(`${link.kind}/${link.id}`, link);
    if (about) seen.set(`conversations/${about}`, { kind: 'conversations', id: about });
    return [...seen.values()];
  }, [content, about]);
  const back = useMemo(
    () => (self ? library.items.filter((i) => isNote(i) && i.id !== self.id && linksIn(i.content).some((l) => l.kind === 'notes' && l.id === self.id)) : []),
    [library.items, self],
  );
  if (!out.length && !back.length) return null;
  return (
    <section className="ys-note__links" aria-label="Linked here">
      {out.length > 0 && (
        <div>
          <h2 className="ys-section__title">Links to</h2>
          <ul>
            {out.map((link) => {
              const name = titleOf(library, link);
              return <li key={`${link.kind}/${link.id}`}>{name === undefined ? <span className="ys-muted">No longer in your library</span> : <a href={href({ name: link.kind, id: link.id })}>{name}</a>}</li>;
            })}
          </ul>
        </div>
      )}
      {back.length > 0 && (
        <div>
          <h2 className="ys-section__title">Linked from</h2>
          <ul>
            {back.map((n) => (
              <li key={n.id}>
                <a href={href({ name: 'notes', id: n.id })}>{n.title}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
