import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AppearanceSettings } from '../src/components/AppearanceSettings';
import { noteOpened, resetLocalState } from '../src/data/local-state';
import { outlineOf, relatedConversations } from '../src/data/related';
import {
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  THEME_KEY,
  parseAppearance,
  resetAppearanceCache,
  updateAppearance,
} from '../src/theme';
import { displayQuote } from '../src/format';
import { groupLabel } from '../src/views/Conversations';

describe('appearance preferences', () => {
  it('defaults to Paper with the serif reading font', () => {
    expect(parseAppearance(undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(DEFAULT_APPEARANCE).toMatchObject({ theme: 'paper', readFont: 'serif', density: 'comfortable' });
  });

  it('drops unknown values instead of trusting storage', () => {
    expect(parseAppearance({ theme: 'neon', accent: 'green', density: 9, sidebarCollapsed: 'yes' })).toEqual(DEFAULT_APPEARANCE);
  });

  it('applies every preference to the document root and stores it', () => {
    act(() => updateAppearance({ theme: 'sepia', accent: 'rose', font: 'geist', readFont: 'inter', density: 'spacious', codeStyle: 'dark' }));
    const d = document.documentElement.dataset;
    expect([d.ysTheme, d.ysAccent, d.ysFont, d.ysReadFont, d.ysDensity, d.ysCode]).toEqual(['sepia', 'rose', 'geist', 'inter', 'spacious', 'dark']);
    expect(JSON.parse(localStorage.getItem(APPEARANCE_KEY)!)).toMatchObject({ theme: 'sepia', accent: 'rose', density: 'spacious' });
  });

  it('System default removes the theme attribute so the device decides', () => {
    act(() => updateAppearance({ theme: 'midnight' }));
    expect(document.documentElement.dataset.ysTheme).toBe('midnight');
    act(() => updateAppearance({ theme: 'system' }));
    expect(document.documentElement.dataset.ysTheme).toBeUndefined();
  });

  it('carries over the old theme and sidebar choices once', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    localStorage.setItem('yapshelf.sidebar', '1');
    resetAppearanceCache();
    act(() => updateAppearance({}));
    expect(JSON.parse(localStorage.getItem(APPEARANCE_KEY)!)).toMatchObject({ theme: 'midnight', sidebarCollapsed: true });
  });

  it('the settings controls change and remember the choice', async () => {
    const user = userEvent.setup();
    act(() => updateAppearance({ theme: 'paper' }));
    render(<AppearanceSettings />);
    await user.click(screen.getByRole('radio', { name: /^Midnight/ }));
    expect(document.documentElement.dataset.ysTheme).toBe('midnight');
    await user.click(screen.getByRole('radio', { name: 'Violet' }));
    await user.click(screen.getByRole('radio', { name: /^Spacious/ }));
    await user.click(screen.getByRole('switch', { name: 'Collapse the sidebar' }));
    expect(JSON.parse(localStorage.getItem(APPEARANCE_KEY)!)).toMatchObject({
      theme: 'midnight',
      accent: 'violet',
      density: 'spacious',
      sidebarCollapsed: true,
    });
    const fonts = screen.getByRole('group', { name: 'Reading font' });
    await user.click(within(fonts).getByRole('radio', { name: /Geist/ }));
    expect(document.documentElement.dataset.ysReadFont).toBe('geist');
  });
});

describe('recently opened', () => {
  it('keeps the newest opened first without repeats', () => {
    resetLocalState();
    noteOpened('x', 1);
    noteOpened('y', 2);
    noteOpened('x', 3);
    expect(JSON.parse(localStorage.getItem('yapshelf.recent')!).map((r: { id: string }) => r.id)).toEqual(['x', 'y']);
  });
});

describe('library grouping', () => {
  const now = new Date(2026, 11, 14, 12);
  it('labels dates the way a reader says them', () => {
    expect(groupLabel(new Date(2026, 11, 14, 8).getTime(), now)).toBe('Today');
    expect(groupLabel(new Date(2026, 11, 13, 8).getTime(), now)).toBe('Yesterday');
    expect(groupLabel(new Date(2026, 11, 10).getTime(), now)).toBe('Earlier this week');
    expect(groupLabel(new Date(2026, 11, 1).getTime(), now)).toBe('Earlier this month');
    expect(groupLabel(new Date(2026, 4, 3).getTime(), now)).toMatch(/May/);
    expect(groupLabel(new Date(2024, 4, 3).getTime(), now)).toMatch(/2024/);
  });
});

describe('reader helpers', () => {
  const msg = (id: string, role: 'user' | 'assistant', content: string) => ({ id, role, content });
  const convo = (id: string, title: string, messages = [msg('1', 'user', 'How do I pick a database?\nMore'), msg('2', 'assistant', 'Use Postgres. '.repeat(50))]) =>
    ({ id, title, provider: 'chatgpt', kind: 'conversation', savedAt: 1, messages }) as never;

  it('lists prompts as contents', () => {
    const c = convo('a', 'DB');
    expect(outlineOf(c)).toEqual([{ messageId: '1', index: 0, label: 'How do I pick a database?' }]);
  });

  it('names a question that starts with a picture by its words, not by the picture link', () => {
    const c = convo('p', 'Map', [
      msg('1', 'user', '![Uploaded image](https://local.yapshelf.invalid/a.png)\n\nDraw a map of an island'),
      msg('2', 'user', '![Uploaded image](https://local.yapshelf.invalid/b.png) What is this?'),
      msg('3', 'user', '![Uploaded image](https://local.yapshelf.invalid/c.png)'),
    ]);
    expect(outlineOf(c).map((o) => o.label)).toEqual(['Draw a map of an island', 'What is this?', 'Picture']);
  });

  it('leaves pictures out of short previews, also when the preview ends inside a link', () => {
    expect(displayQuote('![A map](https://images.openai.com/static/a.png)\n\nDraw **this**')).toBe('Draw this');
    expect(displayQuote('Draw this ![A map](https://images.openai.com/sta')).toBe('Draw this');
    expect(displayQuote('Draw this ![A ma')).toBe('Draw this');
    expect(displayQuote('See [the docs](https://example.com)!')).toBe('See the docs!');
  });

  it('falls back to headings for a clip with no prompts', () => {
    const c = convo('b', 'Clip', [msg('1', 'assistant', '# One\ntext\n## Two')]);
    expect(outlineOf(c).map((o) => o.label)).toEqual(['One', 'Two']);
  });

  it('relates by shared project first, then by title words, never itself', () => {
    const a = convo('a', 'Choosing a database for a small team');
    const b = convo('b', 'Database backups');
    const c = convo('c', 'Trip to Lisbon');
    const d = convo('d', 'Unrelated');
    const projects: Record<string, string[]> = { a: ['p'], d: ['p'] };
    const out = relatedConversations(a, [a, b, c, d], (id) => projects[id] ?? []);
    expect(out.map((x) => x.id)).toEqual(['d', 'b']);
  });

  it('lets text similarity lift a chat that shares no project or title word', () => {
    const a = convo('a', 'Choosing a database for a small team');
    const c = convo('c', 'Trip to Lisbon');
    const e = convo('e', 'Index tuning');
    const out = relatedConversations(a, [a, c, e], () => [], 5, new Map([['e', 0.4]]));
    expect(out.map((x) => x.id)).toEqual(['e']);
  });
});
