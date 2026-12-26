import type { Conversation } from '@yapshelf/core/schema';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

const kafka = 'kafka partition rebalancing consumer lag throughput broker';
const bread = 'sourdough hydration proofing levain crust oven';

/** Five chats on Kafka in January and March 2025, three on bread in March, one of them in Gemini. */
async function library() {
  const repo = newRepo();
  const plan: [string, string, number][] = [
    ...[1, 1, 1, 3, 3].map((month, i): [string, string, number] => [`Kafka ${i}`, kafka, month]),
    ...[3, 3, 3].map((month, i): [string, string, number] => [`Bread ${i}`, bread, month]),
  ];
  const chats = syntheticConversations(plan.length).map((c, i): Conversation => {
    const [title, text, month] = plan[i]!;
    const provider = title === 'Bread 2' ? 'gemini' : c.provider;
    return { ...c, title, provider, id: `${provider}:${c.sourceId}`, createdAt: new Date(2025, month - 1, 10 + i).getTime(), messages: [{ id: 'q', role: 'user', content: text }, ...(title === 'Kafka 0' ? [] : [{ id: 'a', role: 'assistant' as const, content: text }])] };
  });
  await repo.save(chats);
  return { repo, chats };
}
const open = async () => {
  const { repo } = await library();
  const user = userEvent.setup();
  await renderApp(makeBackend(repo), '#/graph');
  await screen.findByRole('heading', { name: 'Topics' });
  const show = (name: string) => user.click(within(screen.getByRole('group', { name: 'Type of graph' })).getByRole('button', { name }));
  return { user, show };
};
const listed = (region: string) => within(screen.getByRole('region', { name: region })).getAllByRole('listitem').map((li) => li.textContent);

it('counts the chats of each topic per week, and lists the ones behind a number', async () => {
  const { user, show } = await open();
  await show('Heatmap');
  const table = within(screen.getByRole('table'));
  expect(table.getAllByRole('row')).toHaveLength(3);
  const cells = table.getAllByRole('button');
  expect(cells.reduce((n, cell) => n + Number(cell.textContent), 0)).toBe(8);
  await user.click(cells[0]!);
  expect(screen.getByRole('region', { name: 'In this list' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'By app' }));
  expect(screen.queryByRole('region', { name: 'In this list' })).toBeNull();
  expect(table.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Topics', 'Claude', 'Gemini']);
  const cell = table.getByRole('button', { name: /· Gemini: 1 chat/ });
  await user.click(cell);
  expect(cell.getAttribute('aria-pressed')).toBe('true');
  expect(listed('In this list')).toEqual(['Bread 2']);
  await user.click(within(screen.getByRole('region', { name: 'In this list' })).getByRole('button', { name: 'Bread 2' }));
  expect(within(screen.getByRole('region', { name: 'Selected' })).getByRole('heading', { name: 'Bread 2' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Back' }));
  expect(listed('In this list')).toEqual(['Bread 2']);
});

it('hides the map behind the heatmap from the keyboard and goes back to it to pick chats', async () => {
  const { user, show } = await open();
  expect(screen.getByRole('img', { name: /Map of 8 chats/ })).toBeTruthy();
  await show('Heatmap');
  expect(screen.queryByRole('img', { name: /Map of/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Pick chats' }));
  expect(screen.getByRole('img', { name: /Map of 8 chats/ })).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
});

it('shows a timeline, and opens the same type of graph next time', async () => {
  const { show } = await open();
  await show('Timeline');
  expect(screen.getByRole('img', { name: /Timeline of 8 chats/ })).toBeTruthy();
  document.body.innerHTML = '';
  await open();
  expect(screen.getByRole('button', { name: 'Timeline' }).getAttribute('aria-pressed')).toBe('true');
});

it('points out things worth a look and shows the chats behind them', async () => {
  const { user } = await open();
  const finds = screen.getByRole('region', { name: 'Worth a look' });
  await user.click(within(finds).getByRole('button', { name: /1 chat without an answer/ }));
  expect(listed('In this list')).toEqual(['Kafka 0']);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('region', { name: 'In this list' })).toBeNull());
  expect(screen.getByRole('region', { name: 'Worth a look' })).toBeTruthy();
});
