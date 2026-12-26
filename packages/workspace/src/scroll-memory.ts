import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Route } from './router';

/** What makes it another page. Choosing something on a page is not a move, so that keeps its place. */
function pageOf(route: Route): string {
  switch (route.name) {
    case 'conversations':
      return `conversations/${route.id ?? ''}`;
    case 'project':
      return `project/${route.id}/${route.tab}`;
    case 'studio':
      return `studio/${route.tool}`;
    case 'insights':
      return `insights/${route.tab ?? ''}`;
    default:
      return route.name;
  }
}

/** Where each visit was left, by the id that its history entry carries. */
const left = new Map<string, number>();
let visits = 0;

function visitId(): string {
  const state = history.state as { visit?: string } | null;
  if (state?.visit) return state.visit;
  // Entries outlive a reload and this map does not, so an id is never used twice.
  const visit = `${Date.now()}-${visits++}`;
  history.replaceState({ ...state, visit }, '');
  return visit;
}

/** A new page starts at its top. Back and Forward return to where you were on it. */
export function useScrollMemory(route: Route): RefObject<HTMLDivElement | null> {
  const pane = useRef<HTMLDivElement>(null);
  const page = pageOf(route);
  const shown = useRef<string>(undefined);
  const visit = useRef<string>(undefined);

  useLayoutEffect(() => {
    visit.current = visitId();
    if (shown.current !== page && pane.current) pane.current.scrollTop = left.get(visit.current) ?? 0;
    shown.current = page;
  }, [page, route]);

  useLayoutEffect(() => {
    const el = pane.current;
    if (!el) return;
    const remember = () => {
      if (visit.current) left.set(visit.current, el.scrollTop);
    };
    el.addEventListener('scroll', remember, { passive: true });
    return () => el.removeEventListener('scroll', remember);
  }, []);

  return pane;
}
