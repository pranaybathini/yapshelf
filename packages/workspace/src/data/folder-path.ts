import { useSyncExternalStore } from 'react';

/**
 * The full path of the backup folder. A browser tells an app only the name of a folder, so this is
 * what the person pasted. It is shown to them and written in the commands for AI apps, nothing else.
 */
const KEY = 'yapshelf.folderPath';

interface Stored {
  /** The folder it was pasted for. Another folder has another path. */
  folder: string;
  text: string;
}

const listeners = new Set<() => void>();
let cache: { raw: string | null; value?: Stored } | undefined;

function read(): Stored | undefined {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Kept nowhere when storage is unavailable.
  }
  if (cache?.raw !== raw) {
    let value: Stored | undefined;
    try {
      const { folder, text } = JSON.parse(raw ?? 'null') as Partial<Stored>;
      if (typeof folder === 'string' && typeof text === 'string') value = { folder, text };
    } catch {
      // Nothing usable was stored.
    }
    cache = { raw, value };
  }
  return cache!.value;
}

export function writeFolderPath(folder: string, text: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ folder, text: text.slice(0, 1_000) }));
  } catch {
    // Not kept when storage is unavailable.
  }
  for (const l of listeners) l();
}

/** What was pasted for this folder. */
export function useFolderPath(folder: string | undefined): string {
  const stored = useSyncExternalStore((changed) => {
    listeners.add(changed);
    return () => listeners.delete(changed);
  }, read);
  return stored && stored.folder === folder ? stored.text : '';
}

/** A path as copied from Finder, a terminal, Windows or a browser, or undefined when it is not a full one. */
export function cleanPath(text: string): string | undefined {
  let path = text.trim().replace(/^(["'])(.*)\1$/, '$2');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(path)) return undefined;
  if (/^file:\/\//i.test(path)) {
    try {
      path = decodeURIComponent(new URL(path).pathname).replace(/^\/(?=[a-z]:)/i, '');
    } catch {
      return undefined;
    }
  }
  if (path.startsWith('/')) path = path.replace(/\\(.)/g, '$1');
  else if (!/^(?:[a-z]:[\\/]|\\\\)/i.test(path)) return undefined;
  return path.replace(/(?<=.)[\\/]+$/, '');
}

export const lastPart = (path: string): string => path.split(/[\\/]/).at(-1)!;

/** A path for a command in a terminal: nothing in it can run. */
export const quoted = (path: string): string => `"${path.startsWith('/') ? path.replace(/["$`\\]/g, '\\$&') : path}"`;
