import { Repository, YapShelfDB } from '../../src/db';
import { matchProject, suggestProjects, fileProjects } from '../../src/organize';
import { parseChatGptExport } from '../../src/import/chatgpt';
import { chatgptExport } from '../fixtures/data';
it('auto-files strong matches, leaves ties alone and protects existing memberships', async () => {
  const repo = new Repository(new YapShelfDB(crypto.randomUUID()));
  const chat = { ...parseChatGptExport(chatgptExport, 1).conversations[0]!, title: 'Alpine trail planning' };
  await repo.save([chat]);
  const p = await repo.createProject({ name: 'Alpine trail' });
  expect(matchProject(chat, [p])?.id).toBe(p.id);
  expect(matchProject(chat, [p, { ...p, id: 'other' }])).toBeUndefined();
  const groups = suggestProjects(await repo.snapshot());
  expect(groups).toEqual([{ name: p.name, projectId: p.id, ids: [chat.id] }]);
  expect(await fileProjects(repo, groups)).toBe(1);
  expect(await fileProjects(repo, [{ name: 'Other', ids: [chat.id] }])).toBe(0);
  expect(await repo.projectIdsFor(chat.id)).toEqual([p.id]);
  expect(suggestProjects(await repo.snapshot())).toEqual([]);
});
