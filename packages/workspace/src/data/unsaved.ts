import type { Repository } from '@yapshelf/core/db';
import type { Sketch } from '@yapshelf/core/sketches';

/**
 * What was written in the last moment before a tab closed. A closing tab does not wait for the database,
 * so a copy is put here first, which takes no waiting, and is taken over when the library is opened again.
 */
const PREFIX = 'yapshelf.unsaved.';

type Unsaved =
  /** `null` is a note that is not in the library yet. */
  | { note: string | null; patch: { title: string; content: string; projectId?: string } }
  | { diagram: string; patch: Partial<Pick<Sketch, 'title' | 'scene'>> };

/** Keeps a copy until the returned function is called. */
export function holdUnsaved(what: Unsaved): () => void {
  const key = PREFIX + crypto.randomUUID();
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), ...what }));
  } catch {
    // Too large, or storage is unavailable. The database may still be in time.
  }
  return () => localStorage.removeItem(key);
}

const heldKeys = (): string[] => {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
  } catch {
    return [];
  }
};

/** Undefined when there is nothing to do, which is nearly always. */
export function recoverUnsaved(repo: Repository): Promise<void> | undefined {
  const keys = heldKeys();
  return keys.length ? takeOver(repo, keys) : undefined;
}

async function takeOver(repo: Repository, keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    try {
      const text = localStorage.getItem(key);
      // Taken before it is used, so that two tabs that open together do not both bring it back.
      localStorage.removeItem(key);
      const held = JSON.parse(text ?? 'null') as (Unsaved & { at: number }) | null;
      if (held && 'note' in held) await takeOverNote(repo, held);
      else if (held && 'diagram' in held) {
        const now = (await repo.listSketches()).find((s) => s.id === held.diagram);
        if (now && now.updatedAt < held.at) await repo.updateSketch(held.diagram, held.patch);
      }
    } catch {
      // It cannot be read, or the library does not take it. Trying again would not change that.
    }
  }
}

/** Anything saved after the copy was made is newer, or is this same text: then the database was in time after all. */
async function takeOverNote(repo: Repository, { note, patch, at }: Extract<Unsaved, { note: unknown }> & { at: number }): Promise<void> {
  if (note !== null) {
    const now = await repo.getItem(note);
    if (now && now.updatedAt < at) await repo.updateItem(note, patch);
    return;
  }
  const arrived = (await repo.listItems({ type: 'note' })).some((i) => i.createdAt >= at && i.title === patch.title && i.content === patch.content);
  if (!arrived) await repo.createItem({ type: 'note', ...patch, separate: true });
}
