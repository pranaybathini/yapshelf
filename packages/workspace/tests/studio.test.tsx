import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';
import { href } from '../src/router';
const button = (name: string) => screen.findByRole('button', { name });
it('branches at the selected message, reopens it and compares two answers', async () => {
  const repo = newRepo();
  const [c] = await seedFixtures(repo);
  const backend = makeBackend(repo);
  const user = userEvent.setup();
  await renderApp(backend, href({ name: 'conversations', id: c!.id }));
  await user.click((await screen.findAllByRole('button', { name: 'Branch from here' }))[0]!);
  await user.type(await screen.findByLabelText('Branch name'), 'Another path');
  await user.type(screen.getByLabelText('Turn 1'), 'What if?');
  await user.click(await button('Save branch'));
  await user.click(await screen.findByRole('link', { name: /Another path/ }));
  await user.click(await button('Copy full branch'));
  expect(backend.copies[0]).toContain(c!.messages[0]!.content);
  expect(backend.copies[0]).not.toContain(c!.messages[1]!.content);
  expect(backend.copies[0]).toContain('What if?');
  await go('#/studio/compare');
  expect(((await screen.findByLabelText('Left conversation')) as HTMLSelectElement).value).not.toBe(
    (screen.getByLabelText('Right conversation') as HTMLSelectElement).value,
  );
  expect(screen.getAllByText('Open source')).toHaveLength(2);
});
it('restores a version into the editor, keeps newer versions and runs a collection in order', async () => {
  const repo = newRepo();
  const p = await repo.createPrompt({ title: 'Outline', body: 'Outline {{topic}}' });
  const b = await repo.createPrompt({ title: 'Refine', body: 'Refine {{topic}}' });
  await repo.updatePrompt(p.id, { body: 'Different' });
  const user = userEvent.setup();
  const backend = makeBackend(repo);
  await renderApp(backend, '#/prompts/' + p.id);
  await user.click(await button('History'));
  await user.click(await button('Restore in editor'));
  await user.click(await button('Save changes'));
  await waitFor(async () => expect(await repo.database.promptHistory.count()).toBe(2));
  await go('#/studio/collections');
  await user.type(await screen.findByLabelText('Collection name'), 'Draft');
  for (const id of [p.id, b.id]) {
    await user.selectOptions(screen.getByLabelText('Choose prompt'), id);
    await user.click(await button('Add step'));
  }
  await user.click(await button('Save collection'));
  await user.click(await screen.findByRole('link', { name: 'Draft (2)' }));
  await user.type(await screen.findByLabelText('topic'), 'skiing');
  await user.click(await button('Next step'));
  await user.click(await button('Copy step'));
  await waitFor(() => expect(backend.copies).toEqual(['Refine skiing']));
});
it('combines prompts, knowledge and chats and finds the same prompt in duplicates and timeline', async () => {
  const repo = newRepo();
  const [c] = await seedFixtures(repo);
  const prompt = await repo.createPrompt({ title: 'Original', body: 'Be direct' });
  await repo.createPrompt({ title: 'Another', body: 'Be direct' });
  await repo.createItem({ title: 'A choice', type: 'decision', review: 'approved', content: 'Go ahead' });
  const user = userEvent.setup();
  const backend = makeBackend(repo);
  await renderApp(backend, '#/studio/duplicates');
  expect(await screen.findByText(/100% text overlap · prompts/)).toBeTruthy();
  await go('#/studio/timeline');
  expect(await screen.findByText('A choice')).toBeTruthy();
  await user.click(await button('Brief (0)'));
  const brief = within(screen.getByRole('dialog'));
  await user.selectOptions(brief.getByLabelText('Add conversation'), c!.id);
  await user.selectOptions(brief.getByLabelText('Prompt template'), prompt.id);
  await user.selectOptions(brief.getByLabelText('Add highlight or decision'), 'A choice');
  await user.click(brief.getByRole('button', { name: 'Remove A choice' }));
  expect(brief.queryByRole('list', { name: 'Selected highlights and decisions' })).toBeNull();
  await user.selectOptions(brief.getByLabelText('Add highlight or decision'), 'A choice');
  await user.click(brief.getByText('Copy brief'));
  for (const part of ['Be direct', 'Go ahead', c!.messages[0]!.content]) expect(backend.copies[0]).toContain(part);
});
