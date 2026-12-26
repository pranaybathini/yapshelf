import type { Conversation } from '@yapshelf/core/schema';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const kafka = 'kafka partition rebalancing consumer lag throughput broker';
const bread = 'sourdough hydration proofing levain crust oven';

/** Five chats on Kafka in January and March 2025 and three on bread in March, on one page of the app. */
async function open(page: string) {
  const repo = newRepo();
  const plan: [string, string, number][] = [
    ...[1, 1, 1, 3, 3].map((month, i): [string, string, number] => [`Kafka ${i}`, kafka, month]),
    ...[3, 3, 3].map((month, i): [string, string, number] => [`Bread ${i}`, bread, month]),
  ];
  const chats = syntheticConversations(plan.length).map((c, i): Conversation => {
    const [title, text, month] = plan[i]!;
    const createdAt = new Date(2025, month - 1, 10 + i).getTime();
    return { ...c, title, provider: 'claude', id: `claude:${c.sourceId}`, createdAt, messages: [{ id: 'q', role: 'user', content: text, createdAt }, { id: 'a', role: 'assistant', content: text }] };
  });
  await repo.save(chats);
  const copied: string[] = [];
  const backend = makeBackend(repo, { copy: async (text) => void copied.push(text) });
  const user = userEvent.setup();
  await renderApp(backend, page);
  const dialog = () => screen.getByRole('dialog', { name: /^Export/ });
  return {
    user,
    copied,
    dialog,
    /** Opens the window and picks a format. */
    async choose(format: string, button = 'Export graph') {
      if (!screen.queryByRole('dialog')) await user.click(await screen.findByRole('button', { name: button }));
      await user.click(within(dialog()).getByRole('radio', { name: format }));
    },
    async save() {
      await user.click(within(dialog()).getByRole('button', { name: 'Download' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      const { data, fileName } = backend.downloads.at(-1)!;
      return { fileName, text: typeof data === 'string' ? data : new TextDecoder().decode(data) };
    },
  };
}
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0;

it('saves the graph as an SVG picture, with or without names', async () => {
  const { user, choose, save, dialog } = await open('#/graph');
  await choose('SVG');
  const named = await save();
  expect(named.fileName).toBe('yapshelf-graph.svg');
  expect(count(named.text, /<circle /g)).toBe(8);
  expect(named.text).toContain('Kafka 0');

  await choose('SVG');
  await user.click(within(dialog()).getByRole('checkbox', { name: 'Names' }));
  await user.click(within(dialog()).getByRole('checkbox', { name: 'Transparent background' }));
  const { text } = await save();
  expect(count(text, /<circle /g)).toBe(8);
  expect(text).not.toMatch(/Kafka|Bread/);
  expect(text).not.toMatch(/<rect width/);
});

const numbers = (text: string, element: RegExp, ...names: string[]) =>
  [...text.matchAll(element)].map(([found]) => names.map((name) => Number(new RegExp(` ${name}="([\\d.-]+)"`).exec(found)?.[1])));

it('fills the picture, also with only a few dots, and no name covers a dot', async () => {
  const { user, choose, save, dialog } = await open('#/graph');
  await user.click(await screen.findByRole('button', { name: /sourdough|levain|proofing|crust|oven|hydration|bread/i }));
  await choose('SVG');
  await user.click(within(dialog()).getByRole('checkbox', { name: 'Show the rest in grey' }));
  for (const { text } of [await save(), (await choose('SVG'), await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Include' }), 'Everything'), await save())]) {
    const [[width, height]] = numbers(text, /<svg [^>]*>/g, 'width', 'height') as [[number, number]];
    const dots = numbers(text, /<circle [^>]*>/g, 'cx', 'cy', 'r') as [number, number, number][];
    const side = (at: 0 | 1) => [Math.min(...dots.map((d) => d[at])), Math.max(...dots.map((d) => d[at]))] as const;
    // One of the two directions decides how large everything is.
    const free = [width - (side(0)[1] - side(0)[0]), height - (side(1)[1] - side(1)[0])];
    expect(Math.min(...free)).toBeLessThan(310);
    const words = [...text.matchAll(/<text [^>]*fill="none"[^>]*>([^<]+)</g)].map(([tag, name]) => ({ name: name!, at: numbers(tag, /<text [^>]*>/g, 'x', 'y', 'font-size')[0] as [number, number, number] }));
    expect(words.length).toBeGreaterThan(2);
    for (const { name, at: [x, y, size] } of words) {
      const right = x + name.length * size * 0.55;
      expect(x).toBeGreaterThan(0);
      expect(right).toBeLessThan(width);
      for (const [cx, cy, r] of dots) expect(cx + r > x && cx - r < right && Math.abs(cy - (y - size * 0.35)) < r + 4, `${name} covers a dot`).toBe(false);
    }
  }
});

it('saves what is selected as an editable diagram, or everything', async () => {
  const { user, choose, save, dialog } = await open('#/graph');
  await user.click(await screen.findByRole('button', { name: /sourdough|levain|proofing|crust|oven|hydration|bread/i }));
  await choose('draw.io');
  const part = await save();
  expect(part.fileName).toBe('yapshelf-graph.drawio');
  expect(count(part.text, /vertex="1"/g)).toBe(3);
  expect(part.text).not.toContain('Kafka');

  await choose('draw.io');
  await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Include' }), 'Everything');
  expect(count((await save()).text, /vertex="1"/g)).toBe(8);
});

it('makes one box per topic, and copies Mermaid as text', async () => {
  const { user, choose, dialog, copied } = await open('#/graph');
  await choose('Mermaid');
  await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Boxes' }), 'One per topic');
  await user.click(within(dialog()).getByRole('button', { name: 'Copy' }));
  await waitFor(() => expect(copied).toHaveLength(1));
  expect(copied[0]).toMatch(/^flowchart LR/);
  expect(copied[0]).toContain('(5 chats)');
  expect(copied[0]).toContain('(3 chats)');
});

it('leaves names out of a picture made of chats, unless you ask for them', async () => {
  const { user, choose, save, dialog } = await open('#/graph');
  await user.click(await screen.findByRole('button', { name: 'Shapes' }));
  await user.click(screen.getByRole('button', { name: 'Heart' }));
  await choose('SVG');
  expect(within(dialog()).getByRole<HTMLInputElement>('checkbox', { name: 'Names' }).checked).toBe(false);
  const { fileName, text } = await save();
  expect(fileName).toBe('yapshelf-heart.svg');
  expect(text).not.toMatch(/Kafka|Bread/);
});

it('offers a video of the graph and says so when the browser cannot make one', async () => {
  // There is no video encoder in this test. The browser tests make a real video.
  const { user, choose, dialog } = await open('#/graph');
  await choose('MP4');
  expect(await within(dialog()).findByText(/This browser cannot make videos/)).toBeTruthy();
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Download' }).disabled).toBe(true);
  expect(within(dialog()).queryByRole('checkbox', { name: 'Transparent background' })).toBeNull();
  await choose('PNG');
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Download' }).disabled).toBe(false);
  await user.keyboard('{Escape}');
  // The heatmap has no history to play.
  await user.click(within(screen.getByRole('group', { name: 'Type of graph' })).getByRole('button', { name: 'Heatmap' }));
  await choose('PNG', 'Export heatmap');
  expect(within(dialog()).queryByRole('radio', { name: 'MP4' })).toBeNull();
});

it('saves the timeline and the heatmap with the numbers behind them', async () => {
  const { user, choose, save, dialog } = await open('#/graph');
  const type = await screen.findByRole('group', { name: 'Type of graph' });
  await user.click(within(type).getByRole('button', { name: 'Timeline' }));
  await choose('CSV', 'Export timeline');
  const chats = (await save()).text.trim().split('\r\n');
  expect(chats[0]).toMatch(/chat,topic,app,date$/);
  expect(chats).toHaveLength(9);
  expect(chats[1]).toMatch(/^Kafka 0,.+,Claude,2025-01-10$/);

  await user.click(within(type).getByRole('button', { name: 'Heatmap' }));
  await choose('CSV', 'Export heatmap');
  // Boxes and lines say nothing about a table.
  expect(within(dialog()).queryByRole('radio', { name: 'draw.io' })).toBeNull();
  const table = await save();
  expect(table.fileName).toBe('yapshelf-heatmap.csv');
  const numbers = table.text.split('\r\n').slice(1).flatMap((row) => row.split(',')).filter((cell) => /^\d+$/.test(cell));
  expect(numbers.map(Number).reduce((a, b) => a + b, 0)).toBe(8);
});

it('saves the charts of Studio and Insights', async () => {
  const studio = await open('#/studio/timeline');
  await studio.user.click(await screen.findByRole('button', { name: 'Months' }));
  await studio.choose('CSV', 'Export timeline');
  const months = (await studio.save()).text;
  expect(months).toContain('2025-01-01,3');
  expect(months).toContain('2025-03-01,5');
  await studio.user.click(screen.getByRole('button', { name: 'Calendar' }));
  await studio.choose('SVG', 'Export timeline');
  expect(count((await studio.save()).text, /<rect [^>]*rx="3"/g)).toBe(365);
});

it('saves the charts of Insights', async () => {
  const { choose, save } = await open('#/insights');
  await choose('CSV', 'Export by source');
  expect((await save()).text).toContain('Claude,8,');
  await choose('SVG', 'Export word cloud');
  expect((await save()).text).toContain('kafka');
  await choose('CSV', 'Export saved per month');
  expect((await save()).text.trim().split('\r\n')).toHaveLength(13);
});
