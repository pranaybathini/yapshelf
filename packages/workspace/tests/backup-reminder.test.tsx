import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { backupDue, readReminderSettings, resetReminderSettings, SNOOZE_MS } from '../src/data/backup-reminder';
import { LAST_BACKUP_KEY } from '../src/data/actions';
import { go, makeBackend, newRepo, renderApp } from './helpers';

const DAY = 86_400_000;
const chats = (n: number, savedAt = 1_000) => Array.from({ length: n }, () => ({ savedAt }));
const base = { now: 100 * DAY, settings: { everyDays: 14 } };

describe('backupDue', () => {
  it('stays quiet for a small library, a recent backup, and when turned off or snoozed', () => {
    expect(backupDue({ ...base, conversations: chats(5), lastBackupAt: undefined })).toBeNull();
    expect(backupDue({ ...base, conversations: chats(20), lastBackupAt: 95 * DAY })).toBeNull();
    expect(backupDue({ ...base, conversations: chats(20), lastBackupAt: undefined, settings: { everyDays: 0 } })).toBeNull();
    expect(backupDue({ ...base, conversations: chats(20), lastBackupAt: undefined, settings: { everyDays: 14, snoozedUntil: 101 * DAY } })).toBeNull();
  });

  it('asks when there was never a backup, or the last one is older than the chosen interval', () => {
    expect(backupDue({ ...base, conversations: chats(12), lastBackupAt: undefined })).toEqual({ daysSince: null, unsaved: 12 });
    expect(backupDue({ ...base, conversations: chats(12, 90 * DAY), lastBackupAt: 80 * DAY })).toEqual({ daysSince: 20, unsaved: 12 });
    expect(backupDue({ ...base, conversations: chats(12, 90 * DAY), lastBackupAt: 80 * DAY, settings: { everyDays: 30 } })).toBeNull();
  });

  it('does not ask when nothing has changed since the last backup, and counts what has', () => {
    expect(backupDue({ ...base, conversations: chats(12, 10 * DAY), lastBackupAt: 20 * DAY })).toBeNull();
    const mixed = [...chats(10, 10 * DAY), { savedAt: 1, updatedAt: 90 * DAY }];
    expect(backupDue({ ...base, conversations: mixed, lastBackupAt: 20 * DAY })).toEqual({ daysSince: 80, unsaved: 1 });
  });

  it('survives damaged stored settings', () => {
    localStorage.setItem('yapshelf.backupReminder', '{"everyDays":3}');
    expect(readReminderSettings().everyDays).toBe(14);
    localStorage.setItem('yapshelf.backupReminder', 'nope');
    expect(readReminderSettings().everyDays).toBe(14);
    resetReminderSettings();
  });
});

describe('the reminder on Home', () => {
  beforeEach(() => {
    localStorage.removeItem(LAST_BACKUP_KEY);
    resetReminderSettings();
  });

  async function libraryOf(n: number) {
    const repo = newRepo();
    for (let i = 0; i < n; i++) {
      await repo.save([{
        id: `chatgpt:chat-${i}-abcdef`,
        provider: 'chatgpt',
        sourceId: `chat-${i}-abcdef`,
        kind: 'conversation',
        title: `Chat ${i}`,
        savedAt: 1_000 + i,
        capturedVia: 'export',
        schemaVersion: 1,
        messages: [{ id: 'm1', role: 'user', content: `Question ${i}` }],
      }]);
    }
    return repo;
  }

  it('offers a backup, takes it, and then goes away', async () => {
    const backend = makeBackend(await libraryOf(12));
    const user = userEvent.setup();
    await renderApp(backend, '#/');
    expect(await screen.findByText('This library has never been backed up.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Back up now' }));
    await waitFor(() => expect(backend.downloads).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Back up your library' })).toBeNull());
  });

  it('can be put off for a week, and the choice is remembered', async () => {
    const user = userEvent.setup();
    await renderApp(makeBackend(await libraryOf(12)), '#/');
    await user.click(await screen.findByRole('button', { name: 'Remind me next week' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Back up your library' })).toBeNull());
    const stored = JSON.parse(localStorage.getItem('yapshelf.backupReminder')!) as { snoozedUntil: number };
    expect(stored.snoozedUntil).toBeGreaterThan(Date.now() + SNOOZE_MS - 60_000);
  });

  it('can be turned off in Settings', async () => {
    const user = userEvent.setup();
    await renderApp(makeBackend(await libraryOf(12)), '#/settings');
    await user.selectOptions(await screen.findByLabelText('Backup reminder'), '0');
    await go('#/');
    await screen.findByRole('heading', { name: 'Your library' });
    expect(screen.queryByRole('region', { name: 'Back up your library' })).toBeNull();
    expect(JSON.parse(localStorage.getItem('yapshelf.backupReminder')!)).toEqual({ everyDays: 0 });
  });
});
