import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { resetLocalState } from '../src/data/local-state';
import { resetSavedSearches } from '../src/data/saved-searches';
import { endTour } from '../src/data/tour';
import { resetAppearanceCache } from '../src/theme';

// The reader puts its side panel beside the text only on wide screens; tests run as a wide screen.
window.matchMedia = ((query: string) => ({
  matches: query.includes('min-width'),
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
})) as typeof window.matchMedia;

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= StubResizeObserver;

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '#/');
  localStorage.clear();
  for (const k of ['ysTheme', 'ysAccent', 'ysFont', 'ysReadFont', 'ysDensity', 'ysCode']) delete document.documentElement.dataset[k];
  resetAppearanceCache();
  resetLocalState();
  resetSavedSearches();
  // A walk through the app that a test left open.
  endTour();
  localStorage.clear();
});
