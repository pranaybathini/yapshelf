import type { ConversationMeta } from '@yapshelf/core/model';
import { useEffect, useMemo } from 'react';
import { useActions, useLibrary } from '../context';

/** Old versions kept stars in this browser only; they move into the library once. */
const LEGACY_FAVORITES_KEY = 'yapshelf.favorites';

export interface Kept {
  meta: ReadonlyMap<string, ConversationMeta>;
  isFavorite: (id: string) => boolean;
  isArchived: (id: string) => boolean;
  tagsOf: (id: string) => readonly string[];
  /** Favourite conversation ids, most recently starred first. */
  favorites: readonly string[];
  /** Every tag in use with how many conversations carry it, most used first. */
  tags: readonly { tag: string; count: number }[];
  toggleFavorite: (id: string) => void;
}

export function useKept(): Kept {
  const { meta } = useLibrary();
  const actions = useActions();
  return useMemo<Kept>(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const m of meta.values()) {
      for (const tag of m.tags ?? []) {
        const e = counts.get(tag.toLowerCase());
        if (e) e.count++;
        else counts.set(tag.toLowerCase(), { tag, count: 1 });
      }
    }
    return {
      meta,
      isFavorite: (id) => meta.get(id)?.favoritedAt !== undefined,
      isArchived: (id) => meta.get(id)?.archivedAt !== undefined,
      tagsOf: (id) => meta.get(id)?.tags ?? [],
      favorites: [...meta.values()].filter((m) => m.favoritedAt !== undefined).sort((a, b) => b.favoritedAt! - a.favoritedAt!).map((m) => m.conversationId),
      tags: [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
      toggleFavorite: (id) => void actions.setFavorite([id], meta.get(id)?.favoritedAt === undefined).catch(() => undefined),
    };
  }, [meta, actions]);
}

function legacyFavorites(): string[] | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(LEGACY_FAVORITES_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return undefined;
  }
}

/** Moves stars saved by an older version from this browser into the library, then forgets them. */
export function useMoveLegacyFavorites(): void {
  const library = useLibrary();
  const actions = useActions();
  const ready = library.status === 'ready';
  useEffect(() => {
    if (!ready) return;
    const ids = legacyFavorites();
    if (ids === undefined) return;
    if (!ids.length) {
      try {
        localStorage.removeItem(LEGACY_FAVORITES_KEY);
      } catch {
        // Nothing to clean up.
      }
      return;
    }
    void actions
      .setFavorite(ids.filter((id) => library.conversationsById.has(id)), true)
      .then(() => localStorage.removeItem(LEGACY_FAVORITES_KEY))
      .catch(() => undefined);
    // Only the first time the library is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}
