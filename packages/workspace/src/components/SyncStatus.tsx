import { Badge, Button, useToast } from '@yapshelf/ui';
import { useCallback, useEffect, useState } from 'react';
import type { FolderSyncStatus, RestoredFromFolder } from '../backend';
import { useBackend } from '../context';
import { FolderLink, FolderPath } from './FolderPlace';
import { lastBackupAt } from '../data/actions';
import { useBackupTick } from '../data/backup-reminder';
import { formatDateTime, plural, relativeTime } from '../format';
import { href } from '../router';

/** What came back from a folder, as a notice. */
function broughtBack({ conversations, pictures, review }: RestoredFromFolder) {
  const parts = [conversations && plural(conversations, 'chat'), pictures && plural(pictures, 'picture')].filter(Boolean);
  const differ = review ? `${plural(review, 'chat')} ${review === 1 ? 'differs' : 'differ'} from the copy in the folder. Compare them in Library → Recovery.` : undefined;
  return {
    tone: 'success' as const,
    title: parts.length ? `Brought back ${parts.join(' and ')}` : 'The folder is connected',
    description: differ,
  };
}

/** Every part of the page that shows the folder. One of them changes it, the others read it again. */
const shown = new Set<() => Promise<void>>();

/** Reads the folder sync status, if the host offers folder sync. */
export function useFolderSync() {
  const backend = useBackend();
  const sync = backend.capabilities.folderSync ? backend.folderSync : undefined;
  const [status, setStatus] = useState<FolderSyncStatus>();
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();
  // A write to the folder counts as a backup, so this also follows what other parts of the page do with it.
  const tick = useBackupTick();

  const refresh = useCallback(async () => {
    if (!sync) return;
    try {
      setStatus(await sync.status());
    } catch (error) {
      setStatus({ connected: false, error: error instanceof Error ? error.message : 'Folder sync is unavailable.' });
    }
  }, [sync]);

  useEffect(() => {
    void refresh();
  }, [refresh, tick]);
  useEffect(() => {
    shown.add(refresh);
    return () => void shown.delete(refresh);
  }, [refresh]);

  const act = useCallback(
    async (fn: () => Promise<FolderSyncStatus | void>) => {
      if (!sync) return;
      setBusy(true);
      try {
        const next = await fn();
        setStatus(next ?? (await sync.status()));
        if (next?.restored) notify(broughtBack(next.restored));
      } catch (error) {
        setStatus((s) => ({ connected: s?.connected ?? false, ...s, error: error instanceof Error ? error.message : 'That did not work.' }));
      } finally {
        setBusy(false);
        for (const other of shown) if (other !== refresh) void other();
      }
    },
    [sync, notify, refresh],
  );

  const fail = useCallback((error: string) => setStatus((s) => ({ connected: false, ...s, error })), []);
  return { sync, status, busy, act, refresh, fail };
}

/** Where the library is copied to, for the foot of Home. */
export function SyncStatusLine() {
  const { sync, status, fail } = useFolderSync();
  const last = lastBackupAt();
  if (sync && !status) return null;
  if (sync && status?.connected) {
    const problem = status.needsPermission || status.error;
    return (
      <p>
        {problem ? <Badge tone="warn">{status.needsPermission ? 'Needs permission' : 'Not copied'}</Badge> : 'Your library is copied to'}{' '}
        {status.folderName && <FolderLink name={status.folderName} sync={sync} onError={fail} />}
        {status.lastSyncedAt ? ` Last copied ${relativeTime(status.lastSyncedAt)}.` : null} <a href={href({ name: 'settings' })}>Backup settings</a>
        {status.error && !status.needsPermission ? <span className="ys-error"> {status.error}</span> : null}
      </p>
    );
  }
  return (
    <p>
      {last ? (
        <>
          Last backup <time dateTime={new Date(last).toISOString()}>{relativeTime(last)}</time>.
        </>
      ) : (
        'This library is only in your browser.'
      )}{' '}
      <a href={href({ name: 'settings' })}>{sync ? 'Choose a backup folder' : 'Back up now'}</a>
    </p>
  );
}

/** The full folder sync panel used in Settings and Connections. */
export function FolderSyncPanel() {
  const { platform } = useBackend();
  const { sync, status, busy, act, fail } = useFolderSync();
  if (!sync) return <FolderSyncUnavailable />;
  return (
    <div className="ys-stack">
      <p>
        Keeps a copy of your library in a folder you choose: <code>yapshelf-library.json</code> and your pictures.{' '}
        {platform === 'extension'
          ? 'Updating YapShelf keeps your library. Removing YapShelf deletes it from the browser.'
          : 'Your browser deletes the library when you clear this site’s data.'}{' '}
        Choose the same folder again and your chats, notes, highlights, projects, diagrams, prompts and pictures come back. Settings start fresh.
      </p>
      <p className="ys-muted ys-small">
        AI apps on this computer can read the copy through the YapShelf MCP server. What they write arrives through{' '}
        <code>yapshelf-inbox.json</code>: notes and decisions wait for your review and links, tags and the like can be undone in Connections. Nothing
        is sent over the network and the copy is not encrypted so choose a folder only you can read.
      </p>
      {status === undefined ? (
        <p className="ys-muted">Checking folder sync…</p>
      ) : (
        <dl className="ys-facts">
          <div>
            <dt>Status</dt>
            <dd>
              {status.connected ? (status.needsPermission ? 'Connected, needs permission again' : 'Connected') : 'Not connected'}
            </dd>
          </div>
          {status.folderName ? (
            <div>
              <dt>Folder</dt>
              <dd>
                <FolderLink name={status.folderName} sync={sync} onError={fail} />
              </dd>
            </div>
          ) : null}
          {status.lastSyncedAt ? (
            <div>
              <dt>Last sync</dt>
              <dd>{formatDateTime(status.lastSyncedAt)}</dd>
            </div>
          ) : null}
          {status.inboxApplied ? (
            <div>
              <dt>From AI clients</dt>
              <dd>{plural(status.inboxApplied, 'change')} on the last sync</dd>
            </div>
          ) : null}
        </dl>
      )}
      {status?.error ? (
        <p className="ys-error" role="alert">
          {status.error}
        </p>
      ) : null}
      {status?.connected && status.folderName && <FolderPath name={status.folderName} />}
      <div className="ys-button-row">
        {status?.connected ? (
          <>
            <Button variant="primary" busy={busy} onClick={() => void act(() => sync.syncNow())}>
              {status.needsPermission ? 'Allow and sync' : 'Sync now'}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void act(() => sync.disconnect())}>
              Disconnect
            </Button>
          </>
        ) : (
          <Button variant="primary" busy={busy} onClick={() => void act(() => sync.choose())}>
            Choose a folder
          </Button>
        )}
      </div>
    </div>
  );
}

/** Why folder sync is not offered here, and where it is. */
export function FolderSyncUnavailable() {
  return (
    <p className="ys-muted">
      Folder sync needs a browser that can write to a folder on your computer: Chrome, Edge or another Chromium browser or the YapShelf
      extension. Until then this copy of the workspace keeps its library in this browser only.
    </p>
  );
}
