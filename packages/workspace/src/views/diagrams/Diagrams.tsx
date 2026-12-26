import { openScene, sketchText, UNTITLED_SKETCH, type Sketch } from '@yapshelf/core/sketches';
import { Button, EmptyState, Input, Skeleton, useToast } from '@yapshelf/ui';
import { FolderOpen, PenTool, Plus } from 'lucide-react';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { matchesQuery } from '../../components/CommandPalette';
import { useActions, useLibrary } from '../../context';
import { relativeTime } from '../../format';
import { href, navigate } from '../../router';
import './diagrams.css';

/** The board is larger than the rest of the app together, so it is only read when you open a diagram. */
const Editor = lazy(() => {
  // Its fonts are files of this app. It looks for this before anything else.
  (window as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = new URL('/excalidraw/', location.origin).href;
  return import('./DiagramEditor');
});

export function DiagramsView({ selectedId }: { selectedId?: string }) {
  const { sketches } = useLibrary();
  const selected = sketches.find((s) => s.id === selectedId);
  if (selected) {
    return (
      <Suspense fallback={<Skeleton label="Opening the diagram…" lines={6} />}>
        <Editor key={selected.id} sketch={selected} />
      </Suspense>
    );
  }
  if (selectedId) {
    return (
      <div className="ys-page">
        <EmptyState title="This diagram is not here" description="It may have been deleted." action={<a href={href({ name: 'diagrams' })}>All diagrams</a>} />
      </div>
    );
  }
  return <Gallery sketches={sketches} />;
}

function Gallery({ sketches }: { sketches: readonly Sketch[] }) {
  const actions = useActions();
  const { notify } = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [find, setFind] = useState('');
  const words = useMemo(() => new Map(sketches.map((s) => [s.id, `${s.title} ${sketchText(s.scene)}`])), [sketches]);
  const shown = sketches.filter((s) => matchesQuery(words.get(s.id)!, find));

  const start = async (input?: { title?: string; scene?: string }) => {
    try {
      navigate({ name: 'diagrams', id: (await actions.createSketch(input)).id });
    } catch {
      // Reported in the notice region.
    }
  };
  const open = async (chosen: File) => {
    const { elements, background, files } = openScene(await chosen.text());
    if (!elements.length) return notify({ title: 'There is no drawing in this file', description: 'Choose a file that ends in .excalidraw.', tone: 'error' });
    const scene = JSON.stringify({ type: 'excalidraw', version: 2, source: 'yapshelf', elements, appState: background ? { viewBackgroundColor: background } : {}, files });
    await start({ title: chosen.name.replace(/\.(?:excalidraw|json)$/i, ''), scene });
  };

  const buttons = (
    <div className="ys-button-row">
      <Button variant="primary" icon={<Plus />} onClick={() => void start()}>
        New diagram
      </Button>
      <Button icon={<FolderOpen />} onClick={() => file.current?.click()}>
        Open a file
      </Button>
    </div>
  );
  return (
    <div className="ys-page ys-diagrams">
      <header className="ys-diagrams__head">
        <h1 className="ys-library__title">Diagrams</h1>
        {sketches.length > 0 && buttons}
      </header>
      <input
        ref={file}
        type="file"
        hidden
        aria-label="Excalidraw file"
        accept=".excalidraw,.json"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          if (chosen) void open(chosen);
        }}
      />
      {sketches.length ? (
        <>
          <Input label="Search diagrams" hideLabel type="search" placeholder="Search names and the words in them" value={find} onChange={(e) => setFind(e.target.value)} fieldClassName="ys-diagrams__find" />
          <ul className="ys-diagrams__grid" aria-label="Your diagrams">
            {shown.map((s) => (
              <li key={s.id}>
                <a href={href({ name: 'diagrams', id: s.id })}>
                  <span className="ys-diagrams__thumb">{s.thumb ? <img src={s.thumb} alt="" /> : <PenTool aria-hidden="true" />}</span>
                  <strong>{s.title}</strong>
                  <small>{relativeTime(s.updatedAt)}</small>
                </a>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="ys-muted">No diagram has those words.</p>}
        </>
      ) : (
        <EmptyState
          icon={<PenTool />}
          title="Draw how it fits together"
          description={`Boxes, arrows, handwriting and pictures on a board that never ends. ${UNTITLED_SKETCH}s are saved as you draw, on this device and open in any app that reads Excalidraw files.`}
          action={buttons}
        />
      )}
    </div>
  );
}
