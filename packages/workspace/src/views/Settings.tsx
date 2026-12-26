import { EncryptedCopies, usePair } from '../components/EncryptedCopies';
import { HelpLinks } from '../components/HelpLinks';
import { ModelSettings } from '../components/ModelSettings';
import { Handoff } from '../components/Handoff';
import { Button, ConfirmDialog, PageHeader, Panel, Select } from '@yapshelf/ui';
import { Download, FileArchive, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { FolderSyncPanel } from '../components/SyncStatus';
import { useActions, useLibrary } from '../context';
import type { ImportSummary } from '../data/actions';
import { startTour } from '../data/tour';
import { lastBackupAt } from '../data/actions';
import { REMINDER_CHOICES, useReminderSettings, writeReminderSettings } from '../data/backup-reminder';
import { formatDateTime, plural } from '../format';
import { AppearanceSettings } from '../components/AppearanceSettings';

export function SettingsView() {
  const library = useLibrary();
  const pair = usePair();
  const actions = useActions();
  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary>();
  const [clearing, setClearing] = useState(false);
  const last = lastBackupAt();
  const reminder = useReminderSettings();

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
      <PageHeader title="Settings" description="How YapShelf looks and how your library is kept safe." actions={<Button onClick={startTour}>Show me around</Button>} />
      <div className="ys-stack-lg">
        <Panel title="Appearance" id="appearance">
          <AppearanceSettings />
        </Panel>

        <Panel title="Backup folder" id="folder-sync">
          <FolderSyncPanel />
        </Panel>

        <Panel title="Backup and import">
          <div className="ys-stack">
            <p>
              A backup is one file with all your chats, notes, diagrams, projects, highlights and prompts. The .zip also has your pictures.
              Keep one somewhere safe: YapShelf has no copy.
              {last ? ` Last backup from here: ${formatDateTime(last)}.` : ''}
            </p>
            <Select
              label="Backup reminder"
              hint="Shown on Home when you have not backed up for a while and no folder is connected."
              value={String(reminder.everyDays)}
              onChange={(e) => writeReminderSettings({ everyDays: Number(e.target.value) })}
              options={REMINDER_CHOICES.map((c) => ({ value: String(c.days), label: c.label }))}
            />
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
              Import a YapShelf or Threadkeep backup or the export file from ChatGPT or Claude (.zip or conversations.json). Claude Code sessions (.jsonl) and chats saved as Markdown or text also work. Existing items are kept;
              the newer copy of anything that appears twice wins.
            </p>
            <div>
              <input
                ref={fileInput}
                id="ys-import-file"
                type="file"
                accept=".json,.zip,.jsonl,.md,.markdown,.txt,application/json,application/zip,text/markdown,text/plain"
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
            <div className="ys-divider" />
            <Handoff />
          </div>
        </Panel>

        <EncryptedCopies />

        <ModelSettings />

        <Panel title="Privacy">
          <ul className="ys-prose-list">
            <li>Your library lives in this browser’s storage. YapShelf has no account and no server.</li>
            <li>Nothing you save is sent anywhere. Links and images inside conversations are never loaded automatically.</li>
            <li>Suggestions use offline rules or an installed browser model you explicitly select.</li>
            <li>Folder updates write local files. Your folder service may copy those files to other devices.</li>
          </ul>
        </Panel>

        <Panel title="Help and links">
          <div className="ys-stack">
            <p>Ask a question, report a problem, read the code or find tips on the blog. These pages open in a new tab.</p>
            <HelpLinks label="Help and links" buttons />
          </div>
        </Panel>

        <Panel title="Danger zone" className="ys-danger-zone">
          <div className="ys-stack">
            <p>
              Clearing the library deletes {plural(library.conversations.length, 'conversation')}, {plural(library.projects.length, 'project')} and{' '}
              {plural(library.items.length, 'item')} from this browser. Export a backup first if you might want them back. A copy in a synced folder
              stays as it is and the folder is disconnected.
            </p>
            {pair.active && <p>Stop encrypted folder updates before clearing the library.</p>}
            <div>
              <Button variant="danger" disabled={pair.active} onClick={() => setClearing(true)}>
                Clear library…
              </Button>
            </div>
          </div>
        </Panel>
      </div>
      <ConfirmDialog
        open={clearing}
        title="Clear your whole library?"
        message="Every conversation, project, highlight, decision, memory revision, prompt, prompt version, collection and branch in this browser is deleted. This cannot be undone."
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
          {s.conversations.unchanged} already up to date {s.conversations.review ? `· ${s.conversations.review} in Library → Recovery` : null}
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
