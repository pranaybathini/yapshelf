import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../context';
import { useToast, Button, Dialog, Select } from '@yapshelf/ui';
import type { Prompt } from '@yapshelf/core/model';

export function useStudioRows() {
  const db = useBackend().repo.database;
  const { notify } = useToast();
  const read = useCallback(async () => {
    return { branches: await db.branches.orderBy('at').reverse().toArray(), flows: await db.workflows.toArray() };
  }, [db]);
  const [failed, setFailed] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();

  useEffect(() => {
    const sub = liveQuery(read).subscribe({
      next: setData,
      error: () => setFailed(true),
    });
    return () => sub.unsubscribe();
  }, [read]);
  async function write(task: Promise<unknown>, message: string, done: () => void) {
    try {
      await task;
      notify({ tone: 'success', title: message });
      done();
    } catch (e) {
      notify({ tone: 'error', title: e instanceof Error ? e.message : 'Could not save changes' });
    }
  }
  return { db, data, write, failed };
}

export function History({ prompt, restore }: { prompt: Prompt; restore: (p: Prompt) => void }) {
  const db = useBackend().repo.database;
  const [open, setOpen] = useState(false);
  const [id, setId] = useState('');
  const [rows, setRows] = useState<import('@yapshelf/core/studio').Revision[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open) return;
    const sub = liveQuery(() => db.promptHistory.where('promptId').equals(prompt.id).reverse().sortBy('at')).subscribe({
      next: setRows,
      error: () => setError(true),
    });
    return () => sub.unsubscribe();
  }, [db, open, prompt.id]);
  const before = (rows.find((r) => r.id === id) ?? rows[0])?.snapshot;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        History
      </Button>
      <Dialog title="Version history" open={open} onClose={() => setOpen(false)}>
        {before ? (
          <div className="ys-stack">
            <Select
              label="Earlier version"
              value={id || rows[0]?.id}
              onChange={(e) => setId(e.target.value)}
              options={rows.map((r, i) => ({
                value: r.id,
                label: 'v' + (rows.length - i) + ' · ' + new Date(r.at).toLocaleString(),
              }))}
            />
            <div className="ys-studio-split">
              {[before, prompt].map((p, i) => (
                <div key={i}>
                  <small>{i ? 'Current' : 'Earlier'}</small>
                  <h3>{p.title}</h3>
                  <pre>{p.body}</pre>
                  {p.tags?.join(', ')}
                </div>
              ))}
            </div>
            <Button
              variant="primary"
              onClick={() => {
                restore(before);
                setOpen(false);
              }}
            >
              Restore in editor
            </Button>
          </div>
        ) : (
          <p>{error ? 'Could not read versions.' : 'Earlier versions appear here after you edit and save.'}</p>
        )}
      </Dialog>
    </>
  );
}
