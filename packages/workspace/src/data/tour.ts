import { useSyncExternalStore } from 'react';

/** Set once the walk through the app was finished or skipped. Only on this device. */
export const TOUR_KEY = 'yapshelf.tour';

const listeners = new Set<() => void>();
let running = false;

function set(next: boolean) {
  running = next;
  for (const l of listeners) l();
}

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) !== null;
  } catch {
    // It would come back at every visit.
    return true;
  }
}

export const startTour = () => set(true);

export function endTour(): void {
  try {
    localStorage.setItem(TOUR_KEY, '1');
  } catch {
    // Not remembered when storage is unavailable, and then it does not start by itself either.
  }
  set(false);
}

export function useTourRunning(): boolean {
  return useSyncExternalStore((changed) => {
    listeners.add(changed);
    return () => listeners.delete(changed);
  }, () => running);
}
