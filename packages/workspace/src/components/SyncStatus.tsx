import { Badge, Button } from '@yapshelf/ui';
import { useCallback, useEffect, useState } from 'react';
import type { FolderSyncStatus } from '../backend';
import { useBackend } from '../context';
import { lastBackupAt } from '../data/actions';
import { formatDateTime, plural, relativeTime } from '../format';
import { href } from '../router';

/** Reads the folder sync status, if the host offers folder sync. */
export function useFolderSync() {
  const backend = useBackend();
  const sync = backend.capabilities.folderSync ? backend.folderSync : undefined;
  const [status, setStatus] = useState<FolderSyncStatus>();
  const [busy, setBusy] = useState(false);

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
  }, [refresh]);

  const act = useCallback(
    async (fn: () => Promise<FolderSyncStatus | void>) => {
      if (!sync) return;
      setBusy(true);
      try {
        const next = await fn();
        setStatus(next ?? (await sync.status()));
      } catch (error) {
        setStatus((s) => ({ connected: s?.connected ?? false, ...s, error: error instanceof Error ? error.message : 'That did not work.' }));
      } finally {
        setBusy(false);
      }
    },
    [sync],
  );

  return { sync, status, busy, act, refresh };
}

/** One-paragraph status for the Home page. */
export function SyncStatusLine() {
  const { sync, status } = useFolderSync();
  const last = lastBackupAt();
  return (
    <div className="ys-stack-sm">
      <p>
        {last ? (
          <>
            Last backup from this workspace <time dateTime={new Date(last).toISOString()}>{relativeTime(last)}</time>.
          </>
        ) : (
          'No backup made from this workspace yet.'
        )}{' '}
        <a href={href({ name: 'settings' })}>Back up now</a>
      </p>
      {sync ? (
        status?.connected ? (
          <p>
            <Badge tone={status.needsPermission || status.error ? 'warn' : 'ok'}>
              {status.needsPermission ? 'Needs permission' : status.error ? 'Sync problem' : 'Folder sync on'}
            </Badge>{' '}
            {status.folderName ? `“${status.folderName}”` : null}
            {status.lastSyncedAt ? `, synced ${relativeTime(status.lastSyncedAt)}` : null}
          </p>
        ) : (
          <p className="ys-muted">
            Folder sync for AI apps (MCP) is off. <a href={href({ name: 'connections' })}>Set it up</a>
          </p>
        )
      ) : null}
    </div>
  );
}

/** The full folder sync panel used in Settings and Connections. */
export function FolderSyncPanel() {
  const { sync, status, busy, act } = useFolderSync();
  if (!sync) return <FolderSyncUnavailable />;
  return (
    <div className="ys-stack">
      <p>
        When it is on, YapShelf writes your whole library to <code>yapshelf-library.json</code> in a folder you choose, so a
        local MCP server can read it. AI clients can suggest items by writing <code>yapshelf-inbox.json</code> in the same folder;
        they arrive in your review queue and are never approved automatically. Nothing is sent over the network.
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
              <dd>{status.folderName}</dd>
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
              <dd>{plural(status.inboxApplied, 'suggestion')} merged on the last sync</dd>
            </div>
          ) : null}
        </dl>
      )}
      {status?.error ? (
        <p className="ys-error" role="alert">
          {status.error}
        </p>
      ) : null}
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
      Folder sync needs a browser that can write to a folder on your computer: Chrome, Edge or another Chromium browser, or the YapShelf
      extension. Until then this copy of the workspace keeps its library in this browser only.
    </p>
  );
}
