import type { KnowledgeGraph } from '@yapshelf/core/graph';
import { Button, Dialog, IconButton, isTypingTarget, useToast } from '@yapshelf/ui';
import { Circle, Diamond, Eraser, Minus, MousePointer2, MoveUpRight, PaintBucket, Pencil, Redo2, Square, Trash2, Type, Undo2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { plural } from '../../format';
import { textWidth } from '../export/paint';
import type { Place } from './forces';
import { boxOf, fitted, INK_WEIGHT, isClosed, LINE, linesOf, moved, resized, straightened, touches, type Ink, type InkKind } from './ink';
import { drawingOf, textInk, type MakeShape } from './ink-shape';
import type { GraphLook } from './look';
import { useStage } from './use-stage';
import './draw-board.css';

type Tool = 'select' | InkKind | 'eraser';

const TOOLS: { id: Tool; name: string; key: string; icon: ReactNode }[] = [
  { id: 'select', name: 'Select', key: 'v', icon: <MousePointer2 /> },
  { id: 'pen', name: 'Pen', key: 'p', icon: <Pencil /> },
  { id: 'text', name: 'Text', key: 't', icon: <Type /> },
  { id: 'line', name: 'Line', key: 'l', icon: <Minus /> },
  { id: 'arrow', name: 'Arrow', key: 'a', icon: <MoveUpRight /> },
  { id: 'box', name: 'Rectangle', key: 'r', icon: <Square /> },
  { id: 'diamond', name: 'Diamond', key: 'd', icon: <Diamond /> },
  { id: 'round', name: 'Ellipse', key: 'o', icon: <Circle /> },
  { id: 'eraser', name: 'Eraser', key: 'e', icon: <Eraser /> },
];
const WIDTHS = [
  { name: 'Thin', width: 6 },
  { name: 'Medium', width: 14 },
  { name: 'Thick', width: 28 },
];
const STEPS = 100;

/** What the pointer is doing until it is let go. */
type Gesture =
  | { kind: 'draw'; from: Place; ink: Ink }
  | { kind: 'move' | 'resize'; from: Place; start: Ink; ink: Ink }
  | { kind: 'erase'; at: Place; gone: number[] };

/** A text that is being typed. `id` when it was on the board already. */
interface Typing {
  id?: number;
  at: Place;
  size: number;
  text: string;
  font: string;
}

/** The drawing stays until the page is loaded again, so closing the board by accident loses nothing. */
let kept: Ink[] = [];
export const forgetDrawing = () => void (kept = []);

const QUIET = { ids: new Set<string>() };

/** A whole window to draw or write on. The chats then form what is on it. */
export function DrawBoard({
  graph,
  dates,
  byProvider,
  look,
  onClose,
  onDone,
}: {
  graph: KnowledgeGraph;
  dates: ReadonlyMap<string, number>;
  byProvider: boolean;
  look: GraphLook;
  onClose: () => void;
  onDone: (make: MakeShape) => void;
}) {
  const { notify } = useToast();
  const [history, setHistory] = useState<{ past: Ink[][]; items: Ink[]; future: Ink[][] }>(() => ({ past: [], items: kept, future: [] }));
  const { past, items, future } = history;
  const [tool, setTool] = useState<Tool>('pen');
  const [width, setWidth] = useState(14);
  const [filled, setFilled] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [typing, setTyping] = useState<Typing>();
  const [picture, setPicture] = useState<MakeShape>();
  // Several moves can come between two renders, so the last one is kept beside the one on screen.
  const live = useRef<Gesture>(undefined);
  const [gesture, showGesture] = useState<Gesture>();
  /** The finger or mouse that is drawing. Others are ignored until it is done. */
  const pointer = useRef(-1);
  const board = useRef<HTMLDivElement>(null);

  const [stage, attach] = useStage(true);
  useEffect(() => {
    // Names behind the ink would only be in the way.
    stage.current?.setLook({ ...look, topicNames: false });
  }, [stage, look]);
  useEffect(() => {
    stage.current?.setGraph(graph, dates, byProvider);
  }, [stage, graph, dates, byProvider]);
  const shape = useMemo(() => picture?.(graph.nodes.length), [picture, graph]);
  useEffect(() => {
    stage.current?.setLight(shape ? {} : QUIET);
    stage.current?.setShape(shape, false);
  }, [stage, shape]);

  const chosen = items.find((ink) => ink.id === selected);
  useEffect(() => {
    kept = items;
  }, [items]);
  const change = (next: Ink[]) => {
    setHistory({ past: [...past, items].slice(-STEPS), items: next, future: [] });
  };
  const step = (from: Ink[][], back: boolean) => {
    const next = from.at(-1);
    if (!next) return;
    setSelected(undefined);
    setHistory(back ? { past: past.slice(0, -1), items: next, future: [...future, items] } : { past: [...past, items], items: next, future: future.slice(0, -1) });
  };
  const undo = () => step(past, true);
  const redo = () => step(future, false);
  const replace = (ink: Ink) => change(items.map((other) => (other.id === ink.id ? ink : other)));
  const newId = () => Math.max(0, ...items.map((ink) => ink.id)) + 1;
  const size = () => ({ width: board.current?.clientWidth || 1000, height: board.current?.clientHeight || 700 });
  const font = () => (board.current ? getComputedStyle(board.current).fontFamily : 'sans-serif');
  const hold = (next: Gesture | undefined) => {
    live.current = next;
    showGesture(next);
  };
  const choose = (next: Tool) => {
    setTool(next);
    if (next !== 'select') setSelected(undefined);
  };
  /** New things get this style, and so does what is selected. */
  const restyle = (style: Partial<Pick<Ink, 'width' | 'filled'>>) => {
    if (style.width !== undefined) setWidth(style.width);
    if (style.filled !== undefined) setFilled(style.filled);
    if (chosen && chosen.kind !== 'text') replace({ ...chosen, ...style });
  };
  const remove = () => {
    if (!chosen) return;
    change(items.filter((ink) => ink !== chosen));
    setSelected(undefined);
  };

  // ---------------------------------------------------------------- text
  const letterSize = () => Math.round(Math.max(44, Math.min(220, size().width * 0.13)));
  const startTyping = (at: Place) => {
    const letters = letterSize();
    setTyping({ at: { x: at.x, y: at.y - (letters * LINE) / 2 }, size: letters, text: '', font: font() });
  };
  const stopTyping = () => {
    if (!typing) return;
    setTyping(undefined);
    const text = typing.text.trim();
    const others = items.filter((ink) => ink.id !== typing.id);
    if (!text) {
      if (others.length < items.length) change(others);
      return;
    }
    const { at, size: letters } = typing;
    const ink = textInk(typing.id ?? newId(), text, at, letters, typing.font);
    change([...others, ...fitted([ink], size())]);
    setSelected(ink.id);
    setTool('select');
  };
  /** Leaving the field is what puts the text on the board, whether by a key or by a click somewhere else. */
  const leaveField = () => board.current?.focus({ preventScroll: true });
  const retype = (ink: Ink) => {
    const { left, top, bottom } = boxOf(ink);
    setSelected(undefined);
    setTyping({ id: ink.id, at: { x: left, y: top }, size: (bottom - top) / LINE, text: ink.text ?? '', font: font() });
  };

  // ---------------------------------------------------------------- pointer
  const place = (e: { clientX: number; clientY: number }): Place => {
    const box = board.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const under = (p: Place) => items.findLast((ink) => touches(ink, p));
  const press = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || live.current || typing) return;
    const p = place(e);
    if (tool === 'text') return;
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'eraser') return hold({ kind: 'erase', at: p, gone: items.filter((ink) => touches(ink, p)).map((ink) => ink.id) });
    if (tool !== 'select') return hold({ kind: 'draw', from: p, ink: { id: newId(), kind: tool, points: tool === 'pen' ? [p] : [p, p], width, filled } });
    if (chosen && (e.target as Element).closest('[data-handle]')) return hold({ kind: 'resize', from: p, start: chosen, ink: chosen });
    const ink = under(p);
    setSelected(ink?.id);
    if (ink) hold({ kind: 'move', from: p, start: ink, ink });
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const now = live.current;
    if (!now || e.pointerId !== pointer.current) return;
    const p = place(e);
    if (now.kind === 'erase') {
      // A quick sweep skips places, so what lies between counts too.
      const far = Math.ceil(Math.hypot(p.x - now.at.x, p.y - now.at.y) / 6);
      const passed = Array.from({ length: far }, (_, i) => ({ x: now.at.x + ((p.x - now.at.x) * (i + 1)) / far, y: now.at.y + ((p.y - now.at.y) * (i + 1)) / far }));
      const hit = items.filter((ink) => !now.gone.includes(ink.id) && passed.some((q) => touches(ink, q))).map((ink) => ink.id);
      return hold({ ...now, at: p, gone: [...now.gone, ...hit] });
    }
    if (now.kind === 'draw') {
      const { ink, from } = now;
      if (ink.kind !== 'pen') return hold({ ...now, ink: { ...ink, points: [from, e.shiftKey ? straightened(ink.kind, from, p) : p] } });
      const last = ink.points.at(-1)!;
      if (Math.hypot(p.x - last.x, p.y - last.y) > 2.5) hold({ ...now, ink: { ...ink, points: [...ink.points, p] } });
      return;
    }
    const [dx, dy] = [p.x - now.from.x, p.y - now.from.y];
    const box = boxOf(now.start);
    hold({ ...now, ink: now.kind === 'move' ? moved(now.start, dx, dy) : resized(now.start, { x: box.right + dx, y: box.bottom + dy }) });
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    const now = live.current;
    if (now && e.pointerId !== pointer.current) return;
    hold(undefined);
    if (!now) {
      if (tool === 'text' && !typing && e.button === 0) startTyping(place(e));
      return;
    }
    if (now.kind === 'erase') {
      if (now.gone.length) change(items.filter((ink) => !now.gone.includes(ink.id)));
    } else if (now.kind !== 'draw') {
      if (now.ink !== now.start) replace(now.ink);
    } else if (now.ink.kind === 'pen') {
      change([...items, now.ink]);
    } else {
      const box = boxOf(now.ink);
      if (Math.max(box.right - box.left, box.bottom - box.top) < 6) return;
      change([...items, now.ink]);
      setSelected(now.ink.id);
      setTool('select');
    }
  };

  // ---------------------------------------------------------------- the chats form the drawing
  const rearrange = async () => {
    const make = await drawingOf(items, font());
    if (!make(graph.nodes.length)) return notify({ title: 'Your chats couldn’t follow this drawing. Try a larger one.', tone: 'info' });
    setSelected(undefined);
    setPicture(() => make);
  };
  const edit = () => {
    setPicture(undefined);
    board.current?.focus({ preventScroll: true });
  };
  /** One step back. */
  const escape = () => {
    if (typing) leaveField();
    else if (gesture) hold(undefined);
    else if (picture) edit();
    else if (selected !== undefined) setSelected(undefined);
    else onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    if (picture || isTypingTarget(e.target)) return;
    const key = e.key.toLowerCase();
    const mod = e.metaKey || e.ctrlKey;
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    const next = TOOLS.find((t) => t.key === key);
    if (mod && key === 'z') (e.shiftKey ? redo : undo)();
    else if (mod && key === 'y') redo();
    else if (mod && key === 'enter') void (items.length && rearrange());
    else if (mod || e.altKey) return;
    else if (next) choose(next.id);
    else if (chosen && (key === 'delete' || key === 'backspace')) remove();
    else if (chosen && arrow) replace(moved(chosen, arrow[0]! * (e.shiftKey ? 1 : 10), arrow[1]! * (e.shiftKey ? 1 : 10)));
    else if (key === 'enter' && e.target === board.current) {
      // Without a pointer, things start in the middle.
      const { width: w, height: h } = size();
      if (chosen?.kind === 'text') retype(chosen);
      else if (tool === 'text') startTyping({ x: w * 0.2, y: h / 2 });
      else if (tool !== 'select' && tool !== 'eraser' && tool !== 'pen') {
        const ink: Ink = { id: newId(), kind: tool, points: [{ x: w / 2 - 120, y: h / 2 - 90 }, { x: w / 2 + 120, y: h / 2 + 90 }], width, filled };
        change([...items, ink]);
        setSelected(ink.id);
        setTool('select');
      } else return;
    } else return;
    e.preventDefault();
  };
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latest.current(e);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
  useEffect(() => {
    const el = board.current!;
    const watch = new ResizeObserver(() =>
      setHistory((now) => {
        const next = fitted(now.items, { width: el.clientWidth, height: el.clientHeight });
        return next === now.items ? now : { ...now, items: next };
      }),
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const moving = gesture && gesture.kind !== 'erase' ? gesture.ink : undefined;
  const shown = [...items.map((ink) => (ink.id === moving?.id ? moving : ink)), ...(gesture?.kind === 'draw' ? [gesture.ink] : [])].filter((ink) => ink.id !== typing?.id);
  const marked = shown.find((ink) => ink.id === selected);
  const empty = !shown.length && !typing;
  const chats = plural(graph.nodes.filter((n) => n.kind === 'conversation').length, 'chat');

  return (
    <Dialog open onClose={escape} title="Draw with your chats" className="ys-draw" initialFocus={board} dismissOnBackdrop={false}>
      <div className="ys-draw__stage" data-formed={!!picture}>
        <canvas ref={attach} role="img" aria-label={picture ? `Your drawing, made of ${chats}.` : `Your ${chats}, waiting to be arranged.`} />
      </div>
      <div
        ref={board}
        className="ys-draw__board"
        data-tool={tool}
        data-away={!!picture}
        inert={!!picture}
        role="application"
        aria-label="Drawing board"
        aria-describedby="ys-draw-keys"
        tabIndex={0}
        onPointerDown={press}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={(e) => e.pointerId === pointer.current && hold(undefined)}
        onDoubleClick={(e) => {
          const ink = tool === 'select' ? under(place(e)) : undefined;
          if (ink?.kind === 'text') retype(ink);
        }}
      >
        <svg width="100%" height="100%">
          {shown.map((ink) => (
            <InkView key={ink.id} ink={ink} faded={gesture?.kind === 'erase' && gesture.gone.includes(ink.id)} />
          ))}
          {marked && <Selection ink={marked} />}
        </svg>
        {empty && (
          <p className="ys-draw__hint">
            <strong>Write your name or draw something</strong>
            Then press Rearrange and your {chats} move into it.
          </p>
        )}
        {typing && (
          <input
            // The board gave way to this field, so it has the keyboard until the text is done.
            autoFocus
            aria-label="Text"
            className="ys-draw__text"
            maxLength={40}
            value={typing.text}
            style={{ left: typing.at.x, top: typing.at.y, height: typing.size * LINE, fontSize: typing.size, width: textWidth(typing.text || 'a', typing.size, INK_WEIGHT, typing.font) + typing.size * 0.2 }}
            onChange={(e) => setTyping({ ...typing, text: e.target.value })}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                leaveField();
              }
            }}
            onBlur={stopTyping}
          />
        )}
      </div>
      <p id="ys-draw-keys" className="ys-visually-hidden">
        Choose a tool with its letter, then press Enter to place text or a shape in the middle. The arrow keys move what is selected and Delete removes it.
      </p>

      {picture ? (
        <div className="ys-draw__bar ys-draw__go">
          <Button onClick={edit}>Edit drawing</Button>
          <Button variant="primary" autoFocus onClick={() => onDone(picture)}>
            Done
          </Button>
        </div>
      ) : (
        <>
          <div className="ys-draw__bar ys-draw__tools" role="toolbar" aria-label="Drawing tools">
            {TOOLS.map(({ id, name, key, icon }) => (
              <button key={id} type="button" aria-label={name} title={`${name} (${key.toUpperCase()})`} aria-keyshortcuts={key} aria-pressed={tool === id} onClick={() => choose(id)}>
                {icon}
              </button>
            ))}
          </div>
          <div className="ys-draw__bar ys-draw__style" role="group" aria-label="Style">
            {WIDTHS.map((option) => (
              <button
                key={option.name}
                type="button"
                aria-label={`${option.name} lines`}
                title={`${option.name} lines`}
                aria-pressed={(chosen && chosen.kind !== 'text' ? chosen.width : width) === option.width}
                onClick={() => restyle({ width: option.width })}
              >
                <i style={{ '--line': `${option.width / 3.5}px` } as CSSProperties} />
              </button>
            ))}
            <button type="button" aria-label="Fill shapes" title="Fill shapes" aria-pressed={chosen && chosen.kind !== 'text' ? chosen.filled : filled} onClick={() => restyle({ filled: !(chosen && chosen.kind !== 'text' ? chosen.filled : filled) })}>
              <PaintBucket />
            </button>
          </div>
          <div className="ys-draw__bar ys-draw__steps" role="group" aria-label="Changes">
            <IconButton label="Undo" icon={<Undo2 />} disabled={!past.length} onClick={undo} tooltip={false} />
            <IconButton label="Redo" icon={<Redo2 />} disabled={!future.length} onClick={redo} tooltip={false} />
            <IconButton
              label="Clear"
              icon={<Trash2 />}
              disabled={!items.length}
              tooltip={false}
              onClick={() => {
                setSelected(undefined);
                change([]);
              }}
            />
          </div>
          <div className="ys-draw__go">
            <Button variant="primary" size="lg" disabled={!items.length && !typing?.text.trim()} onClick={() => void rearrange()}>
              Rearrange my chats
            </Button>
          </div>
        </>
      )}
      <IconButton className="ys-draw__close" label="Close" icon={<X />} tooltip={false} onClick={onClose} />
    </Dialog>
  );
}

const path = (line: readonly Place[]) => `M${line.map((p) => `${p.x} ${p.y}`).join('L')}`;

function InkView({ ink, faded }: { ink: Ink; faded: boolean }) {
  const { left, top, bottom } = boxOf(ink);
  if (ink.kind === 'text') {
    const size = (bottom - top) / LINE;
    return (
      <text data-ink={ink.kind} data-faded={faded} x={left} y={(top + bottom) / 2 + size * 0.35} fontSize={size} fontWeight={INK_WEIGHT}>
        {ink.text}
      </text>
    );
  }
  const closed = isClosed(ink);
  return (
    <path
      data-ink={ink.kind}
      data-faded={faded}
      d={linesOf(ink).map((line) => path(line) + (closed ? 'Z' : '')).join('')}
      strokeWidth={ink.width}
      fill={closed && ink.filled ? 'currentColor' : 'none'}
    />
  );
}

function Selection({ ink }: { ink: Ink }) {
  // The head of an arrow is wider than its line.
  const { left, right, top, bottom } = boxOf(ink.kind === 'arrow' ? { points: linesOf(ink).flat() } : ink);
  const edge = ink.kind === 'text' ? 4 : ink.width / 2 + 6;
  return (
    <g className="ys-draw__selection">
      <rect data-selection x={left - edge} y={top - edge} width={right - left + edge * 2} height={bottom - top + edge * 2} rx={4} />
      <g data-handle>
        <circle className="ys-draw__reach" cx={right + edge} cy={bottom + edge} r={18} />
        <circle cx={right + edge} cy={bottom + edge} r={7} />
      </g>
    </g>
  );
}
