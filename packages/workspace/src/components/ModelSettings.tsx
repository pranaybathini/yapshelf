import { Checkbox, Panel } from '@yapshelf/ui';
import { useState } from 'react';
import { installed, modelEnabled, modelKey } from '../data/local-model';

export function ModelSettings() {
  const [enabled, setEnabled] = useState(modelEnabled);
  const [status, setStatus] = useState<'idle' | 'checking' | 'unavailable' | 'failed'>('idle');

  async function change(next: boolean) {
    // Chrome can log a warning even for an availability check when built-in AI is disabled.
    if (next) {
      setStatus('checking');
      if (!(await installed())) {
        setStatus('unavailable');
        return;
      }
    }
    try {
      localStorage.setItem(modelKey, next ? 'yes' : 'no');
      setEnabled(next);
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <Panel title="Local intelligence">
      <Checkbox
        label="Allow the browser’s on-device model"
        checked={enabled}
        disabled={status === 'checking'}
        onChange={(e) => void change(e.target.checked)}
      />
      <p className="ys-small ys-muted" role="status">
        {status === 'checking'
          ? 'Checking availability…'
          : status === 'unavailable'
            ? 'No on-device model is available. Check your browser’s AI settings and try again. Offline extraction and search still work.'
            : enabled
              ? 'Choose the model when summarizing a chat, extracting suggestions or answering a question. Availability is checked at each use.'
              : 'Turn this on to check for an installed model. Each run requires your choice. No API key or upload.'}
      </p>
      {status === 'failed' && <p role="alert">Could not save the preference in this browser.</p>}
    </Panel>
  );
}
