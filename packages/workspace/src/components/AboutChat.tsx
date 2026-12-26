import { Button, Textarea } from '@yapshelf/ui';
import { LIMITS_V2 } from '@yapshelf/core/model';
import { notesAbout } from '@yapshelf/core/notes';
import type { Conversation } from '@yapshelf/core/schema';
import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useActions, useLibrary } from '../context';
import { useKept } from '../data/kept';
import { href } from '../router';
import { TagDialog } from './TagDialog';

/** Tags and a private note for one conversation. Both are saved in the library and its backups. */
export function AboutChat({ conversation: c }: { conversation: Conversation }) {
  const actions = useActions();
  const kept = useKept();
  const saved = kept.meta.get(c.id)?.note ?? '';
  // What you typed, and the saved text it was typed over. When the saved text changes (another tab,
  // a restore, another conversation) the draft starts again from it.
  const [draft, setDraft] = useState({ over: saved, text: saved, id: c.id });
  const [adding, setAdding] = useState(false);
  const note = draft.over === saved && draft.id === c.id ? draft.text : saved;
  const setNote = (text: string) => setDraft({ over: saved, text, id: c.id });

  const { items } = useLibrary();
  const notes = useMemo(() => notesAbout(items, c.id), [items, c.id]);
  const tags = kept.tagsOf(c.id);
  const dirty = note !== saved;
  return (
    <section className="ys-about" aria-label="Tags and private note">
      <h3 className="ys-section__title">Tags</h3>
      <ul className="ys-tagline">
        {tags.map((t) => (
          <li key={t}>
            <a href={href({ name: 'conversations', tag: t })} title={`All conversations tagged ${t}`}>
              #{t}
            </a>
            <button type="button" aria-label={`Remove tag ${t}`} onClick={() => void actions.removeTag([c.id], t).catch(() => undefined)}>
              <X />
            </button>
          </li>
        ))}
        <li>
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            Add tag
          </Button>
        </li>
      </ul>
      <h3 className="ys-section__title">Private note</h3>
      <Textarea
        label="Private note"
        hideLabel
        rows={4}
        maxLength={LIMITS_V2.noteLength}
        placeholder="Why you kept this, what to do next. Only you see it."
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="ys-button-row">
        <Button size="sm" variant="primary" disabled={!dirty} onClick={() => void actions.setNote(c.id, note).catch(() => undefined)}>
          Save note
        </Button>
        {dirty ? (
          <Button size="sm" variant="ghost" onClick={() => setNote(saved)}>
            Discard
          </Button>
        ) : null}
      </div>
      <h3 className="ys-section__title">Notes</h3>
      {notes.length > 0 && (
        <ul className="ys-about__notes">
          {notes.map((n) => (
            <li key={n.id}>
              <a href={href({ name: 'notes', id: n.id })}>{n.title}</a>
            </li>
          ))}
        </ul>
      )}
      <a className="ys-button ys-button--secondary ys-button--sm" href={href({ name: 'notes', id: 'new', chat: c.id })}>
        Write a note about this chat
      </a>
      <TagDialog ids={adding ? [c.id] : undefined} onClose={() => setAdding(false)} />
    </section>
  );
}
