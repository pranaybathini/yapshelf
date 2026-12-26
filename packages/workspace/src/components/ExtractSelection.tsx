import { Button, Checkbox, Dialog } from '@yapshelf/ui';
import type { Conversation } from '@yapshelf/core/schema';
import { useEffect, useRef, useState } from 'react';
import { useActions } from '../context';
import { modelEnabled, selectedExtractor } from '../data/local-model';

export function ExtractSelection({ conversations, projectId }: { conversations: Conversation[]; projectId?: string }) {
  const actions = useActions();
  const [open, setOpen] = useState(false);
  const [useModel, setModel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const run = async () => {
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setResult('');
    try {
      const r = await actions.findKnowledge(conversations, projectId, selectedExtractor(useModel), abort.signal);
      setResult(`${r.created} new suggestions in Knowledge. ${r.duplicates} duplicates skipped. ${r.failed} chats failed.`);
    } catch {
      setResult(
        abort.signal.aborted
          ? 'Stopped. Suggestions already saved remain in Knowledge.'
          : 'Extraction failed. Check the review queue before retrying.',
      );
    } finally {
      controller.current = null;
      setBusy(false);
    }
  };
  return (
    <div>
      <Button
        size="sm"
        onClick={() => {
          setOpen(true);
          setModel(false);
          setResult('');
        }}
      >
        Find knowledge…
      </Button>
      <Dialog
        open={open}
        title="Find knowledge"
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => (busy ? controller.current?.abort() : setOpen(false))}>
              {busy ? 'Stop' : 'Close'}
            </Button>
            <Button variant="primary" busy={busy} disabled={!conversations.length} onClick={() => void run()}>
              Find suggestions
            </Button>
          </>
        }
      >
        <p>
          Run offline on {conversations.length} {projectId ? 'project' : 'selected'} chats. Review suggestions in Knowledge before using
          them.
        </p>
        <details>
          <summary>Included conversations</summary>
          <ul>
            {conversations.map((c) => (
              <li key={c.id}>{c.title}</li>
            ))}
          </ul>
        </details>
        {modelEnabled() && (
          <Checkbox
            checked={useModel}
            disabled={busy}
            label="Use the installed model for this run (long transcripts may be shortened)"
            onChange={(e) => setModel(e.target.checked)}
          />
        )}
        <p role="status">{busy ? 'Looking for suggestions…' : result}</p>
      </Dialog>
    </div>
  );
}
