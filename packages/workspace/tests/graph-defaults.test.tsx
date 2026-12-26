import { fireEvent, screen, within } from '@testing-library/react';
import { it, expect } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

it('weights terms by distinct chats and links to search', async () => {
  const repo = newRepo();
  const chats = syntheticConversations(3);
  chats.forEach((c, i) => {
    c.messages = [{ id: 'q', role: 'user', content: 'orchard ' + (i < 2 ? 'citrus citrus' : 'apricot') }];
  });
  await repo.save(chats);
  await renderApp(makeBackend(repo), '#/insights');
  const cloud = within(await screen.findByRole('list', { name: 'Words by number of conversations' }));
  const orchard = cloud.getByRole('link', { name: 'orchard, 3 conversations' });
  const citrus = cloud.getByRole('link', { name: 'citrus, 2 conversations' });
  expect(parseFloat(orchard.style.fontSize)).toBeGreaterThan(parseFloat(citrus.style.fontSize));
  expect(orchard.getAttribute('href')).toContain('orchard');
  expect(cloud.queryByText('apricot')).toBeNull();
});

it('groups even small libraries by provider and keeps every chat accessible', async () => {
  const repo = newRepo();
  const chats = syntheticConversations(30);
  chats[0] = { ...chats[0]!, provider: 'gemini', id: 'gemini:synthetic-0' };
  await repo.save(chats);
  await renderApp(makeBackend(repo), '#/graph');
  const toggle = await screen.findByRole('button', { name: 'By provider' });
  fireEvent.click(toggle);
  const providers = within(screen.getByRole('region', { name: 'Providers' }));
  expect(providers.getAllByRole('button')).toHaveLength(2);
  fireEvent.click(providers.getByRole('button', { name: /Claude/ }));
  expect(within(screen.getByRole('region', { name: 'In this provider' })).getAllByRole('listitem')).toHaveLength(29);
  fireEvent.click(toggle);
  expect(screen.getByRole('heading', { name: 'Topics' })).toBeTruthy();
});
