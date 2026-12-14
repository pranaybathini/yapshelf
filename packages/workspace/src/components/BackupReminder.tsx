import { Button } from '@yapshelf/ui';
import { DatabaseBackup } from 'lucide-react';
import { useState } from 'react';
import { useLibrary, useActions } from '../context';
import { lastBackupAt } from '../data/actions';
import { backupDue, SNOOZE_MS, useBackupTick, useReminderSettings, writeReminderSettings } from '../data/backup-reminder';
import { plural } from '../format';
import { href } from '../router';

/** Shown on Home when the library has gone a while without a backup. */
export function BackupReminder() {
  const library = useLibrary();
  const actions = useActions();
  const settings = useReminderSettings();
  useBackupTick();
  const [now] = useState(() => Date.now());
  const due = backupDue({ now, conversations: library.conversations, lastBackupAt: lastBackupAt(), settings });
  if (!due) return null;
  return (
    <section className="ys-reminder" aria-label="Back up your library">
      <DatabaseBackup aria-hidden="true" />
      <div className="ys-reminder__text">
        <strong>{due.daysSince === null ? 'This library has never been backed up.' : `Your last backup was ${plural(due.daysSince, 'day')} ago.`}</strong>
        <span>
          {plural(due.unsaved, 'conversation')} {due.unsaved === 1 ? 'is' : 'are'} only in this browser. A backup is one file you keep; or{' '}
          <a href={href({ name: 'connections' })}>connect a folder</a> to keep a copy up to date automatically.
        </span>
      </div>
      <div className="ys-reminder__actions">
        <Button size="sm" variant="primary" onClick={() => void actions.exportBackup().catch(() => undefined)}>
          Back up now
        </Button>
        <Button size="sm" variant="ghost" onClick={() => writeReminderSettings({ ...settings, snoozedUntil: Date.now() + SNOOZE_MS })}>
          Remind me next week
        </Button>
      </div>
    </section>
  );
}
