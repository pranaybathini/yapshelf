import { CONTEXT_WINDOWS, DEFAULT_CONTEXT_WINDOW } from '@yapshelf/core/stats';
import { useCallback, useSyncExternalStore } from 'react';

export const THEMES = ['system', 'paper', 'light', 'midnight', 'sepia'] as const;
export type ThemeChoice = (typeof THEMES)[number];
export const ACCENTS = ['auto', 'neutral', 'blue', 'violet', 'bronze', 'rose'] as const;
export type AccentChoice = (typeof ACCENTS)[number];
export const UI_FONTS = ['figtree', 'inter', 'geist', 'serif', 'system'] as const;
export type UiFont = (typeof UI_FONTS)[number];
export const READ_FONTS = ['serif', 'figtree', 'inter', 'geist', 'system'] as const;
export type ReadFont = (typeof READ_FONTS)[number];
export const DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
export type Density = (typeof DENSITIES)[number];
export const CODE_STYLES = ['soft', 'outlined', 'dark'] as const;
export type CodeStyle = (typeof CODE_STYLES)[number];
export const READING_MODES = ['conversation', 'clean'] as const;
export type ReadingMode = (typeof READING_MODES)[number];

/** Every display preference, stored together so it persists and applies in one place. */
export interface Appearance {
  theme: ThemeChoice;
  accent: AccentChoice;
  font: UiFont;
  readFont: ReadFont;
  density: Density;
  sidebarCollapsed: boolean;
  readerSidebarExpanded: boolean;
  stackedPanel: boolean;
  contextPanel: boolean;
  readingMode: ReadingMode;
  codeStyle: CodeStyle;
  /** Size, in tokens, the context meter measures a conversation against. */
  contextWindow: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: 'paper',
  accent: 'auto',
  font: 'figtree',
  readFont: 'serif',
  density: 'comfortable',
  sidebarCollapsed: false,
  readerSidebarExpanded: false,
  stackedPanel: false,
  contextPanel: true,
  readingMode: 'conversation',
  codeStyle: 'soft',
  contextWindow: DEFAULT_CONTEXT_WINDOW,
};

export const APPEARANCE_KEY = 'yapshelf.appearance';
/** Older keys, read once so nobody loses a choice they made before this release. */
export const THEME_KEY = 'yapshelf.theme';
const LEGACY_SIDEBAR_KEY = 'yapshelf.sidebar';
const LEGACY_ASIDE_KEY = 'yapshelf.reader.aside';

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Turns anything read from storage into a valid Appearance; unknown values fall back to defaults. */
export function parseAppearance(raw: unknown): Appearance {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_APPEARANCE;
  return {
    theme: pick(o.theme, THEMES, d.theme),
    accent: pick(o.accent, ACCENTS, d.accent),
    font: pick(o.font, UI_FONTS, d.font),
    readFont: pick(o.readFont, READ_FONTS, d.readFont),
    density: pick(o.density, DENSITIES, d.density),
    sidebarCollapsed: typeof o.sidebarCollapsed === 'boolean' ? o.sidebarCollapsed : d.sidebarCollapsed,
    readerSidebarExpanded: o.readerSidebarExpanded === true,
    stackedPanel: o.stackedPanel === true,
    contextPanel: typeof o.contextPanel === 'boolean' ? o.contextPanel : d.contextPanel,
    readingMode: pick(o.readingMode, READING_MODES, d.readingMode),
    codeStyle: pick(o.codeStyle, CODE_STYLES, d.codeStyle),
    contextWindow: typeof o.contextWindow === 'number' && (CONTEXT_WINDOWS as readonly number[]).includes(o.contextWindow) ? o.contextWindow : d.contextWindow,
  };
}

function readStored(): Appearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (raw) return parseAppearance(JSON.parse(raw));
    // First run with the new settings: carry over what older versions stored.
    const legacy: Record<string, unknown> = {};
    const theme = localStorage.getItem(THEME_KEY);
    if (theme === 'system') legacy.theme = 'system';
    else if (theme === 'dark') legacy.theme = 'midnight';
    else if (theme === 'light') legacy.theme = 'paper';
    if (localStorage.getItem(LEGACY_SIDEBAR_KEY) === '1') legacy.sidebarCollapsed = true;
    if (localStorage.getItem(LEGACY_ASIDE_KEY) === '0') legacy.contextPanel = false;
    return parseAppearance(legacy);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/** Writes every preference onto the document root, so dialogs and menus in portals follow too. */
export function applyAppearance(a: Appearance): void {
  const root = document.documentElement;
  const set = (name: string, value: string | undefined) => {
    if (value === undefined) delete root.dataset[name];
    else root.dataset[name] = value;
  };
  set('ysTheme', a.theme === 'system' ? undefined : a.theme);
  set('ysAccent', a.accent === 'auto' ? undefined : a.accent);
  set('ysFont', a.font === 'figtree' ? undefined : a.font);
  set('ysReadFont', a.readFont === 'serif' ? undefined : a.readFont);
  set('ysDensity', a.density === 'comfortable' ? undefined : a.density);
  set('ysCode', a.codeStyle === 'soft' ? undefined : a.codeStyle);
}

let current: Appearance | undefined;
const listeners = new Set<() => void>();

function get(): Appearance {
  if (!current) {
    current = readStored();
    if (typeof document !== 'undefined') applyAppearance(current);
  }
  return current;
}

/** Reads the stored preferences and applies them to the page. Hosts call this once, early, to avoid a flash. */
export function initAppearance(): void {
  get();
}

/** Changes some preferences, applies them to the page now and stores them. */
export function updateAppearance(patch: Partial<Appearance>): void {
  const next = parseAppearance({ ...get(), ...patch });
  current = next;
  applyAppearance(next);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
  } catch {
    // Not persisted when storage is unavailable; the choice still applies now.
  }
  listeners.forEach((l) => l());
}

/** Test hook: forgets the cached value so the next read comes from storage again. */
export function resetAppearanceCache(): void {
  current = undefined;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== APPEARANCE_KEY) return;
    current = readStored();
    applyAppearance(current);
    cb();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

export function useAppearance(): [Appearance, (patch: Partial<Appearance>) => void] {
  const value = useSyncExternalStore(subscribe, get, () => DEFAULT_APPEARANCE);
  const update = useCallback((patch: Partial<Appearance>) => updateAppearance(patch), []);
  return [value, update];
}

/** Kept for hosts that only need the theme. */
export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [a, update] = useAppearance();
  const set = useCallback((theme: ThemeChoice) => update({ theme }), [update]);
  return [a.theme, set];
}

export const THEME_LABELS: Record<ThemeChoice, string> = {
  system: 'System default',
  paper: 'Paper',
  light: 'Minimal Light',
  midnight: 'Midnight',
  sepia: 'Sepia Reading',
};

const DEVICE_DARK = '(prefers-color-scheme: dark)';
const onDeviceTheme = (changed: () => void) => {
  const query = window.matchMedia(DEVICE_DARK);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** True while the app is dark, by your choice or by the device. */
export function useDark(): boolean {
  const [{ theme }] = useAppearance();
  const device = useSyncExternalStore(onDeviceTheme, () => window.matchMedia(DEVICE_DARK).matches, () => false);
  return theme === 'system' ? device : theme === 'midnight';
}
