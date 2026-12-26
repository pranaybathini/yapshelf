import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { pickedFolder } from './fake-folder';
import { makeBackend, newRepo, renderApp, seedFixtures } from './helpers';

const PASSPHRASE = 'made up passphrase';
const win = window as unknown as { showDirectoryPicker?: () => Promise<unknown> };

async function openPanel(folder?: FileSystemDirectoryHandle) {
  if (folder) win.showDirectoryPicker = async () => folder;
  const repo = newRepo();
  await seedFixtures(repo);
  const backend = makeBackend(repo);
  await renderApp(backend, '#/settings');
  const heading = await screen.findByRole('heading', { name: 'Encrypted copies' });
  return { backend, repo, user: userEvent.setup(), panel: within(heading.closest('section, .ys-panel') as HTMLElement) };
}

afterEach(() => {
  delete win.showDirectoryPicker;
});

describe('encrypted copies in Settings', () => {
  it('says why the buttons wait, and lets them go once the passphrase is long enough', async () => {
    const { panel, user } = await openPanel();
    const download = panel.getByRole('button', { name: 'Download encrypted file' });
    expect(download).toHaveProperty('disabled', true);
    expect(panel.getByLabelText('Passphrase').getAttribute('aria-describedby')).toBeTruthy();
    expect(panel.getByText(/At least 12 characters/)).toBeTruthy();
    await user.type(panel.getByLabelText('Passphrase'), PASSPHRASE);
    expect(download).toHaveProperty('disabled', false);
  });

  it('downloads a file that is not readable text', async () => {
    const { backend, panel, user } = await openPanel();
    await user.type(panel.getByLabelText('Passphrase'), PASSPHRASE);
    await user.click(panel.getByRole('button', { name: 'Download encrypted file' }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1), { timeout: 5000 });
    expect(backend.downloads[0]!.fileName).toBe('library.ysafe');
    expect(new TextDecoder().decode(backend.downloads[0]!.data as Uint8Array)).not.toContain('Rust');
  });

  it('uses no words only its authors know', async () => {
    const { panel } = await openPanel(pickedFolder().dir);
    const text = panel.getByRole('heading', { name: 'Encrypted copies' }).closest('section, .ys-panel')!.textContent!;
    for (const word of ['UTC', 'slot', 'mirror', 'Two-way', 'Merge']) expect(text).not.toContain(word);
  });

  it('asks which computer this is only when two computers share a folder', async () => {
    const { panel, user } = await openPanel(pickedFolder().dir);
    expect(panel.getByRole('radio', { name: /A backup every day/ })).toHaveProperty('checked', true);
    expect(panel.queryByRole('group', { name: 'This computer is' })).toBeNull();
    await user.click(panel.getByRole('radio', { name: /Share with another computer/ }));
    const which = within(panel.getByRole('group', { name: 'This computer is' }));
    expect(which.getByRole('radio', { name: /The first one/ })).toHaveProperty('checked', true);
    await user.click(panel.getByRole('radio', { name: /A backup every day/ }));
    expect(panel.queryByRole('group', { name: 'This computer is' })).toBeNull();
  });

  it('writes as the second computer, says what it does, and stops', async () => {
    const { dir, files } = pickedFolder();
    const { panel, user } = await openPanel(dir);
    await user.type(panel.getByLabelText('Passphrase'), PASSPHRASE);
    await user.click(panel.getByRole('radio', { name: /Share with another computer/ }));
    await user.click(panel.getByRole('radio', { name: /The second one/ }));
    await user.click(panel.getByRole('button', { name: 'Choose a folder and start' }));
    await waitFor(() => expect([...files.keys()]).toContain('yapshelf-B.ysafe'), { timeout: 5000 });
    expect((await panel.findByRole('status')).textContent).toMatch(/up to date/);
    expect(panel.getByRole('radio', { name: /The second one/ })).toHaveProperty('disabled', true);
    await user.click(panel.getByRole('button', { name: 'Stop' }));
    expect(panel.getByRole('status').textContent).toMatch(/Stopped/);
    expect(panel.getByRole('button', { name: 'Choose a folder and start' })).toBeTruthy();
  });

  it('leaves the folder part out where the browser cannot write to one', async () => {
    const { panel } = await openPanel();
    expect(panel.queryByRole('button', { name: 'Choose a folder and start' })).toBeNull();
  });
});

describe('backup and import in Settings', () => {
  it('has a button of its own for every file it takes', async () => {
    await openPanel();
    const inputs = [...document.querySelectorAll('input[type=file]')];
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) expect(input.hasAttribute('hidden') || input.classList.contains('ys-visually-hidden')).toBe(true);
    expect(screen.getByRole('button', { name: 'Check a handoff file' })).toBeTruthy();
  });

  it('puts the backup folder before the other ways to keep a copy', async () => {
    await openPanel();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles.indexOf('Backup folder')).toBeGreaterThan(-1);
    expect(titles.indexOf('Backup folder')).toBeLessThan(titles.indexOf('Backup and import'));
    expect(titles.indexOf('Backup and import')).toBeLessThan(titles.indexOf('Encrypted copies'));
  });
});
