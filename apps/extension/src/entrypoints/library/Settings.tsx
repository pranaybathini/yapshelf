import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { FolderSync as ExtensionFolderSync } from '@yapshelf/workspace/sync/folder';
import { formatDateTime, plural } from '../../ui/format';
import { readPrefs, setInlineHighlighter, type Prefs } from '../../ui/prefs';
import { FolderSyncPanel } from './FolderSyncPanel';

/** Backup, the highlight button preference, and folder sync for MCP. */
export function Settings(props: {
  conversationCount: number;
  busy: boolean;
  version: number;
  folderSync: ExtensionFolderSync;
  onExportAll: () => void;
  onDownloadBackup: () => void;
  onImport: () => void;
}) {
  const { conversationCount, busy, version, folderSync, onExportAll, onDownloadBackup, onImport } = props;
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  useEffect(() => {
    readPrefs(browser.storage.local).then(setPrefs, () => setPrefs({ inlineHighlighter: true }));
  }, [version]);

  const toggleInline = async (on: boolean) => {
    await setInlineHighlighter(browser.storage.local, on);
    setPrefs((p) => ({ ...(p ?? { inlineHighlighter: on }), inlineHighlighter: on }));
  };

  return (
    <div className="settings" data-testid="settings">
      <h1>Settings</h1>

      <section className="card settings-section" aria-labelledby="backup-title" data-testid="backup-section">
        <h2 id="backup-title">Backup</h2>
        <p className="muted">
          Your library ({plural(conversationCount, 'conversation')}) lives only in this browser. A backup file keeps your conversations,
          projects, highlights, notes and project memory; import it here to restore or move them.
        </p>
        <p style={{ margin: 0 }} data-testid="last-backup">
          {prefs?.lastBackupAt ? `Last backup: ${formatDateTime(prefs.lastBackupAt)}.` : 'No backup yet.'}
        </p>
        <div className="reader-actions">
          <button type="button" className="btn btn-primary" disabled={busy || conversationCount === 0} onClick={onDownloadBackup} data-testid="download-backup">
            Download backup (.json)
          </button>
          <button type="button" className="btn" disabled={busy || conversationCount === 0} onClick={onExportAll}>
            Export everything as Markdown (.zip)
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onImport}>
            Restore from a backup
          </button>
        </div>
        <p className="faint" style={{ margin: 0 }}>
          The .zip also contains the backup file. Folder sync below counts as a backup too.
        </p>
      </section>

      <section className="card settings-section" aria-labelledby="highlight-title">
        <h2 id="highlight-title">Highlights on chat pages</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={prefs?.inlineHighlighter ?? true}
            disabled={!prefs}
            onChange={(e) => void toggleInline(e.target.checked)}
            data-testid="inline-highlighter"
          />
          Show a Highlight button when I select text in a ChatGPT or Claude message
        </label>
        <p className="faint" style={{ margin: 0 }}>
          The right-click menu (Save to YapShelf as) always works. You can also set a keyboard shortcut for highlighting in
          chrome://extensions/shortcuts.
        </p>
      </section>

      <FolderSyncPanel sync={folderSync} version={version} />
    </div>
  );
}
