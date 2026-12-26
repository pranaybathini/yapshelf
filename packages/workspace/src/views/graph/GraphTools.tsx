import { Button, Checkbox, Input, Popover, Select } from '@yapshelf/ui';
import { Heart, Pencil, SlidersHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { DEFAULT_LOOK, RANGE, type ColourBy, type GraphLook } from './look';
import { SHAPES, shapePlaces, type ShapeId } from './shapes';

const SLIDERS = [
  { key: 'dots', label: 'Dot size' },
  { key: 'lines', label: 'Line width' },
  { key: 'names', label: 'Show names sooner' },
  { key: 'repel', label: 'Space between dots' },
  { key: 'distance', label: 'Link length' },
  { key: 'centre', label: 'Pull to the middle' },
] as const;

const COLOUR_NAMES: { value: ColourBy; label: string }[] = [
  { value: 'topics', label: 'Groups and largest topics' },
  { value: 'groups', label: 'Only my groups' },
  { value: 'age', label: 'Age, newest in colour' },
];

/** How the graph looks and moves. */
export function LookButton({ look, onChange }: { look: GraphLook; onChange: (look: GraphLook) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button size="sm" icon={<SlidersHorizontal />} ref={button} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        Look
      </Button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={button} placement="bottom-end" label="How the graph looks" className="ys-graph-pop">
        <Select label="Colour by" value={look.colour} options={COLOUR_NAMES} onChange={(e) => onChange({ ...look, colour: e.target.value as ColourBy })} />
        <Checkbox label="Topic names" checked={look.topicNames} onChange={(e) => onChange({ ...look, topicNames: e.target.checked })} />
        {SLIDERS.map(({ key, label }) => (
          <label key={key} className="ys-graph-slider">
            <span>{label}</span>
            <input
              type="range"
              min={RANGE.min}
              max={RANGE.max}
              step={0.1}
              value={look[key]}
              onChange={(e) => onChange({ ...look, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
        <Button size="sm" onClick={() => onChange(DEFAULT_LOOK)}>
          Back to normal
        </Button>
      </Popover>
    </>
  );
}

const icons = new Map(SHAPES.map(({ id }) => [id, shapePlaces(id, 110)]));

function ShapeIcon({ id }: { id: ShapeId }) {
  const { places, gap } = icons.get(id)!;
  const reach = Math.max(...places.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))) + gap;
  return (
    <svg viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`} aria-hidden="true">
      {places.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={gap * 0.38} />
      ))}
    </svg>
  );
}

/** Pictures made of your chats. */
export function ShapesButton({
  onShape,
  onWord,
  onDraw,
}: {
  onShape: (id: ShapeId) => void;
  onWord: (word: string) => void;
  onDraw: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const done = (run: () => void) => {
    setOpen(false);
    run();
  };
  return (
    <>
      <Button size="sm" icon={<Heart />} ref={button} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        Shapes
      </Button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={button} placement="bottom-end" label="Shapes made of your chats" className="ys-graph-pop">
        <div className="ys-shapes">
          {SHAPES.map(({ id, name }) => (
            <button type="button" key={id} onClick={() => done(() => onShape(id))}>
              <ShapeIcon id={id} />
              {name}
            </button>
          ))}
        </div>
        <form
          className="ys-graph-inline"
          onSubmit={(e) => {
            e.preventDefault();
            if (word.trim()) done(() => onWord(word.trim()));
          }}
        >
          <Input label="Write a word" maxLength={14} value={word} onChange={(e) => setWord(e.target.value)} />
          <Button type="submit" size="sm" disabled={!word.trim()}>
            Write
          </Button>
        </form>
        <Button size="sm" icon={<Pencil />} onClick={() => done(onDraw)}>
          Draw your own
        </Button>
      </Popover>
    </>
  );
}
