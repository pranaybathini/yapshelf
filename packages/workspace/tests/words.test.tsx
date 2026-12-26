import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Conversation } from '@yapshelf/core/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { href, parseHash } from '../src/router';
import { resetHiddenWords } from '../src/views/words/hidden';
import { layOutGraph } from '../src/views/words/graph';
import { placeWords } from '../src/views/words/layout';
import { go, makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const DAY = 86_400_000;

describe('placing words', () => {
  const boxes = Array.from({ length: 160 }, (_, i) => ({ width: 40 + ((i * 37) % 90), height: i < 5 ? 60 : 14 + ((i * 7) % 20) }));

  it('never lets two words touch, and stays within the width', () => {
    for (const width of [300, 860]) {
      const { at, height } = placeWords(boxes, width);
      at.forEach((a, i) => {
        const box = boxes[i]!;
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.x + box.width).toBeLessThanOrEqual(width);
        expect(a.y + box.height).toBeLessThanOrEqual(height);
        for (let j = i + 1; j < at.length; j++) {
          const b = at[j]!;
          const apart = a.x + box.width <= b.x || b.x + boxes[j]!.width <= a.x || a.y + box.height <= b.y || b.y + boxes[j]!.height <= a.y;
          expect(apart, `${i} and ${j}`).toBe(true);
        }
      });
    }
  });

  it('puts the first word in the middle, and gives the same words the same places', () => {
    const { at, height } = placeWords(boxes, 860);
    expect(Math.abs(at[0]!.x + boxes[0]!.width / 2 - 430)).toBeLessThan(2);
    expect(Math.abs(at[0]!.y + boxes[0]!.height / 2 - height / 2)).toBeLessThan(height / 4);
    expect(placeWords(boxes, 860).at).toEqual(at);
  });

  it('stays quick with hundreds of words of the same size', () => {
    const same = Array.from({ length: 450 }, (_, i) => ({ width: 70 + ((i * 37) % 80), height: 35 }));
    const start = performance.now();
    placeWords(same, 760);
    // It was twice this when every word looked for a place from the middle again.
    expect(performance.now() - start, 'milliseconds').toBeLessThan(500);
  });

  it('has room for a word wider than the page, and for no words', () => {
    expect(placeWords([{ width: 500, height: 20 }], 300).at[0]!.x).toBe(0);
    expect(placeWords([{ width: 300, height: 20 }, { width: 500, height: 20 }], 300).at).toHaveLength(2);
    expect(placeWords([], 300)).toEqual({ at: [], height: 0 });
  });
});

describe('placing words by what they go with', () => {
  const word = (i: number) => ({ word: `word${i}`, chats: 40 - i, times: 50, yours: 20, first: 0, last: 1 });
  const words = Array.from({ length: 40 }, (_, i) => word(i));
  // Four groups of ten, each a chain.
  const links = words.flatMap((w, i) => (i % 10 === 9 ? [] : [{ a: w.word, b: `word${i + 1}`, chats: 3, strength: 0.8 }]));

  it('leaves room for every name, within the width', () => {
    for (const width of [330, 860]) {
      const { words: placed, height } = layOutGraph(words, links, width, 520, 'sans-serif');
      expect(placed).toHaveLength(40);
      placed.forEach((a, i) => {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.width).toBeLessThanOrEqual(width);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y + a.height).toBeLessThanOrEqual(height);
        for (const b of placed.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.word} and ${b.word}`).toBe(true);
      });
    }
  });

  it('puts words that go together near each other, in the same place every time', () => {
    const { words: placed } = layOutGraph(words, links, 860, 520, 'sans-serif');
    const apart = (i: number, j: number) => Math.hypot(placed[i]!.x - placed[j]!.x, placed[i]!.y - placed[j]!.y);
    const mean = (pairs: [number, number][]) => pairs.reduce((sum, [i, j]) => sum + apart(i, j), 0) / pairs.length;
    const all = words.flatMap((_, i) => words.slice(i + 1).map((_, j): [number, number] => [i, i + 1 + j]));
    expect(mean(all.filter(([i, j]) => j === i + 1 && i % 10 !== 9))).toBeLessThan(mean(all) / 2);
    expect(layOutGraph(words, links, 860, 520, 'sans-serif').words).toEqual(placed);
  });
});

it('gives the word cloud and each word an address of its own', () => {
  expect(href({ name: 'insights', tab: 'words', word: 'café au lait' })).toBe('#/insights/words?w=caf%C3%A9%20au%20lait');
  expect(parseHash('#/insights/words?w=caf%C3%A9%20au%20lait')).toEqual({ name: 'insights', tab: 'words', word: 'café au lait' });
  expect(parseHash('#/insights/words')).toEqual({ name: 'insights', tab: 'words' });
  expect(parseHash('#/insights')).toEqual({ name: 'insights' });
  expect(href({ name: 'insights' })).toBe('#/insights');
});

describe('the word cloud page', () => {
  beforeEach(() => resetHiddenWords());

  const says = (n: number, you: string, ai: string, over: Partial<Conversation> = {}): Conversation => {
    const base = syntheticConversations(n + 1)[n]!;
    return { ...base, title: `Chat ${n}`, createdAt: Date.now() - n * 40 * DAY, messages: [{ id: 'you', role: 'user', content: you }, { id: 'ai', role: 'assistant', content: ai }], ...over };
  };

  async function open(hash = '#/insights/words') {
    const repo = newRepo();
    await repo.save([
      says(0, 'kafka partitions', 'partitions partitions keep order'),
      says(1, 'kafka partitions', 'consumers follow partitions', { id: 'chatgpt:one-12345', provider: 'chatgpt', sourceId: 'one-12345' }),
      says(2, 'kafka and trams', 'trams run on rails'),
      says(3, 'where do trams stop', 'trams stop at corners'),
    ]);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), hash);
    return user;
  }
  const cloud = () => screen.findByRole('list', { name: 'Words by number of chats' });
  const names = async () => within(await cloud()).getAllByRole('link').map((a) => a.textContent);

  it('opens from Insights, in this tab or a new one', async () => {
    const user = await open('#/insights');
    const link = await screen.findByRole('link', { name: 'Open the full word cloud' });
    expect(link.getAttribute('href')).toBe('#/insights/words');
    await user.click(link);
    expect((await screen.findByRole('tab', { name: 'Words' })).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('link', { name: 'Insights' }).getAttribute('aria-current')).toBe('page');
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(location.hash).toBe('#/insights');
  });

  it('shows the words with how many chats and how many times', async () => {
    await open();
    expect(await names()).toEqual(['kafka', 'partitions', 'trams']);
    expect(screen.getByRole('link', { name: 'kafka, 3 chats, said 3 times' })).toBeTruthy();
  });

  it('tells about one word: who said it, where, with what, and in which chats', async () => {
    const user = await open();
    await user.click(await screen.findByRole('link', { name: /^partitions,/ }));
    expect(location.hash).toBe('#/insights/words?w=partitions');
    const panel = await screen.findByRole('region', { name: 'partitions' });
    expect(panel.textContent).toMatch(/2 chats/);
    expect(panel.textContent).toMatch(/said 5 times/);
    expect(within(panel).getByRole('link', { name: /Chat 0/ }).getAttribute('href')).toBe('#/conversations/claude%3Asynthetic-0?m=you');
    expect(within(panel).getByRole('link', { name: 'Search for it' }).getAttribute('href')).toBe('#/search?q=partitions');
    expect(within(panel).getByText('ChatGPT')).toBeTruthy();
    expect(screen.getByRole('link', { name: /^partitions,/ }).getAttribute('aria-current')).toBe('true');
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(location.hash).toBe('#/insights/words');
    // Back where you were, and not at the top of the page.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: /^partitions,/ })));
  });

  it('opens a word straight from its address, and says when no chat has it', async () => {
    await open('#/insights/words?w=trams');
    expect(await screen.findByRole('region', { name: 'trams' })).toBeTruthy();
    await go('#/insights/words?w=zeppelin');
    expect(await screen.findByText(/No chat here says “zeppelin”/)).toBeTruthy();
  });

  it('narrows to a side, an app, a time or a part of the word', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'The AI' }));
    await waitFor(async () => expect(await names()).toEqual(['partitions', 'trams']));
    await user.click(screen.getByRole('button', { name: 'Everyone' }));
    await user.selectOptions(screen.getByLabelText('App'), 'claude');
    await waitFor(async () => expect(await names()).toEqual(['kafka', 'trams']));
    await user.selectOptions(screen.getByLabelText('App'), '');
    await user.selectOptions(screen.getByLabelText('Time'), '90');
    await waitFor(async () => expect(await names()).toEqual(['kafka', 'partitions']));
    await user.selectOptions(screen.getByLabelText('Time'), '');
    await user.type(screen.getByLabelText('Find a word'), 'TRA');
    await waitFor(async () => expect(await names()).toEqual(['trams']));
    await user.type(screen.getByLabelText('Find a word'), 'xyz');
    expect(await screen.findByText(/No words match/)).toBeTruthy();
  });

  it('has the same words as a table that can be sorted', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'List' }));
    const table = await screen.findByRole('table', { name: 'Words' });
    const first = () => within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent);
    expect(first()).toEqual(['kafka', 'partitions', 'trams']);
    await user.click(within(table).getByRole('button', { name: 'Times said' }));
    expect(first()).toEqual(['partitions', 'trams', 'kafka']);
    expect(within(table).getByRole('columnheader', { name: 'Times said' }).getAttribute('aria-sort')).toBe('descending');
  });

  it('shows which words go together, and lights up the ones of the word you choose', async () => {
    const repo = newRepo();
    await repo.save([says(0, 'kafka partitions', 'fine'), says(1, 'kafka partitions', 'fine'), says(2, 'orchard compost', 'fine'), says(3, 'orchard compost', 'fine')]);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/insights/words');
    await user.click(await screen.findByRole('button', { name: 'Graph' }));
    const graph = await screen.findByRole('list', { name: 'Words and what they go with' });
    // "Fine" is in every chat, so it goes with nothing in particular.
    expect(within(graph).getAllByRole('link').map((a) => a.textContent)).toEqual(['compost', 'kafka', 'orchard', 'partitions']);
    expect(document.querySelectorAll('.ys-word-ties line')).toHaveLength(2);
    await user.click(within(graph).getByRole('link', { name: /^kafka,/ }));
    expect(await screen.findByRole('region', { name: 'kafka' })).toBeTruthy();
    const lit = within(graph).getAllByRole('link').filter((a) => a.dataset.near);
    expect(lit.map((a) => a.textContent)).toEqual(['kafka', 'partitions']);
  });

  it('says so when no words go together', async () => {
    const user = await open();
    await user.type(await screen.findByLabelText('Find a word'), 'tram');
    await user.click(screen.getByRole('button', { name: 'Graph' }));
    expect(await screen.findByText(/No two of these words share chats more often than by chance/)).toBeTruthy();
  });

  it('shows when each word came up, the earliest peak first', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Timeline' }));
    const table = await screen.findByRole('table', { name: 'Chats with each word over time' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual(['trams', 'kafka', 'partitions']);
    // Every chat is somewhere in the row.
    const sum = (r: HTMLElement) => within(r).getAllByRole('cell').reduce((n, c) => n + Number(c.textContent), 0);
    expect(rows.map(sum)).toEqual([2, 3, 2]);
    await user.click(within(table).getByRole('link', { name: 'trams' }));
    expect(await screen.findByRole('region', { name: 'trams' })).toBeTruthy();
  });

  it('hides a word on both pages until you show it again', async () => {
    const user = await open('#/insights/words?w=kafka');
    await user.click(await screen.findByRole('button', { name: 'Hide this word' }));
    expect(await names()).toEqual(['partitions', 'trams']);
    await go('#/insights');
    expect(within(await screen.findByRole('list', { name: 'Words by number of conversations' })).queryByRole('link', { name: /kafka/ })).toBeNull();
    await go('#/insights/words');
    await user.click(await screen.findByRole('button', { name: 'Show 1 hidden word' }));
    expect(await names()).toEqual(['kafka', 'partitions', 'trams']);
  });

  it('moves through the words with the arrow keys, with one stop for Tab', async () => {
    const user = await open();
    const links = within(await cloud()).getAllByRole('link');
    expect(links.map((l) => l.tabIndex)).toEqual([0, -1, -1]);
    links[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(links[1]);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(links[2]);
    await user.keyboard('{Home}{ArrowLeft}');
    expect(document.activeElement).toBe(links[0]);
  });

  it('says how many of the words it shows, and shows more when asked', async () => {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const many = Array.from({ length: 200 }, (_, i) => `word${letters[Math.floor(i / 26)]}${letters[i % 26]}`).join(' ');
    const repo = newRepo();
    await repo.save([says(0, many, 'fine'), says(1, many, 'good')]);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/insights/words');
    expect(await screen.findByText('150 of 200 words in 2 chats')).toBeTruthy();
    expect(await names()).toHaveLength(150);
    await user.click(screen.getByRole('button', { name: 'Show more words' }));
    expect(await screen.findByText('200 words in 2 chats')).toBeTruthy();
    expect(await names()).toHaveLength(200);
    expect(screen.queryByRole('button', { name: 'Show more words' })).toBeNull();
  });

  it('says so when no word is in two chats yet', async () => {
    const repo = newRepo();
    await repo.save([says(0, 'kafka', 'partitions')]);
    await renderApp(makeBackend(repo), '#/insights/words');
    expect(await screen.findByText(/Words that show up in at least two chats appear here/)).toBeTruthy();
  });
});
