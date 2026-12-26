import { Button, useToast, type ButtonProps } from '@yapshelf/ui';
import { Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useActions } from '../context';
import { plural, shortName } from '../format';

/** Picks a backup or a ChatGPT / Claude export file and imports it, then says what happened. */
export function ImportButton({ children = 'Import a file', variant = 'secondary' }: { children?: ReactNode; variant?: ButtonProps['variant'] }) {
  const actions = useActions();
  const { notify } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const s = await actions.importFile(new Uint8Array(await file.arrayBuffer()), file.name);
      notify({
        tone: 'success',
        title: `Imported ${shortName(file.name)}`,
        description: [
          `${plural(s.conversations.added, 'new conversation')}, ${plural(s.conversations.updated, 'updated conversation')}, ${s.conversations.unchanged} already up to date.`,
          s.conversations.review?`${s.conversations.review} changes to review in Library → Recovery.`:'',
          s.kind === 'backup' ? `${plural(s.projects, 'project')} and ${plural(s.items, 'item')} added or updated.` : '',
          s.skipped ? `${plural(s.skipped, 'row was', 'rows were')} invalid and left out. The rest of the file was imported.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      });
    } catch {
      // The action reports its own error in the notice region.
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,.zip,.jsonl,.md,.markdown,.txt,application/json,application/zip,text/markdown,text/plain"
        aria-label="Choose a file to import"
        tabIndex={-1}
        className="ys-visually-hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <Button variant={variant} icon={<Upload />} busy={busy} onClick={() => input.current?.click()}>
        {busy ? 'Importing…' : children}
      </Button>
    </>
  );
}
