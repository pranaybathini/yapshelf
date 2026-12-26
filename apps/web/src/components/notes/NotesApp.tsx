import { Markdown } from '@yapshelf/ui/Markdown';
import { useState } from 'react';
import { PROVIDER_NAMES } from '../../site/apps';
import { beginning, FIRST_NOTE, linkedTo, NOTES, ticked } from './sample';

/** Three notes to read, write in and tick off. Nothing is kept: a new visit starts with the samples again. */
export default function NotesApp() {
  const [notes, setNotes] = useState(NOTES);
  const [open, setOpen] = useState(FIRST_NOTE);
  const [writing, setWriting] = useState(false);
  const [link, setLink] = useState<string>();
  const note = notes[open]!;
  const change = (text: string) => setNotes(notes.map((n, i) => (i === open ? { ...n, text } : n)));
  const linked = link ? linkedTo(link, notes) : undefined;
  const go = (index: number) => {
    setOpen(index);
    setLink(undefined);
  };
  const add = () => {
    setNotes([...notes, { title: 'New note', text: '', when: 'just now' }]);
    go(notes.length);
    setWriting(true);
  };

  return (
    <div className="note-app">
      <div className="note-app__list">
        <div className="note-app__head">
          <strong>Notes</strong>
          <button type="button" className="note-app__new" onClick={add} disabled={notes.length > 6}>
            New note
          </button>
        </div>
        <ul aria-label="Sample notes">
          {notes.map((n, i) => (
            <li key={i}>
              <button type="button" aria-current={i === open || undefined} onClick={() => go(i)}>
                <strong>{n.title}</strong>
                <span>{beginning(n.text) || 'Nothing written yet'}</span>
                <small>{n.when}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="note-app__page">
        {linked ? (
          <div className="note-app__linked">
            <button type="button" className="note-app__back" onClick={() => setLink(undefined)}>
              Back to the note
            </button>
            <p className="note-app__title" aria-live="polite">
              {linked.title}
            </p>
            <p className="note-app__from">{linked.app ? `A chat from ${PROVIDER_NAMES[linked.app]}` : 'A diagram'}</p>
            {linked.words.map((words) => (
              <p key={words}>{words}</p>
            ))}
            <p className="note-app__points">Linked from {linked.from.join(' and ')}</p>
          </div>
        ) : (
          <>
            <div className="segmented" role="group" aria-label="Write or read the note">
              <button type="button" aria-pressed={writing} onClick={() => setWriting(true)}>
                Write
              </button>
              <button type="button" aria-pressed={!writing} onClick={() => setWriting(false)}>
                Read
              </button>
            </div>
            <p className="note-app__title">{note.title}</p>
            {writing ? (
              <textarea aria-label={`${note.title}, in Markdown`} value={note.text} placeholder="Write in Markdown. Try - [ ] for a to-do." spellCheck={false} onChange={(e) => change(e.target.value)} />
            ) : (
              // A link of the note opens here. Every other one is left alone.
              <div
                onClick={(event) => {
                  const address = (event.target as Element).closest('a')?.getAttribute('href');
                  if (!address?.startsWith('#/')) return;
                  event.preventDefault();
                  setLink(address.slice(2));
                }}
              >
                <Markdown source={note.text} resolveLink={(address) => (linkedTo(address, notes) ? `#/${address}` : undefined)} onTask={(index, done) => change(ticked(note.text, index, done))} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
