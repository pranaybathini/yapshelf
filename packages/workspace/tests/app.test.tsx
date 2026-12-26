import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { go, makeBackend, newRepo, renderApp, seedFixtures, vi } from './helpers';

const rustTitle = 'Rust borrow checker help';

async function openConversation(title: string) {
  const list = await screen.findByRole('listbox', { name: 'Conversations' });
  fireEvent.click(within(list).getByText(title));
  return screen.findByRole('heading', { level: 1, name: title });
}

describe('WorkspaceApp navigation', () => {
  it('shows words and estimated tokens for prompts and answers in both reading modes', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    await renderApp(makeBackend(repo), '#/conversations');
    await openConversation(rustTitle);
    for (const mode of ['Conversation', 'Clean']) {
      fireEvent.click(screen.getByRole('button', { name: mode }));
      for (const role of ['user', 'assistant']) {
        const messages = document.querySelectorAll('.ys-message--' + role);
        expect(messages.length).toBeGreaterThan(0);
        for (const message of messages)
          expect(message.querySelector('.ys-message__stats')?.textContent).toMatch(/\d+ words? · ≈ \d+ tokens?/);
      }
    }
  });

  it('moves between sections from the sidebar and with the search shortcut', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo));
    const nav = screen.getByRole('navigation', { name: 'Workspace' });
    expect(within(nav).getByRole('link', { name: /Home/ }).getAttribute('aria-current')).toBe('page');

    await user.click(within(nav).getByRole('link', { name: /Library/ }));
    await waitFor(() => expect(location.hash).toBe('#/conversations'));
    expect(await screen.findByRole('listbox', { name: 'Conversations' })).toBeTruthy();

    await user.click(within(nav).getByRole('link', { name: /Projects/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Projects' })).toBeTruthy();

    await user.click(within(nav).getByRole('link', { name: /Settings/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();

    await user.keyboard('/');
    const search = await screen.findByRole('searchbox', { name: 'Search' }).catch(() => screen.findByLabelText('Search'));
    await waitFor(() => expect(document.activeElement).toBe(search));
    await user.type(search, 'borrow');
    expect(await screen.findByRole('link', { name: new RegExp(rustTitle) })).toBeTruthy();

    await go('#/nowhere');
    expect(await screen.findByRole('heading', { name: 'Nothing here' })).toBeTruthy();
  });
});

describe('projects', () => {
  it('creates a project from a conversation and assigns it', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openConversation(rustTitle);

    await user.click(screen.getByRole('button', { name: 'Projects' }));
    await user.click(await screen.findByRole('menuitem', { name: /New project/ }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Learning Rust');
    await user.type(within(dialog).getByLabelText(/Description/), 'Ownership notes');
    await user.click(within(dialog).getByRole('button', { name: /Create/ }));

    await waitFor(async () => {
      const [project] = await repo.listProjects();
      expect(project?.name).toBe('Learning Rust');
      expect(await repo.conversationIdsFor(project!.id)).toHaveLength(1);
    });
    await user.click(screen.getByRole('button', { name: 'Projects' }));
    const item = await screen.findByRole('menuitemcheckbox', { name: 'Learning Rust' });
    expect(item.getAttribute('aria-checked')).toBe('true');
    await user.click(item);
    await waitFor(async () => {
      const [project] = await repo.listProjects();
      expect(await repo.conversationIdsFor(project!.id)).toHaveLength(0);
    });
  });
});

describe('highlights', () => {
  it('saves a highlight from a text selection and shows it inline', async () => {
    const repo = newRepo();
    const conversations = await seedFixtures(repo);
    const rust = conversations.find((c) => c.title === rustTitle)!;
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openConversation(rustTitle);

    const target = rust.messages.find((m) => m.content.includes('ownership moved'))!;
    const section = document.querySelector<HTMLElement>(`[data-message-id="${target.id}"]`)!;
    const textNode = [...section.querySelectorAll('p')].find((p) => p.textContent?.includes('ownership moved'))!.firstChild!;
    const spy = vi.spyOn(window, 'getSelection').mockReturnValue({
      anchorNode: textNode,
      focusNode: textNode,
      isCollapsed: false,
      rangeCount: 1,
      toString: () => 'ownership moved',
      getRangeAt: () => ({ getBoundingClientRect: () => new DOMRect(10, 100, 80, 16) }),
    } as unknown as Selection);
    fireEvent.mouseUp(section);
    await user.click(await screen.findByRole('button', { name: 'Highlight' }));
    spy.mockRestore();

    const dialog = await screen.findByRole('dialog', { name: 'Highlight passage' });
    expect(within(dialog).getByText('ownership moved')).toBeTruthy();
    await user.click(within(dialog).getByRole('radio', { name: /Decision/ }));
    await user.type(within(dialog).getByLabelText(/Comment/), 'Remember this');
    await user.click(within(dialog).getByRole('button', { name: 'Save highlight' }));

    await waitFor(async () => {
      const items = await repo.listItems();
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ type: 'decision', conversationId: rust.id, anchor: { messageId: target.id } });
    });
    const mark = await screen.findByRole('button', { name: /Decision.*ownership moved|ownership moved/ }, { timeout: 3000 });
    expect(mark.tagName).toBe('MARK');
  });

  it('highlights a whole message from its button and lists unavailable anchors', async () => {
    const repo = newRepo();
    const conversations = await seedFixtures(repo);
    const rust = conversations.find((c) => c.title === rustTitle)!;
    const lost = await repo.highlight({ conversationId: rust.id, messageId: rust.messages[0]!.id, type: 'note', passage: rust.messages[0]!.content.slice(0, 8) });
    // Simulate a later re-save that changed the source text under this highlight.
    await repo.database.items.update(lost.item.id, { anchor: { ...lost.item.anchor!, sourceStatus: 'unavailable' } });
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/conversations');
    await openConversation(rustTitle);

    expect(screen.getByRole('tab', {name: /Contents/}).getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getByRole('tab', { name: /Highlights/ }));
    expect(await screen.findByRole('heading', { name: /Source text changed/ })).toBeTruthy();
    const [first] = screen.getAllByRole('button', { name: 'Highlight this message or the selected text' });
    await user.click(first!);
    const dialog = await screen.findByRole('dialog', { name: 'Highlight message' });
    await user.click(within(dialog).getByRole('button', { name: 'Save highlight' }));
    await waitFor(async () => expect(await repo.listItems()).toHaveLength(2));
  });
});

describe('knowledge review', () => {
  it('approves and rejects single items and approves in bulk', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    for (const title of ['Use Postgres', 'Try Redis', 'Ship Friday', 'Add tracing']) {
      await repo.createItem({ type: 'idea', title, content: title, origin: 'extractor' });
    }
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/knowledge/review');
    const nav = screen.getByRole('navigation', { name: 'Workspace' });
    expect(within(nav).getByRole('link', { name: /Knowledge/ }).textContent).toContain('4');

    const queue = await screen.findByRole('list', { name: 'Waiting for review' });
    await user.click(within(queue).getByRole('button', { name: 'Approve “Use Postgres”' }));
    await user.click(within(queue).getByRole('button', { name: 'Reject “Try Redis”' }));
    await waitFor(async () => {
      const items = await repo.listItems({ includeSuperseded: true });
      const byTitle = Object.fromEntries(items.map((i) => [i.title, i.review]));
      expect(byTitle).toMatchObject({ 'Use Postgres': 'approved', 'Try Redis': 'rejected', 'Ship Friday': 'suggested' });
    });
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Waiting for review' })).queryByText('Use Postgres')).toBeNull());

    await user.click(screen.getByRole('checkbox', { name: 'Select all shown' }));
    await user.click(screen.getByRole('button', { name: 'Approve selected' }));
    await waitFor(async () => {
      const items = await repo.listItems({ includeSuperseded: true });
      expect(items.filter((i) => i.review === 'suggested')).toHaveLength(0);
    });
    expect(await screen.findByText(/Nothing waiting|nothing to review/i)).toBeTruthy();
  });
});

describe('where an item came from', () => {
  it('says You for what a person wrote and names the maker of the rest', async () => {
    const repo = newRepo();
    const mine = await repo.createItem({ type: 'decision', title: 'Fly with TAP', content: 'Fly with TAP', origin: 'user' });
    const { unmount } = await renderApp(makeBackend(repo), `#/knowledge/${mine.item.id}`);
    expect((await screen.findByText('Made by')).nextElementSibling?.textContent).toBe('You');
    unmount();

    const found = await repo.createItem({
      type: 'idea',
      title: 'Try Redis',
      content: 'Try Redis',
      origin: 'extractor',
      extractor: { kind: 'rules', name: 'rules', version: '3' },
    });
    await renderApp(makeBackend(repo), `#/knowledge/${found.item.id}`);
    expect((await screen.findByText('Made by')).nextElementSibling?.textContent).toBe('rules 3 (rules)');
  });
});

describe('project pages', () => {
  async function projectWithDecision() {
    const repo = newRepo();
    await seedFixtures(repo);
    const project = await repo.createProject({ name: 'Trip', description: 'Lisbon in May' });
    await repo.createItem({ type: 'decision', title: 'Fly with TAP', content: 'Fly with TAP', origin: 'user', projectId: project.id });
    return { repo, project };
  }

  it('records a replacement decision and keeps the old one in history', async () => {
    const { repo, project } = await projectWithDecision();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), `#/projects/${project.id}/decisions`);
    await user.click(await screen.findByRole('button', { name: /Mark as replaced/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Mark as replaced' });
    await user.selectOptions(within(dialog).getByLabelText('Replaced by'), '__new');
    await user.type(within(dialog).getByLabelText('New decision'), 'Take the night train');
    await user.click(within(dialog).getByRole('button', { name: 'Record replacement' }));

    await waitFor(async () => {
      const items = await repo.listItems({ includeSuperseded: true });
      const old = items.find((i) => i.title === 'Fly with TAP')!;
      const current = items.find((i) => i.content === 'Take the night train')!;
      expect(old.supersededBy).toBe(current.id);
      expect(current.supersedes).toBe(old.id);
    });
    expect(await screen.findByText(/Take the night train/, { selector: 'h3, h3 *, a, p' })).toBeTruthy();
    expect(screen.getByText('Fly with TAP')).toBeTruthy();
  });

  it('saves memory revisions and restores an earlier one', async () => {
    const { repo, project } = await projectWithDecision();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), `#/projects/${project.id}/memory`);
    const editor = await screen.findByLabelText('Project memory');
    await user.type(editor, 'Budget is 900 EUR.');
    await user.type(screen.getByLabelText(/What changed/), 'First draft');
    await user.click(screen.getByRole('button', { name: 'Save memory' }));
    await waitFor(async () => expect((await repo.memoryRevisions(project.id)).length).toBe(1));

    await user.clear(await screen.findByLabelText('Project memory'));
    await user.type(screen.getByLabelText('Project memory'), 'Budget is 1200 EUR.');
    await user.click(screen.getByRole('button', { name: 'Save memory' }));
    await waitFor(async () => expect((await repo.memoryRevisions(project.id)).length).toBe(2));

    const history = screen.getByRole('heading', { name: /History/ }).closest('section')!;
    await waitFor(() => expect(within(history).getAllByRole('button', { name: 'Restore' })).toHaveLength(1));
    await user.click(within(history).getByRole('button', { name: 'Restore' }));
    await waitFor(async () => {
      const p = (await repo.listProjects()).find((x) => x.id === project.id)!;
      expect(p.memory).toBe('Budget is 900 EUR.');
      expect((await repo.memoryRevisions(project.id)).length).toBe(3);
    });
    await waitFor(() => expect((screen.getByLabelText('Project memory') as HTMLTextAreaElement).value).toBe('Budget is 900 EUR.'));
  });

  it('deletes a project but keeps its knowledge by default', async () => {
    const { repo, project } = await projectWithDecision();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), `#/projects/${project.id}`);
    await user.click(await screen.findByRole('button', { name: 'More project actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    const dialog = await screen.findByRole('dialog');
    const keep = within(dialog).getByRole('checkbox', { name: 'Also delete the project’s knowledge' }) as HTMLInputElement;
    expect(keep.checked).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Delete project' }));
    await waitFor(async () => expect(await repo.listProjects({ includeArchived: true })).toHaveLength(0));
    expect(await repo.listItems({ includeSuperseded: true })).toHaveLength(1);
    await waitFor(() => expect(location.hash).toBe('#/projects'));
  });
});

describe('conversations', () => {
  it('asks before deleting a conversation, and cancel keeps it', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const backend = makeBackend(repo);
    const user = userEvent.setup();
    await renderApp(backend, '#/conversations');
    await openConversation(rustTitle);

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Copy as Markdown' }));
    await waitFor(() => expect(backend.copies[0]).toContain(`# ${rustTitle}`));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Export Markdown file' }));
    await waitFor(() => expect(backend.downloads[0]?.fileName).toMatch(/\.md$/));

    const before = (await repo.all()).length;
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    let dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect((await repo.all()).length).toBe(before);

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    await user.click(within(dialog).getByRole('button', { name: 'Delete conversation' }));
    await waitFor(async () => expect((await repo.all()).length).toBe(before - 1));
  });
});

describe('settings', () => {
  it('imports a backup and reports counts, including invalid rows', async () => {
    const source = newRepo();
    const conversations = await seedFixtures(source);
    const project = await source.createProject({ name: 'Imported project' });
    await source.assign(project.id, [conversations[0]!.id]);
    await source.createItem({ type: 'note', title: 'Imported note', content: 'n', origin: 'user', projectId: project.id });
    const { makeBackup } = await import('@yapshelf/core/import/files');
    const backup = makeBackup(await source.snapshot());
    const json = JSON.stringify({ ...backup, conversations: [...backup.conversations, { id: 'not-a-conversation' }] });

    const repo = newRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/settings');
    const input = document.getElementById('ys-import-file') as HTMLInputElement;
    await user.upload(input, new File([json], 'yapshelf-backup.json', { type: 'application/json' }));

    const result = await screen.findByText(/Imported yapshelf-backup\.json/);
    const box = result.closest('[role="status"]') ?? result.parentElement!;
    expect(box.textContent).toContain(`${conversations.length} new conversations`);
    expect(box.textContent).toContain('1 project and 1 item');
    expect(box.textContent).toMatch(/1 row was invalid/);
    expect(await repo.all()).toHaveLength(conversations.length);
  });

  it('clears the library only after the confirmation text is typed', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/settings');
    await user.click(screen.getByRole('button', { name: /Clear library/ }));
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    const confirm = within(dialog).getByRole('button', { name: 'Clear library' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.type(within(dialog).getByRole('textbox'), 'delete my library');
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    await waitFor(async () => expect(await repo.all()).toHaveLength(0));
  });
});
