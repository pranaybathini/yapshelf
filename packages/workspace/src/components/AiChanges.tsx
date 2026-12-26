import { Button, Panel, useToast } from '@yapshelf/ui';
import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { plural, relativeTime } from '../format';
import { useFolderSync } from './SyncStatus';

const SHOWN = 8;

/** Links, tags, groups, projects, prompts and diagrams that AI apps made, each with a way back. */
export function AiChanges() {
  const { sync, status, act, busy } = useFolderSync();
  const { notify } = useToast();
  const [all, setAll] = useState(false);
  const changes = status?.changes ?? [];
  if (!sync || !status?.connected) return null;
  const undo = (id: string) =>
    act(async () => {
      try {
        return await sync.undo(id);
      } catch (error) {
        notify({ tone: 'error', title: 'This could not be undone', description: error instanceof Error ? error.message : undefined });
      }
    });
  return (
    <Panel title="Done by your AI apps">
      {changes.length ? (
        <div className="ys-stack-sm">
          <ul className="ys-ai-changes">
            {(all ? changes : changes.slice(0, SHOWN)).map((c) => (
              <li key={c.id}>
                <div>
                  <p>{c.text}</p>
                  <p className="ys-small ys-muted">
                    {c.client ? `${c.client}, ` : ''}
                    {relativeTime(c.at)}
                  </p>
                </div>
                <Button size="sm" variant="ghost" icon={<Undo2 />} disabled={busy} aria-label={`Undo: ${c.text}`} onClick={() => void undo(c.id)}>
                  Undo
                </Button>
              </li>
            ))}
          </ul>
          {!all && changes.length > SHOWN && (
            <div>
              <Button size="sm" onClick={() => setAll(true)}>{`Show ${plural(changes.length - SHOWN, 'more change', 'more changes')}`}</Button>
            </div>
          )}
        </div>
      ) : (
        <p className="ys-muted">
          Ask your AI app to link two chats, tag what belongs together, start a project or draw a diagram. What it did is listed here and you can undo
          each step. Notes and decisions wait in Knowledge until you approve them.
        </p>
      )}
    </Panel>
  );
}
