import { useEffect, useRef, useState } from 'react';

export interface ConfirmRequest {
  title: string;
  body: string;
  action: string;
  /** An optional checkbox shown above the buttons; its value is passed to run. */
  option?: { label: string; defaultChecked: boolean };
  run: (optionChecked: boolean) => Promise<void>;
}

export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) {
      setError(null);
      setChecked(request.option?.defaultChecked ?? false);
      dialog.showModal();
    } else if (!request && dialog.open) {
      dialog.close();
    }
  }, [request]);

  const confirm = async () => {
    if (!request) return;
    setRunning(true);
    try {
      await request.run(checked);
      onClose();
    } catch {
      setError('That did not work. Try again.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title" data-testid="confirm-dialog">
      {request && (
        <>
          <h2 id="confirm-title">{request.title}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {request.body}
          </p>
          {request.option && (
            <label className="check">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} data-testid="confirm-option" />
              {request.option.label}
            </label>
          )}
          {error && <p className="notice notice-error">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose} autoFocus>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={confirm}
              disabled={running}
              data-testid="confirm-action"
            >
              {request.action}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
