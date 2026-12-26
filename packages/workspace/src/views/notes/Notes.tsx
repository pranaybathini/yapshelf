import { isNote, linkTo } from '@yapshelf/core/notes';
import { Button, EmptyState, Input } from '@yapshelf/ui';
import { NotebookText, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { matchesQuery } from '../../components/CommandPalette';
import { useLibrary } from '../../context';
import { inShort, relativeTime } from '../../format';
import { href, navigate } from '../../router';
import { NoteEditor } from './NoteEditor';
import './notes.css';

/** Your own notes, beside the chats they are about. */
export function NotesView({ selectedId, chat }: { selectedId?: string; chat?: string }) {
  const library = useLibrary();
  const [find, setFind] = useState('');
  const [round, setRound] = useState(0);
  /** A note that was made on this page keeps its editor, so the caret stays where it is. */
  const [made, setMade] = useState<{ id: string; key: string }>();
  const notes = useMemo(() => library.items.filter(isNote), [library.items]);
  const shown = useMemo(() => notes.filter((n) => matchesQuery(`${n.title} ${n.content}`, find)), [notes, find]);

  const creating = selectedId === 'new';
  const selected = notes.find((n) => n.id === selectedId);
  const about = chat ? library.conversationsById.get(chat) : undefined;
  const editorKey = creating ? `new ${round} ${chat ?? ''}` : made && made.id === selectedId ? made.key : selectedId;
  const write = () => {
    setRound(round + 1);
    navigate({ name: 'notes', id: 'new' });
  };

  return (
    <div className="ys-notes" data-detail={creating || !!selectedId}>
      <h1 className="ys-visually-hidden">Notes</h1>
      <section className="ys-notes__list" aria-label="Your notes">
        <header>
          <span className="ys-library__title" aria-hidden="true">
            Notes
          </span>
          <Button variant="primary" size="sm" icon={<Plus />} onClick={write}>
            New note
          </Button>
        </header>
        {notes.length > 0 && <Input label="Search notes" hideLabel type="search" placeholder="Search notes" value={find} onChange={(e) => setFind(e.target.value)} />}
        {shown.length > 0 && (
          <ul>
            {shown.map((n) => (
              <li key={n.id}>
                <a href={href({ name: 'notes', id: n.id })} aria-current={n.id === selectedId ? 'page' : undefined}>
                  <strong>{n.title}</strong>
                  <span>{inShort(n.content, 120)}</span>
                  <small>{relativeTime(n.updatedAt)}</small>
                </a>
              </li>
            ))}
          </ul>
        )}
        {notes.length > 0 && !shown.length && <p className="ys-muted ys-small">No note has those words.</p>}
      </section>

      <section className="ys-notes__page" aria-label="Note">
        {creating || selected || (made && made.id === selectedId) ? (
          <NoteEditor
            key={editorKey}
            item={selected}
            start={about ? `${linkTo('conversations', about.id, about.title)}\n\n` : ''}
            onCreated={(id) => {
              setMade({ id, key: editorKey! });
              // The next new note starts empty.
              setRound((n) => n + 1);
              navigate({ name: 'notes', id }, { replace: true });
            }}
            onDeleted={() => setMade(undefined)}
          />
        ) : selectedId ? (
          <EmptyState title="This note is not here" description="It may have been deleted." action={<a href={href({ name: 'notes' })}>All notes</a>} />
        ) : (
          <EmptyState
            icon={<NotebookText />}
            title={notes.length ? 'Choose a note or write a new one' : 'Write anything down'}
            description="A note stands on its own and needs no chat. It is saved as you type, on this device and goes into your backups. When a link helps, type [[ and pick a chat, another note or a diagram."
            action={
              <Button variant="primary" icon={<Plus />} onClick={write}>
                New note
              </Button>
            }
          />
        )}
      </section>
    </div>
  );
}
