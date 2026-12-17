import { useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryHit } from '@yapshelf/core/search';
import { snapshotOf, type LibraryState } from './store';

type Matches = { hits: LibraryHit[]; total: number };
export function useMeaning(
  enabled: boolean,
  library: LibraryState,
  query: string,
  provider: string,
  project: string,
  limit: number,
) {
  const worker = useRef<((q: { query: string; provider: string; project: string; limit: number }) => void) | null>(null);
  const request = useMemo(() => ({ query, provider, project, limit }), [query, provider, project, limit]);
  const [reply, setReply] = useState<{ request: typeof request; library: LibraryState; result: Matches }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active: Worker;
    try {
      active = new Worker(new URL('./meaning.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    let alive = true;
    const queue: (typeof request)[] = [];
    active.onmessage = (event: MessageEvent<Matches>) => {
      const sent = queue.shift();
      if (sent && alive) {
        setFailed(false);
        setReply({ request: sent, library, result: event.data });
      }
    };
    active.onerror = () => setFailed(true);
    active.postMessage({ snapshot: snapshotOf(library) });
    worker.current = (q) => {
      queue.push(q);
      active.postMessage(q);
    };
    return () => {
      alive = false;
      worker.current = null;
      active.terminate();
    };
  }, [enabled, library]);
  useEffect(() => {
    if (enabled && query.trim()) worker.current?.(request);
  }, [enabled, library, query, request]);
  return { failed, result: reply?.request === request && reply.library === library ? reply.result : undefined };
}
