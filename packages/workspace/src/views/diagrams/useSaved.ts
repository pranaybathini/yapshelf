import type { Sketch } from '@yapshelf/core/sketches';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useActions } from '../../context';
import { holdUnsaved } from '../../data/unsaved';

const SAVE_AFTER_MS = 800;

/** What is on the board at one moment. Both can be asked after the board itself is gone. */
export interface Drawing {
  scene: () => string;
  /** A small picture for lists, or none when nothing is drawn. */
  picture: () => Promise<string | undefined>;
}

/** Saves a diagram shortly after you stop, and at once when you leave. A drawing is only read when it is time to save. */
export function useSaved(id: string) {
  const actions = useActions();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const waiting = useRef<{ title?: string; drawing?: Drawing }>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const work = useRef<Promise<void>>(Promise.resolve());
  const onPage = useRef(false);

  const save = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    const { title, drawing } = waiting.current;
    if (title === undefined && !drawing) return work.current;
    waiting.current = {};
    // The drawing itself is read here and written first: a tab that closes does not wait for a picture of it.
    const patch: Partial<Pick<Sketch, 'title' | 'scene'>> = { ...(title !== undefined && { title }), ...(drawing && { scene: drawing.scene() }) };
    work.current = work.current.then(async () => {
      if (onPage.current) setState('saving');
      try {
        await actions.updateSketch(id, patch);
      } catch {
        // The reason is in the notice. The next change tries again, with this one.
        waiting.current = { title, drawing, ...waiting.current };
        if (onPage.current) setState('failed');
        return;
      }
      if (onPage.current) setState('saved');
      if (!drawing) return;
      try {
        await actions.updateSketch(id, { thumb: await drawing.picture() });
      } catch {
        // The list shows the picture it had.
      }
    });
    return work.current;
  }, [actions, id]);

  /** Several changes before a save become one. */
  const change = useCallback(
    (what: { title: string } | { drawing: Drawing }) => {
      waiting.current = { ...waiting.current, ...what };
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), SAVE_AFTER_MS);
    },
    [save],
  );

  useEffect(() => {
    onPage.current = true;
    const close = () => {
      const { title, drawing } = waiting.current;
      if (title === undefined && !drawing) return;
      const release = holdUnsaved({ diagram: id, patch: { ...(title !== undefined && { title }), ...(drawing && { scene: drawing.scene() }) } });
      void save().then(() => {
        const left = waiting.current;
        const failed = (title !== undefined && left.title === title) || (drawing && left.drawing === drawing);
        if (!failed) release();
      });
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
  }, [id, save]);

  const stop = useCallback(async () => {
    clearTimeout(timer.current);
    waiting.current = {};
    await work.current;
  }, []);

  return { state, change, save, stop };
}
