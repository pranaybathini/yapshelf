import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { periodsBetween } from '@yapshelf/core/periods';
import { labelEvery } from '../src/views/timeline/Bars';
import { rangeLabel } from '../src/views/timeline/range';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

describe('the name of a stretch of time', () => {
  it('uses the shortest words that are right', () => {
    const at = (from: number, to: number) => rangeLabel({ start: from, end: to }, 'en-GB');
    expect(at(day(2025, 4, 1), day(2025, 5, 1))).toBe('April 2025');
    expect(at(day(2025, 4, 6), day(2025, 4, 7))).toBe('6 Apr 2025');
    expect(at(day(2025, 4, 6), day(2025, 6, 22))).toBe('6 Apr to 21 Jun 2025');
    expect(at(day(2024, 12, 30), day(2025, 1, 6))).toBe('30 Dec 2024 to 5 Jan 2025');
    expect(at(day(2025, 1, 1), day(2026, 1, 1))).toBe('2025');
    expect(at(day(2025, 1, 1), day(2025, 4, 1))).toBe('January to March 2025');
  });
});

it('names every month under the bars, and the year once', () => {
  const labels = labelEvery(periodsBetween(day(2025, 11, 29), day(2026, 2, 20), 'week'), 'week');
  expect([...labels.values()].map((l) => l.replace('\n', ' '))).toEqual([expect.stringMatching(/Dec 2025/), expect.stringMatching(/Jan 2026/), expect.stringMatching(/^Feb$/)]);
});

/** Two chats in January, one in February and three in April 2025, and a decision made today. */
async function open() {
  const repo = newRepo();
  const months = [1, 1, 2, 4, 4, 4];
  await repo.save(syntheticConversations(6).map((c, i) => ({ ...c, title: `Chat ${i}`, createdAt: day(2025, months[i]!, 5 + i) })));
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/studio/timeline');
  await screen.findByRole('group', { name: 'Chart' });
  return { user, chart: () => within(screen.getByRole('group', { name: 'Chart' })), titles: () => screen.queryAllByRole('link', { name: /Conversation.*Chat \d/ }).map((a) => /Chat \d/.exec(a.textContent)![0]) };
}

it('draws a bar for every month and shows only what is in the ones you pick', async () => {
  const { user, chart, titles } = await open();
  await user.click(screen.getByRole('button', { name: 'Months' }));
  const bars = chart().getAllByRole('button');
  expect(bars.map((b) => b.getAttribute('aria-label'))).toEqual([expect.stringMatching(/January 2025: 2 chats/), expect.stringMatching(/February 2025: 1 chat$/), expect.stringMatching(/March 2025: nothing/), expect.stringMatching(/April 2025: 3 chats/)]);
  expect(titles()).toHaveLength(6);

  await user.click(bars[0]!);
  expect(titles()).toEqual(['Chat 1', 'Chat 0']);
  expect(screen.getByRole('heading', { name: 'January 2025' })).toBeTruthy();
  await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
  expect(titles()).toEqual(['Chat 2', 'Chat 1', 'Chat 0']);
  await user.click(screen.getByRole('button', { name: 'Show everything' }));
  expect(titles()).toHaveLength(6);
});

it('is one stop for the Tab key, with arrows inside', async () => {
  const { user, chart } = await open();
  await user.click(screen.getByRole('button', { name: 'Months' }));
  const bars = chart().getAllByRole('button');
  expect(bars.filter((b) => b.tabIndex === 0)).toEqual([bars[3]]);
  bars[3]!.focus();
  await user.keyboard('{Home}');
  expect(document.activeElement).toBe(bars[0]);
  await user.keyboard('{ArrowRight}{Enter}');
  expect(bars[1]!.getAttribute('aria-pressed')).toBe('true');
});

it('shows a year as a calendar', async () => {
  const { user, chart, titles } = await open();
  await user.click(screen.getByRole('button', { name: 'Calendar' }));
  const days = chart().getAllByRole('button');
  expect(days).toHaveLength(365);
  await user.click(chart().getByRole('button', { name: /5 .*Jan.*2025: 1 chat|Jan 5, 2025: 1 chat/ }));
  expect(titles()).toEqual(['Chat 0']);
});
