import type { Film } from '@yapshelf/core/drawing';
import { Button, Checkbox, Dialog, Select, useToast } from '@yapshelf/ui';
import { Copy, Download, PenTool } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useActions, useBackend } from '../../context';
import { navigate } from '../../router';
import { readPalette, type Palette } from '../graph/look';
import { FAMILIES, fileName, FORMATS, formatsOf, make, MANY_BOXES, type Choice, type Exportable, type Format } from './exportable';
import { canFilm, filmToMp4 } from './film';
import { drawingToPng, pngSize } from './paint';
import { FilmPreview, Preview } from './Preview';
import './export.css';

/** Saves a chart as a picture, a video, a diagram or data. `source` is asked when the window opens, with the colours of the theme. */
export function ExportButton({ what, source }: { what: string; source: (palette: Palette) => Exportable }) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<Exportable>();
  return (
    <>
      <Button size="sm" icon={<Download />} ref={button} aria-haspopup="dialog" aria-label={`Export ${what}`} onClick={() => setOpen(source(readPalette(button.current!)))}>
        Export
      </Button>
      {open && <ExportDialog what={what} source={open} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function ExportDialog({ what, source, onClose }: { what: string; source: Exportable; onClose: () => void }) {
  const backend = useBackend();
  const actions = useActions();
  const { notify } = useToast();
  const group = useId();
  const chosen = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<Format>(source.first ?? 'png');
  const [part, setPart] = useState(!!source.part);
  const [rest, setRest] = useState(true);
  const [names, setNames] = useState(!!source.names);
  const [clear, setClear] = useState(false);
  const [topics, setTopics] = useState<boolean>();
  /** How much of the video is done, while it is being made. */
  const [done, setDone] = useState<number>();
  const making = done !== undefined;
  const [noVideo, setNoVideo] = useState(false);
  // Closing the window also stops the video.
  const [work] = useState(() => new AbortController());
  useEffect(() => () => work.abort(), [work]);
  const { family, summary, mime } = FORMATS[format];

  // With many chats a diagram starts with its topics, until you say otherwise.
  const many = useMemo(() => {
    const all = { part, rest: true, names: true, clear: false, topics: false };
    return !!source.diagram && source.diagram(all).nodes.length > MANY_BOXES;
  }, [source, part]);
  const perTopic = family === 'diagram' && (topics ?? many);
  const made = useMemo(() => {
    const choice: Choice = { part, rest, names, clear, topics: perTopic };
    return make(source, format, choice);
  }, [source, format, part, rest, names, clear, perTopic]);
  const formats = formatsOf(source);

  const { film } = made;
  useEffect(() => {
    let current = true;
    if (film) void canFilm(film).then((can) => current && setNoVideo(!can));
    return () => {
      current = false;
    };
  }, [film]);

  const video = async (of: Film) => {
    setDone(0);
    try {
      return await filmToMp4(of, { signal: work.signal, progress: (part) => setDone(Math.floor(part * 100) / 100) });
    } finally {
      setDone(undefined);
    }
  };
  const save = async () => {
    const file = film ? await video(film).catch(() => undefined) : format === 'png' ? drawingToPng(made.drawing!) : made.text;
    if (work.signal.aborted) return;
    if (!file) return notify({ title: film ? 'Your browser could not make this video.' : 'Your browser could not make this picture. Try SVG.', tone: 'error' });
    const name = fileName(source, format);
    backend.download(file, name, mime);
    notify({ title: `Exported ${name}`, tone: 'success' });
    onClose();
  };

  /** Keeps it as a diagram of yours and opens it on the board. */
  const draw = async () => {
    try {
      const { id } = await actions.createSketch({ title: `${what.charAt(0).toUpperCase()}${what.slice(1)}`, scene: made.text });
      onClose();
      navigate({ name: 'diagrams', id });
    } catch {
      // Reported in the notice region.
    }
  };

  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title={`Export ${what}`}
      initialFocus={chosen}
      className="ys-export"
      footer={
        <>
          {made.text !== undefined && (
            <Button icon={<Copy />} onClick={() => void actions.copyText(made.text!, 'Copied').catch(() => undefined)}>
              Copy
            </Button>
          )}
          {format === 'excalidraw' && (
            <Button icon={<PenTool />} onClick={() => void draw()}>
              Draw on it
            </Button>
          )}
          <Button variant="primary" icon={<Download />} busy={making} disabled={!!film && noVideo} onClick={() => void save()}>
            {making ? `Making the video: ${Math.round(done * 100)}%` : 'Download'}
          </Button>
        </>
      }
    >
      <div className="ys-export__formats">
        {(Object.keys(FAMILIES) as (keyof typeof FAMILIES)[]).map((f) => {
          const members = formats.filter((id) => FORMATS[id].family === f);
          return (
            members.length > 0 && (
              <fieldset key={f} disabled={making}>
                <legend>{FAMILIES[f]}</legend>
                {members.map((id) => (
                  <label key={id}>
                    <input ref={format === id ? chosen : undefined} type="radio" name={group} checked={format === id} onChange={() => setFormat(id)} />
                    {FORMATS[id].label}
                  </label>
                ))}
              </fieldset>
            )
          );
        })}
      </div>
      <div className="ys-export__file">
        {film ? (
          <FilmPreview film={film} busy={making} />
        ) : made.drawing ? (
          <Preview drawing={made.drawing} />
        ) : (
          <pre className="ys-export__preview" tabIndex={0} aria-label="Start of the file">
            {made.text!.slice(0, 3000)}
          </pre>
        )}
        <p className="ys-export__summary">
          {summary} <span>{format === 'png' ? pngSize(made.drawing!) : made.facts}</span>
        </p>
        {film && noVideo && (
          <p role="status" className="ys-export__problem">
            This browser cannot make videos. Try Chrome or save a picture.
          </p>
        )}
        {made.problem && (
          <p role="status" className="ys-export__problem">
            {made.problem} {perTopic ? 'Try another format.' : `Try one box per ${source.groups ?? 'topic'} or another format.`}
          </p>
        )}
        {(source.part || family === 'diagram') && (
          <div className="ys-export__options">
            {source.part && (
              <Select
                label="Include"
                disabled={making}
                value={part ? 'part' : 'all'}
                options={[
                  { value: 'part', label: source.part },
                  { value: 'all', label: 'Everything' },
                ]}
                onChange={(e) => setPart(e.target.value === 'part')}
              />
            )}
            {family === 'diagram' && (
              <Select
                label="Boxes"
                value={perTopic ? 'topics' : 'chats'}
                options={[
                  { value: 'chats', label: 'One per chat' },
                  { value: 'topics', label: `One per ${source.groups ?? 'topic'}` },
                ]}
                onChange={(e) => setTopics(e.target.value === 'topics')}
              />
            )}
          </div>
        )}
        {(family === 'picture' || film) && (
          <div className="ys-export__options">
            {source.names !== undefined && <Checkbox label="Names" checked={names} disabled={making} onChange={(e) => setNames(e.target.checked)} />}
            {source.part && part && <Checkbox label="Show the rest in grey" checked={rest} disabled={making} onChange={(e) => setRest(e.target.checked)} />}
            {!film && <Checkbox label="Transparent background" checked={clear} onChange={(e) => setClear(e.target.checked)} />}
          </div>
        )}
        {making && (
          <p role="status" className="ys-export__summary">
            It is made on this device. Close this window to cancel.
          </p>
        )}
      </div>
    </Dialog>
  );
}
