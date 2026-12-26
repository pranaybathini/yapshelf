import { titleOfNote } from '@yapshelf/core/notes';
import type { KnowledgeItem } from '@yapshelf/core/model';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useActions } from '../../context';
import { holdUnsaved } from '../../data/unsaved';

/** How long to wait after the last key before saving. */
export const SAVE_AFTER_MS = 500;

export interface NoteText {
  /** Empty while the note is named after its first line. */
  title: string;
  content: string;
  projectId?: string;
}

const textOf = (item: KnowledgeItem): NoteText => ({
  title: item.title === titleOfNote(item.content) ? '' : item.title,
  content: item.content,
  projectId: item.projectId,
});
/** With the name it gets in the library. */
const named = (note: NoteText): NoteText => ({ ...note, title: note.title.trim() || titleOfNote(note.content) });
const same = (a: NoteText, b: NoteText) => a.title === b.title && a.content === b.content && a.projectId === b.projectId;

/**
 * A note that saves itself: shortly after you stop typing, and at once when you leave. A new note is
 * only made when there is something in it, so looking at an empty page leaves nothing behind.
 */
export function useNote(item: KnowledgeItem | undefined, start: string, onCreated: (id: string) => void) {
  const actions = useActions();
  const [text, setText] = useState<NoteText>(() => (item ? textOf(item) : { title: '', content: start }));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const latest = useRef(text);
  const kept = useRef(text);
  const id = useRef(item?.id);
  const work = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onPage = useRef(false);
  const created = useRef(onCreated);
  useEffect(() => {
    created.current = onCreated;
  });

  const worthSaving = useCallback((now: NoteText) => !same(now, kept.current) && Boolean(id.current || now.content.trim() || now.title.trim()), []);

  /** One save at a time, so that a new note is never made twice. */
  const save = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    work.current = work.current.then(async () => {
      const now = latest.current;
      if (!worthSaving(now)) return;
      if (onPage.current) setState('saving');
      try {
        const saved = await actions.writeNote(id.current, named(now));
        kept.current = now;
        const isNew = !id.current;
        id.current = saved.id;
        if (!onPage.current) return;
        setState('saved');
        if (isNew) created.current(saved.id);
      } catch {
        // The reason is in the notice. What you wrote stays on the page and is tried again with the next key.
        if (onPage.current) setState('failed');
      }
    });
    return work.current;
  }, [actions, worthSaving]);

  const change = useCallback(
    (patch: Partial<NoteText>) => {
      latest.current = { ...latest.current, ...patch };
      setText(latest.current);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), SAVE_AFTER_MS);
    },
    [save],
  );

  useEffect(() => {
    onPage.current = true;
    const close = () => {
      const now = latest.current;
      if (!worthSaving(now)) return;
      const release = holdUnsaved({ note: id.current ?? null, patch: named(now) });
      void save().then(() => same(kept.current, now) && release());
    };
    const hide = () => document.visibilityState === 'hidden' && close();
    window.addEventListener('pagehide', close);
    document.addEventListener('visibilitychange', hide);
    return () => {
      onPage.current = false;
      window.removeEventListener('pagehide', close);
      document.removeEventListener('visibilitychange', hide);
      void save();
    };
  }, [save, worthSaving]);

  // The note was changed somewhere else, such as in another tab. Take that over, unless you are writing.
  useEffect(() => {
    if (!item || !same(latest.current, kept.current)) return;
    const next = textOf(item);
    if (same(next, kept.current) || item.content === kept.current.content) return;
    latest.current = kept.current = next;
    setText(next);
  }, [item]);

  /** After this nothing is written any more: the note was deleted. */
  const stop = useCallback(async () => {
    clearTimeout(timer.current);
    latest.current = kept.current;
    await work.current;
  }, []);

  return { text, state, change, save, stop };
}
