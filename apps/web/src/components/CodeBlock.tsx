import { useState } from 'react';

interface Props {
  code: string;
  /** Short caption above the code, e.g. a file name. */
  label?: string;
  language?: string;
}

/** A code sample with a copy button. The code is plain text; nothing in it is interpreted. */
export function CodeBlock({ code, label, language }: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2000);
  };
  return (
    <figure className="code-block">
      <figcaption className="code-block__bar">
        <span className="code-block__label">{label ?? language ?? 'Code'}</span>
        <button type="button" className="code-block__copy" onClick={copy}>
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
        </button>
        <span className="visually-hidden" aria-live="polite">
          {state === 'copied' ? 'Copied to the clipboard' : state === 'failed' ? 'Could not copy' : ''}
        </span>
      </figcaption>
      <pre tabIndex={0}>
        <code>{code}</code>
      </pre>
    </figure>
  );
}
