import { fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';
import { complete, modelKey, selectedExtractor } from '../src/data/local-model';
import { createActions } from '../src/data/actions';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem(modelKey);
});
it('drafts from approved decisions without saving over memory or discarding edits', async () => {
  const repo = newRepo();
  const project = await repo.createProject({ name: 'Plan' });
  await repo.createItem({ type: 'decision', content: 'Use Postgres for the event store', origin: 'user', projectId: project.id });
  await repo.createItem({ type: 'decision', content: 'Pending decision', origin: 'extractor', review: 'suggested', projectId: project.id });
  await renderApp(makeBackend(repo), '#/projects/' + project.id + '/memory');
  const button = await screen.findByRole('button', { name: 'Draft memory' });
  fireEvent.click(button);
  const value = (screen.getByLabelText('Project memory') as HTMLTextAreaElement).value;
  expect(value).toContain('Use Postgres');
  expect(value).not.toContain('Pending decision');
  expect(button.hasAttribute('disabled')).toBe(true);
  expect(await repo.memoryRevisions(project.id)).toHaveLength(0);
});
it('shows linked possible conflicts', async () => {
  const repo = newRepo();
  const project = await repo.createProject({ name: 'Plan' });
  for (const db of ['Postgres', 'SQLite'])
    await repo.createItem({ type: 'decision', content: 'Use ' + db + ' for the event store', origin: 'user', projectId: project.id });
  await renderApp(makeBackend(repo), '#/projects/' + project.id + '/decisions');
  expect(await screen.findByText(/Possible conflicts between approved decisions \(1\)/)).toBeTruthy();
});
it('only opens enabled installed sessions and destroys them on failure', async () => {
  const destroy = vi.fn();
  const api = {
    availability: vi.fn(async () => 'available'),
    create: vi.fn(async () => ({
      prompt: async () => {
        throw Error('quota');
      },
      destroy,
    })),
  };
  vi.stubGlobal('LanguageModel', api);
  const request = { system: 'system', user: 'data' };
  await expect(complete(request)).rejects.toThrow(/Enable/);
  localStorage.setItem(modelKey, 'yes');
  await expect(complete(request)).rejects.toThrow(/quota/);
  expect(destroy).toHaveBeenCalledOnce();
  api.availability.mockResolvedValue('downloadable');
  await expect(complete(request)).rejects.toThrow(/Enable/);
  expect(api.create).toHaveBeenCalledOnce();
});
it('isolates malformed model output and queues valid project suggestions once', async () => {
  const repo = newRepo();
  const project = await repo.createProject({ name: 'Plan' });
  const chats = syntheticConversations(2);
  await repo.save(chats);
  const actions = createActions(makeBackend(repo), () => {});
  localStorage.setItem(modelKey, 'yes');
  const prompt = vi
    .fn()
    .mockResolvedValueOnce('invalid')
    .mockResolvedValueOnce(
      JSON.stringify({ items: [{ type: 'decision', title: 'Choice', content: 'Keep a backup of the event store', confidence: 0.9 }] }),
    );
  vi.stubGlobal('LanguageModel', { availability: async () => 'available', create: async () => ({ prompt, destroy: vi.fn() }) });
  expect(await actions.findKnowledge(chats, project.id, selectedExtractor(true))).toMatchObject({ created: 1, failed: 1 });
  expect(await repo.listItems()).toMatchObject([{ review: 'suggested', projectId: project.id, conversationId: chats[1]!.id }]);
});
