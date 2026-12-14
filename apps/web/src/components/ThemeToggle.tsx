import { useSyncExternalStore } from 'react';

type Theme = 'light' | 'dark';
const STORAGE_KEY = 'yapshelf.theme';
const CHANGE_EVENT = 'yapshelf-theme-change';

function effectiveTheme(): Theme {
  const forced = document.documentElement.getAttribute('data-ys-theme');
  if (forced === 'midnight' || forced === 'dark') return 'dark';
  if (forced === 'paper' || forced === 'light' || forced === 'sepia') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    media.removeEventListener('change', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Switches between light and dark. The server renders it without a known theme (the
 * button starts disabled); the real state is read on the client, so hydration matches.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, effectiveTheme, () => null);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const label = theme === null ? 'Switch theme' : `Switch to ${next} theme`;

  const toggle = () => {
    // Warm Paper and Midnight are the two themes the website offers; the app has all four.
    document.documentElement.setAttribute('data-ys-theme', next === 'dark' ? 'midnight' : 'paper');
    try {
      localStorage.setItem(STORAGE_KEY, next === 'dark' ? 'dark' : 'light');
    } catch {
      // Storage can be blocked; the choice then lasts for this page only.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return (
    <button type="button" className="icon-button" onClick={toggle} disabled={theme === null} aria-label={label} title={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
      </svg>
    </button>
  );
}
