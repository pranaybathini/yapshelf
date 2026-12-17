import { handoff, verifyHandoff } from '@yapshelf/core/handoff';
import { Button } from '@yapshelf/ui';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useBackend, useView } from '../context';

export function Handoff({ projectId }: { projectId?: string }) {
  const backend = useBackend(),
    view = useView();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function run(file?: File) {
    setBusy(true);
    setMessage('');
    try {
      if (file) {
        if (file.size > 140 * 1024 * 1024) throw Error('File too large.');
        const count = await verifyHandoff(new Uint8Array(await file.arrayBuffer()));
        setMessage(`Verified ${count} files against the enclosed checksums. Nothing was imported.`);
      } else if (projectId) {
        const zip = await handoff(backend.repo, view, projectId);
        backend.download(zip.bytes, zip.name, 'application/zip');
        setMessage(`Exported ${zip.stored} images. ${zip.missing} unavailable offline. Unzip and open Handoff.md.`);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to process this handoff.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ys-stack">
      {projectId ? (
        <>
          <Button icon={<Download />} busy={busy} onClick={() => void run()}>
            Export offline handoff
          </Button>
          <small>
            Includes project memory, approved decisions, open work, notes, full linked chats and local images. Review before
            sharing.
          </small>
        </>
      ) : (
        <label>
          Verify an offline handoff ZIP{' '}
          <input
            disabled={busy}
            type="file"
            accept=".zip"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(file);
            }}
          />
        </label>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
