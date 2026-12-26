import { it, expect } from 'vitest';
import { pairSession } from '../src/sync/paired';
import { pickedFolder } from './fake-folder';
import { newRepo, syntheticConversations } from './helpers';

it('pairs two workspaces, takes safety copies, refuses the same place twice and stops cleanly', async () => {
  const { dir, files } = pickedFolder();
  const [a, b] = [newRepo(), newRepo()];
  const chats = syntheticConversations(2);
  await a.save([chats[0]!]);
  await b.save([chats[1]!]);
  const pass = 'synthetic test phrase';
  const left = pairSession(a, dir, 'A', pass);
  await left.run();
  localStorage.clear();
  await expect(pairSession(b, dir, 'A', pass).run()).rejects.toThrow(/Another computer/);
  const right = pairSession(b, dir, 'B', pass);
  await right.run();
  await left.run();
  expect((await a.snapshot()).conversations).toHaveLength(2);
  expect((await b.snapshot()).conversations).toHaveLength(2);
  expect([...files.keys()].filter((n) => n.startsWith('backup-'))).toHaveLength(2);
  left.stop();
  expect(await left.run()).toBeUndefined();
});
it('makes just one daily backup on repeated ticks', async () => {
  const { dir, files } = pickedFolder();
  const session = pairSession(newRepo(), dir, 'daily', 'synthetic test phrase');
  await session.run();
  await session.run();
  expect(files.size).toBe(1);
});
