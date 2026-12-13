import { Button, ConfirmDialog, PageHeader, Panel } from '@yapshelf/ui';
import { Download, FileArchive, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { FolderSyncPanel } from '../components/SyncStatus';
import { useActions, useLibrary } from '../context';
import type { ImportSummary } from '../data/actions';
import { lastBackupAt } from '../data/actions';
import { formatDateTime, plural } from '../format';
import type { ThemeChoice } from '../theme';

const THEMES: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: 'system', label: 'System', hint: 'Follow your device' },
  { value: 'light', label: 'Light', hint: 'Paper' },
  { value: 'dark', label: 'Dark', hint: 'Ink' },
];

export function SettingsView({ theme, setTheme }: { theme: ThemeChoice; setTheme: (t: ThemeChoice) => void }) {
  const library = useLibrary();
  const actions = useActions();
  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary>();
  const [clearing, setClearing] = useState(false);
  const themeName = useId();
  const last = lastBackupAt();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setSummary(undefined);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setSummary(await actions.importFile(bytes, file.name));
    } catch {
      // Reported in the notice region.
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div className="ys-page ys-page--narrow">
      <PageHeader eyebrow="Settings" title="Settings" />
      <div className="ys-stack-lg">
        <Panel title="Appearance">
          <fieldset className="ys-fieldset">
            <legend className="ys-field__label">Theme</legend>
            <div className="ys-choice-row">
              {THEMES.map((t) => (
                <label key={t.value} className="ys-choice">
                  <input type="radio" name={themeName} value={t.value} checked={theme === t.value} onChange={() => setTheme(t.value)} />
                  <span>
                    <span className="ys-choice__label">{t.label}</span>
                    <span className="ys-choice__hint">{t.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </Panel>

        <Panel title="Backup and import">
          <div className="ys-stack">
            <p>
              A backup is one JSON file with every conversation, project, highlight, decision and memory revision. Keep one somewhere safe; YapShelf
              has no cloud copy.
              {last ? ` Last backup from here: ${formatDateTime(last)}.` : ''}
            </p>
            <div className="ys-button-row">
              <Button variant="primary" icon={<Download />} onClick={() => void actions.exportBackup().catch(() => undefined)}>
                Export backup (.json)
              </Button>
              <Button icon={<FileArchive />} onClick={() => void actions.exportZip().catch(() => undefined)}>
                Export everything (.zip with Markdown)
              </Button>
            </div>
            <div className="ys-divider" />
            <p>
              Import a YapShelf or Threadkeep backup, or the export file from ChatGPT or Claude (.zip or conversations.json). Existing items are kept;
              the newer copy of anything that appears twice wins.
            </p>
            <div>
              <input
                ref={fileInput}
                id="ys-import-file"
                type="file"
                accept=".json,.zip,application/json,application/zip"
                aria-label="Choose a file to import"
                tabIndex={-1}
                className="ys-visually-hidden"
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
              <Button icon={<Upload />} busy={importing} onClick={() => fileInput.current?.click()}>
                {importing ? 'Importing…' : 'Import a file'}
              </Button>
            </div>
            {summary ? <ImportResult summary={summary} /> : null}
          </div>
        </Panel>

        <Panel title="Folder sync for MCP" id="folder-sync">
          <FolderSyncPanel />
        </Panel>

        <Panel title="Privacy">
          <ul className="ys-prose-list">
            <li>Your library lives in this browser’s storage. YapShelf has no account and no server.</li>
            <li>Nothing you save is sent anywhere. Links and images inside conversations are never loaded automatically.</li>
            <li>AI extraction is off unless you configure a provider with your own key; then only the conversations you choose are sent to it.</li>
            <li>Folder sync writes files to a folder you pick on this computer; nothing goes over the network.</li>
          </ul>
        </Panel>

        <Panel title="Danger zone" className="ys-danger-zone">
          <div className="ys-stack">
            <p>
              Clearing the library deletes {plural(library.conversations.length, 'conversation')}, {plural(library.projects.length, 'project')} and{' '}
              {plural(library.items.length, 'item')} from this browser. Export a backup first if you might want them back.
            </p>
            <div>
              <Button variant="danger" onClick={() => setClearing(true)}>
                Clear library…
              </Button>
            </div>
          </div>
        </Panel>
      </div>
      <ConfirmDialog
        open={clearing}
        title="Clear your whole library?"
        message="Every conversation, project, highlight, decision and memory revision in this browser is deleted. This cannot be undone."
        confirmLabel="Clear library"
        requireText="delete my library"
        onCancel={() => setClearing(false)}
        onConfirm={async () => {
          try {
            await actions.clearLibrary();
            setClearing(false);
          } catch {
            // Reported in the notice region.
          }
        }}
      />
    </div>
  );
}

function ImportResult({ summary: s }: { summary: ImportSummary }) {
  return (
    <div className="ys-import-result" role="status">
      <p className="ys-import-result__title">Imported {s.fileName}</p>
      <ul className="ys-prose-list">
        <li>
          {plural(s.conversations.added, 'new conversation')}, {plural(s.conversations.updated, 'updated conversation')},{' '}
          {s.conversations.unchanged} already up to date
        </li>
        {s.kind === 'backup' ? (
          <li>
            {plural(s.projects, 'project')} and {plural(s.items, 'item')} added or updated
          </li>
        ) : null}
        {s.skipped ? (
          <li className="ys-warn-text">
            {plural(s.skipped, 'row was', 'rows were')} invalid and left out. The rest of the file was imported.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
