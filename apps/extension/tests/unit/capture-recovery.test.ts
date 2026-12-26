// @vitest-environment happy-dom
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { receive, resolveRecovery } from '@yapshelf/core/recovery';
import { capture } from '../../src/adapters/capture';

it('recovers a malformed table on review without losing its highlight, note or project', async () => {
  document.body.innerHTML = `<main>
    <div data-message-author-role="user" data-message-id="q">Compare</div>
    <div data-message-author-role="assistant" data-message-id="a">
      <div class="markdown"><p>Results</p></div>
      <table><thead><tr><th><p>Name</p></th></tr></thead><tbody><tr><td><p>Alpha</p></td></tr></tbody></table>
    </div>
  </main>`;
  const { conversation } = await capture({
    document, url: new URL('https://chatgpt.com/c/test-table'), now: () => 1, fetch,
  });
  const before = structuredClone(conversation);
  before.messages[1]!.content = 'Results\n\n| \nName\n\n |\n| --- |\n| \nAlpha\n\n |';
  const repo = new Repository(new YapShelfDB(crypto.randomUUID()));
  await receive(repo, [before]);
  const project = await repo.createProject({ name: 'Research' });
  const conversationId = before.id;
  await repo.assign(project.id, [conversationId]);
  const mark = await repo.highlight({ conversationId, messageId: 'a', passage: 'Alpha', type: 'idea' });
  const note = await repo.createItem({ conversationId, type: 'note', content: 'Check the numbers' });

  expect(conversation.messages[1]!.content).toContain('| Name |\n| --- |\n| Alpha |');
  expect((await receive(repo, [conversation])).review).toBe(1);
  expect(await repo.get(conversationId)).toEqual(before);
  const pending = await repo.database.recovery.get(conversationId);
  await resolveRecovery(repo, pending!, 'apply', before);
  expect(await repo.get(conversationId)).toEqual(conversation);
  expect(await repo.projectIdsFor(conversationId)).toEqual([project.id]);
  expect(await repo.getItem(mark.item.id)).toMatchObject({ anchor: { messageId: 'a', quote: 'Alpha', sourceStatus: 'ok' } });
  expect(await repo.getItem(note.item.id)).toEqual(note.item);
  await repo.database.delete();
});
