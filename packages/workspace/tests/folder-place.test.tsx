import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { cleanPath, quoted } from '../src/data/folder-path';
import { browserFolderWindow, FolderSync } from '../src/sync/folder';
import { memorySyncStore } from '../src/sync/store';
import { domError, FakeDir } from './fake-folder';
import { fakeFolderSync, go, makeBackend, newRepo, renderApp, syntheticConversations } from './helpers';

describe('showing the backup folder', () => {
  it('opens the window of the system in the folder, and closing it is fine', async () => {
    const dir = new FakeDir('Shelf');
    const showDirectory = vi.fn(async () => {
      throw domError('AbortError');
    });
    const sync = new FolderSync({ repo: newRepo(), store: memorySyncStore(), pickDirectory: async () => dir, showDirectory });
    await sync.show();
    expect(showDirectory).not.toHaveBeenCalled();
    await sync.choose();
    await sync.show();
    expect(showDirectory).toHaveBeenCalledWith(dir);
  });

  it('says when the folder is gone', async () => {
    const sync = new FolderSync({
      repo: newRepo(),
      store: memorySyncStore(),
      pickDirectory: async () => new FakeDir('Shelf'),
      showDirectory: async () => {
        throw domError('NotFoundError');
      },
    });
    await sync.choose();
    await expect(sync.show()).rejects.toThrow('“Shelf” could not be opened. It may have been moved or deleted.');
  });

  it('starts the window in the folder', async () => {
    const showOpenFilePicker = vi.fn(async () => []);
    const show = browserFolderWindow({ showOpenFilePicker } as unknown as Window)!;
    const dir = new FakeDir('Shelf');
    await show(dir);
    expect(showOpenFilePicker).toHaveBeenCalledWith({ startIn: dir });
    expect(browserFolderWindow({} as Window)).toBeUndefined();
  });
});

describe('the full path, which the browser does not tell', () => {
  it('takes what Finder, a terminal, Windows and a file link give', () => {
    expect(cleanPath(' /Users/ada/My Shelf/ ')).toBe('/Users/ada/My Shelf');
    expect(cleanPath('/Users/ada/My\\ Shelf')).toBe('/Users/ada/My Shelf');
    expect(cleanPath('"C:\\Users\\ada\\My Shelf"')).toBe('C:\\Users\\ada\\My Shelf');
    expect(cleanPath('file:///Users/ada/My%20Shelf/')).toBe('/Users/ada/My Shelf');
    expect(cleanPath('My Shelf')).toBeUndefined();
    expect(cleanPath('/a\nb')).toBeUndefined();
  });

  it('is safe to paste in a terminal', () => {
    expect(quoted('/Users/ada/My Shelf')).toBe('"/Users/ada/My Shelf"');
    expect(quoted('/Users/$(rm)/`x`"y')).toBe('"/Users/\\$(rm)/\\`x\\`\\"y"');
    expect(quoted('C:\\Users\\ada')).toBe('"C:\\Users\\ada"');
  });
});

describe('in the app', () => {
  async function open(hash: string) {
    const repo = newRepo();
    await repo.save(syntheticConversations(1));
    const folderSync = fakeFolderSync();
    const backend = makeBackend(repo, { platform: 'extension', capabilities: { captureTabs: true, folderSync: true }, folderSync });
    const user = userEvent.setup();
    await renderApp(backend, hash);
    return { user, folderSync, backend };
  }

  it('asks for a folder from the first saved chat on, says what it is for, and links to it afterwards', async () => {
    const { user, folderSync } = await open('#/');
    const notice = await screen.findByRole('region', { name: 'Back up your library' });
    expect(notice.textContent).toContain('Choose a backup folder');
    expect(notice.textContent).toContain('If you remove YapShelf, your browser deletes');
    await user.click(within(notice).getByRole('button', { name: 'Choose a folder' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Back up your library' })).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Open the folder YapShelf' }));
    expect(folderSync.calls).toEqual(['choose', 'show']);
  });

  it('keeps the full path you paste, copies it, and puts it in the commands for AI apps', async () => {
    const { user, backend } = await open('#/connections');
    expect(screen.queryByLabelText('Full path of the folder')).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Choose a folder' }));
    const field = await screen.findByLabelText('Full path of the folder');
    await user.type(field, '/Users/ada/Other');
    expect(await screen.findByText('This path ends in “Other” and your folder is called “YapShelf”.')).toBeTruthy();
    await user.clear(field);
    await user.type(field, '/Users/ada/YapShelf/');
    await user.click(screen.getByRole('button', { name: 'Copy the Claude Code command' }));
    expect(backend.copies.at(-1)).toBe('claude mcp add yapshelf -- node "/Users/ada/YapShelf/yapshelf-mcp.mjs" --library "/Users/ada/YapShelf"');
    await user.click(screen.getByRole('button', { name: 'Copy path' }));
    expect(backend.copies.at(-1)).toBe('/Users/ada/YapShelf');
    await go('#/settings');
    expect((await screen.findByLabelText<HTMLInputElement>('Full path of the folder')).value).toBe('/Users/ada/YapShelf/');
  });
});
