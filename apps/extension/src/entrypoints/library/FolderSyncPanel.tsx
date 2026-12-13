import { useCallback, useEffect, useState } from 'react';
import { INBOX_FILE, LIBRARY_FILE } from '@yapshelf/core/inbox';
import type { FolderSyncStatus } from '@yapshelf/workspace/backend';
import type { FolderSync as ExtensionFolderSync } from '@yapshelf/workspace/sync/folder';
import { formatDateTime, plural } from '../../ui/format';

/** Settings section for mirroring the library to a local folder for the YapShelf MCP server. */
export function FolderSyncPanel({ sync, version }: { sync: ExtensionFolderSync; version: number }) {
  const [status, setStatus] = useState<FolderSyncStatus | null>(null);
  const [busy, setBusy] = useState<'choose' | 'sync' | 'disconnect' | null>(null);

  const refresh = useCallback(() => {
    sync.status().then(setStatus, () => setStatus({ connected: false, error: 'Folder sync settings could not be read.' }));
  }, [sync]);

  useEffect(() => {
    refresh();
  }, [refresh, version]);

  const act = async (kind: 'choose' | 'sync' | 'disconnect') => {
    setBusy(kind);
    try {
      if (kind === 'choose') setStatus(await sync.choose());
      else if (kind === 'sync') setStatus(await sync.syncNow());
      else {
        await sync.disconnect();
        refresh();
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card settings-section" aria-labelledby="folder-sync-title" data-testid="folder-sync">
      <h2 id="folder-sync-title">Folder sync for AI apps (MCP)</h2>
      <p className="muted">
        Let AI apps on this computer, such as Claude Desktop or Cursor, search your saved chats through the YapShelf MCP server. Pick a
        folder; YapShelf keeps a copy of your library there and the MCP server reads it.
      </p>
      <ul className="muted facts">
        <li>
          <strong>Written:</strong> one file, <code>{LIBRARY_FILE}</code>, with all your conversations, projects, highlights, notes and project
          memory (the same content as a backup).
        </li>
        <li>
          <strong>Read:</strong> <code>{INBOX_FILE}</code>, where the MCP server leaves items an AI app saved. They are added as suggestions for
          you to review, never as approved items, and an AI app can never change what you wrote.
        </li>
        <li>
          <strong>Nothing leaves your computer.</strong> There is no upload and no server; only programs on this computer that can read the folder
          can see the file.
        </li>
        <li>
          Syncing happens while this library page is open: a moment after each change, every minute to pick up new items, and when you click Sync
          now.
        </li>
      </ul>

      {!status ? (
        <p className="faint">Checking…</p>
      ) : (
        <div className="stack-tight" aria-live="polite" data-testid="folder-status">
          {status.connected ? (
            <p style={{ margin: 0 }}>
              Syncing to <strong>{status.folderName}</strong>.{' '}
              {status.lastSyncedAt ? `Last written ${formatDateTime(status.lastSyncedAt)}.` : 'Not written yet.'}{' '}
              {status.inboxApplied ? `${plural(status.inboxApplied, 'item')} from AI apps added on the last sync.` : ''}
            </p>
          ) : (
            <p style={{ margin: 0 }}>Not connected to a folder.</p>
          )}
          {status.needsPermission && (
            <p className="notice notice-warn" style={{ margin: 0 }}>
              Your browser needs your permission again to use this folder (it asks after a restart). Click Sync now to allow it.
            </p>
          )}
          {status.error && (
            <p className="notice notice-error" role="alert" style={{ margin: 0 }}>
              {status.error}
            </p>
          )}
        </div>
      )}

      <div className="reader-actions">
        {sync.supported && (
          <button
            type="button"
            className={`btn ${status?.connected ? '' : 'btn-primary'}`}
            disabled={busy !== null}
            onClick={() => void act('choose')}
            data-testid="folder-choose"
          >
            {busy === 'choose' ? 'Waiting for a folder…' : status?.connected ? 'Change folder' : 'Choose folder…'}
          </button>
        )}
        {status?.connected && (
          <>
            <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void act('sync')} data-testid="folder-sync-now">
              {busy === 'sync' ? 'Syncing…' : 'Sync now'}
            </button>
            <button type="button" className="btn btn-danger" disabled={busy !== null} onClick={() => void act('disconnect')}>
              Stop syncing
            </button>
          </>
        )}
      </div>
      {status?.connected && (
        <p className="faint" style={{ margin: 0 }}>
          Stop syncing forgets the folder. Files already in it stay there until you delete them.
        </p>
      )}
    </section>
  );
}
