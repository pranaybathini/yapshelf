import { useSyncExternalStore, type ReactNode } from 'react';

/** The workspace keeps every display choice under this key. The website changes only the theme in it. */
const KEY = 'yapshelf.appearance';
const CHANGED = 'yapshelf-theme-change';

const THEMES = [
  { id: 'light', name: 'Light', icon: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></> },
  { id: 'paper', name: 'Paper', icon: <path d="M12 6.5C10 5 7 4.5 3.5 4.8v13C7 17.5 10 18 12 19.5c2-1.5 5-2 8.5-1.7v-13C17 4.5 14 5 12 6.5Zm0 0v13" /> },
  { id: 'midnight', name: 'Dark', icon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" /> },
] as const satisfies readonly { id: string; name: string; icon: ReactNode }[];

type Theme = (typeof THEMES)[number]['id'];

/** The theme on the page. Without a choice it follows the device. */
function shown(): string {
  const chosen = document.documentElement.getAttribute('data-ys-theme');
  return chosen ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'paper');
}

function subscribe(onChange: () => void): () => void {
  const device = window.matchMedia('(prefers-color-scheme: dark)');
  device.addEventListener('change', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    device.removeEventListener('change', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

function choose(theme: Theme): void {
  document.documentElement.setAttribute('data-ys-theme', theme);
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    localStorage.setItem(KEY, JSON.stringify({ ...(saved && typeof saved === 'object' ? saved : {}), theme }));
  } catch {
    // Storage can be blocked; the choice then lasts for this page only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** Light, paper or dark. No button is pressed until the page knows which one is in use. */
export function ThemeSwitch() {
  const theme = useSyncExternalStore<string | null>(subscribe, shown, () => null);
  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {THEMES.map((t) => (
        <button key={t.id} type="button" aria-pressed={theme === t.id} aria-label={`${t.name} theme`} title={t.name} onClick={() => choose(t.id)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {t.icon}
          </svg>
        </button>
      ))}
    </div>
  );
}
