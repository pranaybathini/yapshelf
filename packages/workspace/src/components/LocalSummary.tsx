import { Button } from '@yapshelf/ui';
import { summaryPrompt } from '@yapshelf/core/knowledge/answers';
import type { Conversation } from '@yapshelf/core/schema';
import { useEffect, useRef, useState } from 'react';
import { complete, modelEnabled } from '../data/local-model';

export function LocalSummary({ chats }: { chats: Conversation[] }) {
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  if (!modelEnabled()) return null;
  const run = async () => {
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    try {
      setSummary(await complete({ ...summaryPrompt(chats), signal: abort.signal }));
    } catch {
      setSummary('Could not summarize these excerpts. Check the installed model in Settings.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="ys-stack">
      <Button size="sm" busy={busy} onClick={() => void run()}>
        Summarize excerpts on device
      </Button>
      <small>Uses up to eight turns per chat shown here. Check the summary against the originals.</small>
      <p role="status" style={{ whiteSpace: 'pre-wrap' }}>
        {summary}
      </p>
    </div>
  );
}
