import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

describe('Prompts', () => {
  it('starts with an explanation and writes the first prompt', async () => {
    const repo = newRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/prompts');
    expect(await screen.findByText('Keep the prompts you reuse')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Write a prompt' }));
    await user.type(await screen.findByLabelText('Name'), 'Summarise');
    await user.type(screen.getByLabelText('Prompt'), 'Summarise {{{{text}} for {{{{audience}}');
    await user.type(screen.getByLabelText('Tags'), 'writing');
    await user.click(screen.getByRole('button', { name: 'Save prompt' }));
    await waitFor(async () => expect(await repo.listPrompts()).toMatchObject([{ title: 'Summarise', tags: ['writing'] }]));
    await waitFor(() => expect(location.hash).toMatch(/^#\/prompts\/[^/]+$/));
  });

  it('tries a starter before saving, preserves inputs, resets them and duplicates only the template', async () => {
    const repo = newRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/prompts');
    await user.click(await screen.findByRole('button', { name: /Turn notes into actions/ }));
    await user.type(await screen.findByLabelText('notes'), 'First{enter}Second');
    expect(screen.getByLabelText('The finished prompt').textContent).toContain('First\nSecond');
    expect(await repo.listPrompts()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Save prompt' }));
    await screen.findByRole('button', { name: 'Copy prompt' });
    expect((screen.getByLabelText('notes') as HTMLTextAreaElement).value).toBe('First\nSecond');
    await user.click(screen.getByRole('button', { name: 'Clear fields' }));
    expect(screen.getByText(/Not filled in: notes/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect((await screen.findByLabelText('Name') as HTMLInputElement).value).toBe('Copy of Turn notes into actions');
    expect(await repo.listPrompts()).toHaveLength(1);
    expect((await repo.listPrompts())[0]!.body).toContain('{{notes}}');
  });

  it('searches tags and sorts by actual use', async () => {
    const repo = newRepo();
    const a = await repo.createPrompt({ title: 'Alpha', body: 'Hello', tags: ['letters'] });
    const b = await repo.createPrompt({ title: 'Beta', body: 'Hi {{constructor}}' });
    await repo.setPromptFavorite(a.id, true);
    await repo.markPromptUsed(b.id);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/prompts');
    const list = within(await screen.findByRole('region', { name: 'Prompt library' }));
    await user.selectOptions(list.getByLabelText('Sort prompts'), 'used');
    expect(list.getAllByRole('link')[0]!.textContent).toContain('Beta');
    await user.click(list.getAllByRole('link')[0]!);
    expect((await screen.findByLabelText('The finished prompt')).textContent).toBe('Hi {{constructor}}');
    await user.type(list.getByLabelText('Search prompts'), 'letters');
    expect(list.getByRole('link').textContent).toContain('Alpha');
  });

  it('fills placeholders, copies the finished text, and counts the use', async () => {
    const repo = newRepo();
    const p = await repo.createPrompt({ title: 'Email', body: 'Write to {{person}} about {{topic}}' });
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend, `#/prompts/${p.id}`);
    await user.type(await screen.findByLabelText('person'), 'Sam');
    expect(screen.getByText(/Not filled in: topic/)).toBeTruthy();
    await user.type(screen.getByLabelText('topic'), 'launch');
    expect(screen.getByLabelText('The finished prompt').textContent).toBe('Write to Sam about launch');
    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(backend.copies).toEqual(['Write to Sam about launch']));
    await waitFor(async () => expect((await repo.listPrompts())[0]!.usedCount).toBe(1));
  });

  it('keeps edits unsaved until saved, and will not copy a half-edited prompt', async () => {
    const repo = newRepo();
    const p = await repo.createPrompt({ title: 'One', body: 'Hello' });
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), `#/prompts/${p.id}`);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const body = await screen.findByLabelText('Prompt');
    await user.type(body, ' there');
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () => expect((await repo.listPrompts())[0]!.body).toBe('Hello there'));
  });

  it('searches, filters by tag and star, and deletes', async () => {
    const repo = newRepo();
    const a = await repo.createPrompt({ title: 'Alpha review', body: 'Review code', tags: ['code'] });
    await repo.createPrompt({ title: 'Beta trip', body: 'Plan a trip', tags: ['travel'] });
    await repo.setPromptFavorite(a.id, true);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/prompts');
    const list = await screen.findByRole('region', { name: 'Prompt library' });
    expect(within(list).getAllByRole('link').map((l) => l.textContent)).toEqual([expect.stringContaining('Alpha review'), expect.stringContaining('Beta trip')]);
    await user.type(within(list).getByLabelText('Search prompts'), 'trip');
    expect(within(list).getAllByRole('link')).toHaveLength(1);
    await user.clear(within(list).getByLabelText('Search prompts'));
    await user.selectOptions(within(list).getByLabelText('Tag'), 'code');
    expect(within(list).getAllByRole('link')).toHaveLength(1);
    await user.selectOptions(within(list).getByLabelText('Tag'), '');
    await user.click(within(list).getByRole('checkbox', { name: 'Starred' }));
    expect(within(list).getByRole('link', { name: /Alpha review/ })).toBeTruthy();

    await user.click(within(list).getByRole('link', { name: /Alpha review/ }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(async () => expect((await repo.listPrompts()).map((p) => p.title)).toEqual(['Beta trip']));
  });

  it('saves one of your messages in a conversation as a prompt, with a link back', async () => {
    const repo = newRepo();
    const seeded = await seedFixtures(repo);
    const c = seeded.find((x) => x.messages.some((m) => m.role === 'user'))!;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), `#/conversations/${encodeURIComponent(c.id)}`);
    await user.click((await screen.findAllByRole('button', { name: 'Save as a prompt' }))[0]!);
    await waitFor(async () => {
      const [p] = await repo.listPrompts();
      expect(p!.source!.conversationId).toBe(c.id);
      expect(p!.body).toBe(c.messages.find((m) => m.role === 'user')!.content);
    });
    await go('#/prompts');
    expect(await screen.findByRole('link', { name: /Not used yet/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: /Not used yet/ }));
    expect(await screen.findByText('Saved from a conversation')).toBeTruthy();
  });
});
