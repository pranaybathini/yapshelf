import { Button } from '@yapshelf/ui';
import { DatabaseBackup } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useActions, useBackend, useLibrary } from '../context';
import { lastBackupAt } from '../data/actions';
import { backupDue, SNOOZE_MS, useBackupTick, useReminderSettings, writeReminderSettings } from '../data/backup-reminder';
import { plural } from '../format';
import { useFolderSync } from './SyncStatus';

/** Shown on Home while the library is only in this browser, or its copy has stopped updating. */
export function BackupReminder() {
  const library = useLibrary();
  const actions = useActions();
  const { platform } = useBackend();
  const settings = useReminderSettings();
  const { sync, status, busy, act } = useFolderSync();
  useBackupTick();
  const [now] = useState(() => Date.now());
  // Wait until it is known whether there is a folder, so the notice never appears and goes again.
  if (sync && !status) return null;

  if (sync && status?.connected) {
    if (!status.needsPermission && !status.error) return null;
    return (
      <Notice
        title={`The copy in “${status.folderName}” has stopped updating.`}
        actions={
          <Button size="sm" variant="primary" busy={busy} onClick={() => void act(() => sync.syncNow())}>
            {status.needsPermission ? 'Allow the folder' : 'Try again'}
          </Button>
        }
      >
        {status.needsPermission
          ? 'Your browser asks again after a restart. If it offers “Allow on every visit”, choose that and it will not ask again.'
          : status.error}
      </Notice>
    );
  }

  const due = backupDue({ now, conversations: library.conversations, lastBackupAt: lastBackupAt(), settings, folder: !!sync });
  if (!due) return null;
  const backUp = () => void actions.exportBackup().catch(() => undefined);
  return (
    <Notice
      title={due.daysSince === null ? (sync ? 'Choose a backup folder' : 'This library has never been backed up.') : `Your last backup was ${plural(due.daysSince, 'day')} ago.`}
      error={status?.error}
      actions={
        <>
          {sync && (
            <Button size="sm" variant="primary" busy={busy} onClick={() => void act(() => sync.choose())}>
              Choose a folder
            </Button>
          )}
          <Button size="sm" variant={sync ? 'secondary' : 'primary'} onClick={backUp}>
            Back up now
          </Button>
          <Button size="sm" variant="ghost" onClick={() => writeReminderSettings({ ...settings, snoozedUntil: Date.now() + SNOOZE_MS })}>
            Remind me next week
          </Button>
        </>
      }
    >
      {plural(due.unsaved, 'conversation')} {due.unsaved === 1 ? 'is' : 'are'} only in this browser.{' '}
      {sync
        ? `${platform === 'extension' ? 'If you remove YapShelf, your browser deletes your library.' : 'If you clear this site’s data, your browser deletes your library.'} With a folder, YapShelf keeps a copy of your chats, notes and highlights there and you can bring it back at any time.`
        : 'A backup is one file you keep.'}
    </Notice>
  );
}

function Notice({ title, children, error, actions }: { title: string; children: ReactNode; error?: string; actions: ReactNode }) {
  return (
    <section className="ys-reminder" aria-label="Back up your library">
      <DatabaseBackup aria-hidden="true" />
      <div className="ys-reminder__text">
        <strong>{title}</strong>
        <span>{children}</span>
        {error && (
          <span className="ys-error" role="alert">
            {error}
          </span>
        )}
      </div>
      <div className="ys-reminder__actions">{actions}</div>
    </section>
  );
}

/** For the first screen after a reinstall: takes the library from the folder it was copied to. */
export function BringBack() {
  const { sync, status, busy, act } = useFolderSync();
  if (!sync) return null;
  return (
    <div className="ys-welcome__back">
      <p>
        Had YapShelf before? Choose the folder it kept a copy in.{' '}
        <Button size="sm" busy={busy} onClick={() => void act(() => sync.restore())}>
          Bring back my library
        </Button>
      </p>
      {status?.error && (
        <p className="ys-error" role="alert">
          {status.error}
        </p>
      )}
    </div>
  );
}
