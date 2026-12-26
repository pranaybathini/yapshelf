import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { importFromBytes } from '@yapshelf/core/import/files';
import type { Conversation } from '@yapshelf/core/schema';
import { describe, expect, it } from 'vitest';
import { LAST_BACKUP_KEY } from '../src/data/actions';
import { conversationDates } from '../src/format';
import { makeBackend, newRepo, renderApp, seedFixtures, vi } from './helpers';

/** The optional backend members hosts use: off-thread import, backup bookkeeping and live-site links. */

function withMessages(conversations: Conversation[]): Conversation {
  const c = conversations.find((x) => x.kind === 'conversation' && x.url && x.messages.length > 1);
  if (!c) throw new Error('fixture without a linked conversation');
  return c;
}

describe('setting up the MCP server from the Connections page', () => {
  it('copies each setup command whole', async () => {
    const user = userEvent.setup();
    const backend = makeBackend(newRepo());
    await renderApp(backend, '#/connections');
    const buttons = await screen.findAllByRole('button', { name: /^Copy the .* command$/ });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) await user.click(button);
    await waitFor(() => expect(backend.copies).toHaveLength(2));
    expect(backend.copies[0]).toBe('claude mcp add yapshelf -- node "/full/path/to/your folder/yapshelf-mcp.mjs" --library "/full/path/to/your folder"');
    expect(backend.copies[1]).toBe(backend.copies[0]!.replace(/^claude/, 'codex'));
  });

  it('sends you to the page with the connector, and names nothing that is not there yet', async () => {
    await renderApp(makeBackend(newRepo()), '#/connections');
    expect((await screen.findByRole('link', { name: 'Get the connector' })).getAttribute('href')).toBe('https://yapshelf.pranaybathini.com/docs/mcp/');
    expect(screen.getByRole('main').textContent).not.toMatch(/npx|npm/);
  });
});

describe('an empty library', () => {
  it('keeps the recovery window open while the first chat arrives', async () => {
    const user = userEvent.setup();
    await renderApp(makeBackend(newRepo()), '#/conversations');
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: 'Recovery' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add excerpt' }));
    await user.type(within(dialog).getByLabelText('Markdown'), 'Cumulus');
    await user.click(within(dialog).getByRole('button', { name: 'Save locally' }));
    await screen.findByText('1 conversation');
    expect(within(await screen.findByRole('dialog')).getByText(/Saved excerpt/)).toBeTruthy();
  });
});

describe('host hooks', () => {
  it('parses imports through the host when it offers a parser', async () => {
    const repo = newRepo();
    const parseImport = vi.fn(async (bytes: Uint8Array, fileName: string) => importFromBytes(bytes, fileName));
    const user = userEvent.setup();
    await renderApp(makeBackend(repo, { parseImport }), '#/settings');
    const source = newRepo();
    const conversations = await seedFixtures(source);
    const { makeBackup } = await import('@yapshelf/core/import/files');
    const json = JSON.stringify(makeBackup(await source.snapshot()));
    // The hidden input has a name and stays out of the tab order; the visible button opens it.
    const input = screen.getByLabelText('Choose a file to import') as HTMLInputElement;
    expect(input.tabIndex).toBe(-1);
    await user.upload(input, new File([json], 'backup.json'));
    await screen.findByText(/Imported backup\.json/);
    expect(parseImport).toHaveBeenCalledTimes(1);
    expect(parseImport.mock.calls[0]![1]).toBe('backup.json');
    expect(await repo.all()).toHaveLength(conversations.length);
  });

  it('says so when a file has no readable conversations, instead of reporting an empty import', async () => {
    const repo = newRepo();
    const user = userEvent.setup();
    const parseImport = vi.fn(async () => ({ kind: 'chatgpt' as const, conversations: [], skipped: 3 }));
    await renderApp(makeBackend(repo, { parseImport }), '#/settings');
    const input = document.getElementById('ys-import-file') as HTMLInputElement;
    await user.upload(input, new File(['[{}]'], 'conversations.json'));
    expect(await screen.findByText('None of the 3 conversations in that file could be read.')).toBeTruthy();
    expect(screen.queryByText(/Imported conversations\.json/)).toBeNull();
  });

  it('reports core’s message for a file that is not an export', async () => {
    const repo = newRepo();
    const user = userEvent.setup();
    await renderApp(makeBackend(repo), '#/settings');
    await user.upload(document.getElementById('ys-import-file') as HTMLInputElement, new File(['[]'], 'conversations.json'));
    expect(await screen.findByText('That export has no conversations in it.')).toBeTruthy();
  });

  it('tells the host about every backup and remembers it for the Home page', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const onBackup = vi.fn();
    const backend = makeBackend(repo, { onBackup });
    const user = userEvent.setup();
    await renderApp(backend, '#/settings');
    await user.click(screen.getByRole('button', { name: /Export backup/ }));
    await waitFor(() => expect(onBackup).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: /Export everything/ }));
    await waitFor(() => expect(onBackup).toHaveBeenCalledTimes(2));
    const at = onBackup.mock.calls[1]![0] as number;
    expect(Number(localStorage.getItem(LAST_BACKUP_KEY))).toBe(at);
    expect(backend.downloads.map((d) => d.mime)).toEqual(['application/json', 'application/zip']);
  });

  it('a host that fails to record a backup does not turn it into an error', async () => {
    const repo = newRepo();
    await seedFixtures(repo);
    const backend = makeBackend(repo, {
      onBackup: () => {
        throw new Error('storage gone');
      },
    });
    const user = userEvent.setup();
    await renderApp(backend, '#/settings');
    await user.click(screen.getByRole('button', { name: /Export backup/ }));
    expect(await screen.findByText('Backup saved')).toBeTruthy();
  });

  it('offers "Open on" a provider at a highlighted message only when the host can link to it', async () => {
    const repo = newRepo();
    const c = withMessages(await seedFixtures(repo));
    const message = c.messages[1]!;
    await repo.highlight({ conversationId: c.id, messageId: message.id, type: 'decision' });
    const liveMessageUrl = vi.fn((conv: Conversation, messageId: string) => `${conv.url}#yapshelf-msg=${messageId}`);
    const backend = makeBackend(repo, { platform: 'extension', liveMessageUrl });
    const user = userEvent.setup();
    const { unmount } = await renderApp(backend, `#/conversations/${encodeURIComponent(c.id)}`);
    const aside = await screen.findByRole('complementary', { name: 'Conversation panel' });
    await userEvent.setup().click(within(aside).getByRole('tab', { name: /Highlights/ }));
    const open = await within(aside).findByRole('button', { name: /^Open on / });
    await user.click(open);
    expect(backend.opened).toEqual([`${c.url}#yapshelf-msg=${message.id}`]);
    unmount();

    // The web app cannot: no button.
    await renderApp(makeBackend(repo), `#/conversations/${encodeURIComponent(c.id)}`);
    const webAside = await screen.findByRole('complementary', { name: 'Conversation panel' });
    await userEvent.setup().click(within(webAside).getByRole('tab', { name: /Highlights/ }));
    await within(webAside).findByRole('button', { name: 'Show in conversation' });
    expect(within(webAside).queryByRole('button', { name: /^Open on / })).toBeNull();
  });

  it('scrolls to and focuses the message named in the route', async () => {
    const repo = newRepo();
    const c = withMessages(await seedFixtures(repo));
    const target = c.messages[c.messages.length - 1]!;
    await renderApp(makeBackend(repo), `#/conversations/${encodeURIComponent(c.id)}?m=${encodeURIComponent(target.id)}`);
    await waitFor(() => {
      const el = document.querySelector(`[data-message-id="${CSS.escape(target.id)}"]`);
      expect(el).not.toBeNull();
      expect(document.activeElement).toBe(el);
      expect(el!.classList.contains('is-targeted')).toBe(true);
    });
  });

  it('explains where folder sync works when the host cannot offer it', async () => {
    await renderApp(makeBackend(newRepo()), '#/connections');
    const panel = (await screen.findByRole('heading', { name: 'Backup folder' })).closest('section')!;
    expect(panel.textContent).toMatch(/Chrome, Edge or another Chromium browser or the YapShelf\s+extension/);
    expect(within(panel as HTMLElement).queryByRole('button', { name: 'Choose a folder' })).toBeNull();
  });

  it('shows when and how a conversation was saved, each answer’s model, and review state of its items', async () => {
    const repo = newRepo();
    const c = withMessages(await seedFixtures(repo));
    const withModel = { ...c, messages: c.messages.map((m, i) => (i === 1 ? { ...m, model: 'test-model-1' } : m)), savedAt: c.savedAt + 1 };
    await repo.save([withModel]);
    const item = await repo.highlight({ conversationId: c.id, messageId: c.messages[1]!.id, type: 'idea' });
    await repo.updateItem(item.item.id, { review: 'suggested' });
    await renderApp(makeBackend(repo), `#/conversations/${encodeURIComponent(c.id)}`);
    const article = await screen.findByRole('article');
    expect(article.textContent).toContain(conversationDates(withModel));
    expect(article.textContent).toMatch(/from an export file/);
    expect(within(article).getByText('test-model-1')).toBeTruthy();
    const aside = await screen.findByRole('complementary', { name: 'Conversation panel' });
    await userEvent.setup().click(within(aside).getByRole('tab', { name: /Highlights/ }));
    expect(within(aside).getByText('Waiting for review')).toBeTruthy();
  });

  it('describes capture dates in one sentence', () => {
    const base = { savedAt: Date.UTC(2026, 0, 3), capturedVia: 'page-data' as const };
    expect(conversationDates(base)).toMatch(/^Saved .+ from the open chat\.$/);
    expect(conversationDates({ ...base, createdAt: Date.UTC(2026, 0, 1), updatedAt: Date.UTC(2026, 0, 2) })).toMatch(
      /^Started .+, updated .+\. Saved .+ from the open chat\.$/,
    );
    expect(conversationDates({ ...base, updatedAt: Date.UTC(2026, 0, 2) })).toMatch(/^Updated .+\. Saved /);
  });
});
