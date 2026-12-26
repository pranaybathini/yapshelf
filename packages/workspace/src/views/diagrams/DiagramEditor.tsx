import { SKETCH_LIMITS, UNTITLED_SKETCH, type Sketch } from '@yapshelf/core/sketches';
import { Button, ConfirmDialog, IconButton } from '@yapshelf/ui';
import { ArrowLeft, Download, FileDown, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useActions, useBackend } from '../../context';
import { href, navigate } from '../../router';
import { useDark } from '../../theme';
import { Board, type BoardHandle } from './Board';
import { useSaved } from './useSaved';

const fileName = (title: string) => `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'diagram'}.excalidraw`;

export default function DiagramEditor({ sketch }: { sketch: Sketch }) {
  const actions = useActions();
  const backend = useBackend();
  const dark = useDark();
  const board = useRef<BoardHandle>(null);
  const [title, setTitle] = useState(sketch.title === UNTITLED_SKETCH ? '' : sketch.title);
  const [deleting, setDeleting] = useState(false);
  const { state, change, stop } = useSaved(sketch.id);

  return (
    <div className="ys-diagram">
      <header className="ys-diagram__bar">
        <a className="ys-button ys-button--ghost ys-button--sm" aria-label="All diagrams" href={href({ name: 'diagrams' })}>
          <ArrowLeft aria-hidden="true" /> <span>All diagrams</span>
        </a>
        <input
          aria-label="Diagram title"
          placeholder={UNTITLED_SKETCH}
          maxLength={SKETCH_LIMITS.title}
          value={title}
          onChange={(e) => {
            const next = e.target.value;
            setTitle(next);
            change({ title: next });
          }}
        />
        <span className="ys-muted ys-small" role="status">
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Not saved' : ''}
        </span>
        <Button size="sm" icon={<Download />} onClick={() => board.current?.exportPicture()}>
          Export picture
        </Button>
        <IconButton size="sm" variant="ghost" label="Download as an Excalidraw file" icon={<FileDown />} onClick={() => backend.download(board.current?.scene() ?? sketch.scene, fileName(title), 'application/json')} />
        <IconButton size="sm" variant="ghost" label="Delete diagram" icon={<Trash2 />} onClick={() => setDeleting(true)} />
      </header>
      <h1 className="ys-visually-hidden">{title || UNTITLED_SKETCH}</h1>
      <Board
        ref={board}
        scene={sketch.scene}
        name={title || UNTITLED_SKETCH}
        dark={dark}
        onChange={(drawing) => change({ drawing })}
        onOpenLink={(address) => {
          location.hash = address;
        }}
      />
      <ConfirmDialog
        open={deleting}
        title={`Delete “${title || UNTITLED_SKETCH}”?`}
        message="The diagram is removed from your library. It is still in any backup you made earlier."
        confirmLabel="Delete"
        onCancel={() => setDeleting(false)}
        onConfirm={async () => {
          await stop();
          try {
            await actions.deleteSketch(sketch.id);
            navigate({ name: 'diagrams' });
          } catch {
            // Reported in the notice region.
          }
        }}
      />
    </div>
  );
}
