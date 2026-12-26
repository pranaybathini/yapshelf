import { Badge, Button, ConfirmDialog, Input, Markdown, Textarea } from '@yapshelf/ui';
import type { MemoryRevision, Project } from '@yapshelf/core/model';
import { History, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { draftProjectMemory } from '@yapshelf/core/knowledge/memory';
import { useView, useActions, useLibrary } from '../../context';
import { formatDateTime, ORIGIN_LABELS } from '../../format';

export function MemoryTab({ project }: { project: Project }) {
  const view = useView();
  const library = useLibrary();
  const actions = useActions();
  const saved = project.memory ?? '';
  const [draft, setDraft] = useState<string>();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<string>();
  const [restoring, setRestoring] = useState<MemoryRevision>();
  const value = draft ?? saved;
  const dirty = draft !== undefined && draft !== saved;
  const revisions = library.memoryRevisions.filter((r) => r.projectId === project.id);

  const save = async () => {
    setBusy(true);
    try {
      await actions.saveMemory(project.id, value, note.trim() || undefined);
      setDraft(undefined);
      setNote('');
    } catch {
      // Reported in the notice region; the draft stays.
    } finally {
      setBusy(false);
    }
  };

  const restore = async (rev: MemoryRevision) => {
    try {
      await actions.saveMemory(project.id, rev.content, `Restored the version from ${formatDateTime(rev.createdAt)}`);
      setDraft(undefined);
      setRestoring(undefined);
    } catch {
      // Reported in the notice region.
    }
  };

  return (
    <div className="ys-memory">
      <div className="ys-stack">
        <div className="ys-button-row">
          <Button disabled={busy || dirty || !view.itemsFor(project.id).some(i => i.review === 'approved')}
            onClick={() => setDraft(draftProjectMemory(view, project.id))}>Draft memory</Button>
          <span className="ys-small ys-muted">Uses approved items. Review the draft before saving.</span>
        </div>
        {value.length > 100000 && <p role="alert">Shorten this draft to 100,000 characters before saving.</p>}
        <Textarea
          label="Project memory"
          hint="A short living summary in Markdown: goals, constraints, what has been decided. Every save is kept below."
          rows={16}
          maxLength={100_000}
          value={value}
          onChange={(e) => setDraft(e.target.value)}
          className="ys-mono-input"
        />
        <Input label="What changed" hint="Optional note for the history" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="ys-button-row">
          <Button variant="primary" disabled={!dirty || value.length > 100000} busy={busy} onClick={() => void save()}>
            Save memory
          </Button>
          {dirty ? (
            <Button variant="ghost" onClick={() => setDraft(undefined)}>
              Discard changes
            </Button>
          ) : null}
        </div>
      </div>

      <section className="ys-memory__history" aria-labelledby="ys-memory-history">
        <h2 id="ys-memory-history" className="ys-section__title">
          <History className="ys-inline-icon" aria-hidden="true" /> History
        </h2>
        {revisions.length ? (
          <ol className="ys-revisions">
            {revisions.map((rev, i) => (
              <li key={rev.id} className="ys-revision">
                <div className="ys-revision__head">
                  <time dateTime={new Date(rev.createdAt).toISOString()}>{formatDateTime(rev.createdAt)}</time>
                  {i === 0 ? <Badge tone="accent">Current</Badge> : null}
                  {rev.author !== 'user' ? <Badge>{ORIGIN_LABELS[rev.author]}</Badge> : null}
                </div>
                {rev.note ? <p className="ys-small">{rev.note}</p> : null}
                <div className="ys-button-row">
                  <Button size="sm" variant="ghost" aria-expanded={viewing === rev.id} onClick={() => setViewing(viewing === rev.id ? undefined : rev.id)}>
                    {viewing === rev.id ? 'Hide' : 'View'}
                  </Button>
                  {i > 0 ? (
                    <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={() => (dirty ? setRestoring(rev) : void restore(rev))}>
                      Restore
                    </Button>
                  ) : null}
                </div>
                {viewing === rev.id ? (
                  <div className="ys-revision__body">
                    {rev.content.trim() ? <Markdown source={rev.content} /> : <p className="ys-muted">Empty</p>}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="ys-muted ys-small">No saved versions yet.</p>
        )}
      </section>
      <ConfirmDialog
        open={!!restoring}
        title="Discard your unsaved changes?"
        message="Restoring saves the older version as the newest one. Your unsaved edits in the editor will be lost."
        confirmLabel="Restore"
        onCancel={() => setRestoring(undefined)}
        onConfirm={() => (restoring ? restore(restoring) : undefined)}
      />
    </div>
  );
}
