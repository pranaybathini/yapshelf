import { Button, Input } from '@yapshelf/ui';
import { Copy, FolderOpen } from 'lucide-react';
import type { FolderSyncController } from '../backend';
import { useActions } from '../context';
import { cleanPath, lastPart, useFolderPath, writeFolderPath } from '../data/folder-path';

/** The name of the backup folder. A click opens the window of the system in it. */
export function FolderLink({ name, sync, onError }: { name: string; sync: FolderSyncController; onError?: (message: string) => void }) {
  if (!sync.show) return <strong>{name}</strong>;
  return (
    <button
      type="button"
      className="ys-folder-link"
      aria-label={`Open the folder ${name}`}
      title="See this folder on your computer"
      onClick={() => void sync.show!().catch((error: unknown) => onError?.(error instanceof Error ? error.message : 'The folder could not be opened.'))}
    >
      <FolderOpen aria-hidden="true" />
      {name}
    </button>
  );
}

const onWindows = () => typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);

/** Where the folder is. The browser gives an app only its name, so the rest can be pasted. */
export function FolderPath({ name }: { name: string }) {
  const actions = useActions();
  const text = useFolderPath(name);
  const path = cleanPath(text);
  const other = path && lastPart(path) !== name ? lastPart(path) : undefined;
  return (
    <div className="ys-folder-path">
      <Input
        label="Full path of the folder"
        placeholder={onWindows() ? `C:\\Users\\you\\${name}` : `/Users/you/${name}`}
        spellCheck={false}
        autoComplete="off"
        value={text}
        onChange={(e) => writeFolderPath(name, e.target.value)}
        error={
          other
            ? `This path ends in “${other}” and your folder is called “${name}”.`
            : text.trim() && !path
              ? 'Paste the whole path, from the start of the disk.'
              : undefined
        }
        hint={`Optional. Your browser tells YapShelf only the name. ${
          onWindows() ? 'In Explorer, hold Shift, right-click the folder and choose Copy as path.' : 'In Finder, right-click the folder, hold Option and choose Copy as Pathname.'
        } YapShelf then writes it in the commands for AI apps.`}
      />
      {path && (
        <Button size="sm" icon={<Copy />} onClick={() => void actions.copyText(path, 'Path copied').catch(() => undefined)}>
          Copy path
        </Button>
      )}
    </div>
  );
}
