import { createContext, useContext } from 'react';
import type { RouteMeta } from './routes';

/** The page being rendered. Set from the route table, never from `location`, so server and client agree. */
export const RouteContext = createContext<RouteMeta | null>(null);

export function useRoute(): RouteMeta {
  const route = useContext(RouteContext);
  if (!route) throw new Error('useRoute must be used inside a RouteContext provider');
  return route;
}
