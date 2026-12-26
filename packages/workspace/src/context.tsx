import { createEmptySearchIndex } from './data/search-adapter';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useToast } from '@yapshelf/ui';
import type { WorkspaceBackend } from './backend';
import { createActions, type Actions } from './data/actions';
import { LibraryStore, viewOf, type LibraryState } from './data/store';
import { recoverUnsaved } from './data/unsaved';

interface WorkspaceContextValue {
  backend: WorkspaceBackend;
  store: LibraryStore;
  actions: Actions;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ backend, children }: { backend: WorkspaceBackend; children: ReactNode }) {
  const { notify } = useToast();
  const [store] = useState(() => new LibraryStore(backend.repo));
  useEffect(() => {
    let left = false;
    const start = () => {
      if (!left) store.start();
    };
    const recovering = recoverUnsaved(backend.repo);
    if (recovering) void recovering.then(start);
    else start();
    return () => {
      left = true;
      store.stop();
    };
  }, [backend, store]);
  const actions = useMemo(() => createActions(backend, notify), [backend, notify]);
  const value = useMemo(() => ({ backend, store, actions }), [backend, store, actions]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('Workspace hooks need <WorkspaceProvider>.');
  return ctx;
}

export const useBackend = () => useWorkspace().backend;
export const useActions = () => useWorkspace().actions;

/** The live library. Re-renders when any table changes. */
export function useLibrary(): LibraryState {
  const { store } = useWorkspace();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** A LibraryView over the live library (lookups used by core functions). */
export function useView() {
  return viewOf(useLibrary());
}

/** The store's search index, created on first use. */
export function useSearchIndexHolder() {
  const { store } = useWorkspace();
  store.searchIndex ??= createEmptySearchIndex();
  return store.searchIndex;
}
