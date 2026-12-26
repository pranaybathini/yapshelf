import { PROVIDER_NAMES } from '../../site/apps';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LogoMark } from '../Logo';
import { Laptop } from '../Laptop';
import type { Layout } from './from-library';
import { HERO_GRAPH } from './graph-data';

type View = 'app' | 'topic';

const { chats, links, topics, wide, tall } = HERO_GRAPH;
const MOVE_MS = 1700;
/** How much of the move is spent waiting for the chats before. */
const STAGGER = 0.35;
const APPS = wide.shelves.length;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => 1 - Math.pow(1 - t, 4);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const round = (n: number) => Math.round(n * 10) / 10;

/** How far one chat has come, when the whole move is at `progress`. The oldest chat leaves first. */
const share = (progress: number, index: number) => ease(clamp((progress - (index / chats.length) * STAGGER) / (1 - STAGGER)));

const around = (index: number) => links.flatMap(({ a, b }) => (a === index ? [b] : b === index ? [a] : []));

/**
 * The sample library, first as books on a shelf for each app and then as the graph the app makes of them.
 * It moves once by itself. Under reduced motion it shows the graph without moving.
 */
export function HeroGraph() {
  const [view, setView] = useState<View>('app');
  const [progress, setProgress] = useState(0);
  const [chosen, setChosen] = useState<number>();
  const at = useRef(0);
  const frame = useRef(0);

  const show = (next: View, now = false) => {
    setView(next);
    cancelAnimationFrame(frame.current);
    const from = at.current;
    const to = next === 'topic' ? 1 : 0;
    const started = performance.now();
    const step = (time: number) => {
      const t = now ? 1 : clamp((time - started) / MOVE_MS);
      at.current = mix(from, to, t);
      setProgress(at.current);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const start = setTimeout(() => show('topic', calm()), calm() ? 0 : 1900);
    return () => {
      clearTimeout(start);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const pick = (next: View) => {
    if (next !== view) show(next, calm());
    setChosen(undefined);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') setChosen(undefined);
    if (!by) return;
    event.preventDefault();
    setChosen(((chosen ?? (by > 0 ? -1 : 0)) + by + chats.length) % chats.length);
  };

  return (
    <div className="hero-graph">
      <Laptop>
        <div className="hero-graph__bar">
          <span className="hero-graph__name" aria-hidden="true">
            <LogoMark size={20} /> YapShelf
          </span>
          <div className="segmented" role="group" aria-label="Arrange the sample chats">
            <button type="button" aria-pressed={view === 'app'} onClick={() => pick('app')}>
              By app
            </button>
            <button type="button" aria-pressed={view === 'topic'} onClick={() => pick('topic')}>
              By topic
            </button>
          </div>
        </div>
        {/* One for a laptop and one for a phone. The style shows the one that fits. */}
        <Picture name="wide" layout={wide} progress={progress} chosen={chosen} onChoose={setChosen} onKeyDown={onKeyDown} />
        <Picture name="tall" layout={tall} progress={progress} chosen={chosen} onChoose={setChosen} onKeyDown={onKeyDown} />
      </Laptop>
      <p className="hero-graph__said" aria-live="polite">
        {chosen === undefined ? (
          view === 'app' ? `${chats.length} sample chats in ${APPS} apps` : `The same ${chats.length} chats, joined by topic`
        ) : (
          <>
            <strong>{chats[chosen]!.title}</strong> from {PROVIDER_NAMES[chats[chosen]!.app]}, joined to {around(chosen).length === 1 ? 'one other chat' : `${around(chosen).length} other chats`}
          </>
        )}
      </p>
    </div>
  );
}

interface PictureProps {
  name: 'wide' | 'tall';
  layout: Layout;
  progress: number;
  chosen: number | undefined;
  onChoose: (index: number | undefined) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

function Picture({ name, layout, progress, chosen, onChoose, onKeyDown }: PictureProps) {
  const dot = name === 'tall' ? 34 : 32;
  const spots = chats.map((c, i) => {
    const t = share(progress, i);
    const [shelf, place] = [layout.shelf[i]!, layout.place[i]!];
    // A book stands on the shelf; a dot has its centre at its place.
    const tall = 56 + ((c.title.length * 7) % 23);
    return { x: mix(shelf[0], place[0], t), y: mix(shelf[1] - tall / 2, place[1], t), width: mix(34, dot, t), height: mix(tall, dot, t), round: mix(4, dot / 2, t) };
  });
  const near = chosen === undefined ? undefined : new Set([chosen, ...around(chosen)]);
  const shelfInk = round(1 - clamp(progress * 3));
  const lineInk = clamp((progress - 0.72) / 0.28);
  return (
    <svg
      className={`hero-graph__picture hero-graph__picture--${name}`}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="listbox"
      aria-label={`${chats.length} sample chats from ${APPS} apps. Use the arrow keys to go through them.`}
      aria-activedescendant={chosen === undefined ? undefined : `${name}-chat-${chosen}`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => onChoose(undefined)}
      onPointerLeave={() => onChoose(undefined)}
    >
      {shelfInk > 0 && (
        <g className="hero-graph__shelves" opacity={shelfInk} aria-hidden="true">
          {layout.shelves.map((s) => (
            <g key={s.app}>
              {/* A phone has one shelf on each level, with room for the name at its end. */}
              <text x={name === 'tall' ? s.x + layout.plank : s.x} y={name === 'tall' ? s.y - 34 : s.y + 12} textAnchor={name === 'tall' ? 'end' : undefined}>
                {PROVIDER_NAMES[s.app]}
              </text>
              <path d={`M${s.x} ${s.y + 1}h${layout.plank}`} />
            </g>
          ))}
        </g>
      )}
      {lineInk > 0 && (
        <g className="hero-graph__links" opacity={round(lineInk)} aria-hidden="true">
          {links.map(({ a, b, own }) => (
            <path
              key={`${a}-${b}`}
              d={`M${round(spots[a]!.x)} ${round(spots[a]!.y)}L${round(spots[b]!.x)} ${round(spots[b]!.y)}`}
              data-own={own}
              data-far={near && a !== chosen && b !== chosen ? true : undefined}
              data-near={near && (a === chosen || b === chosen) ? true : undefined}
            />
          ))}
        </g>
      )}
      {spots.map((s, i) => (
        <g key={chats[i]!.title} id={`${name}-chat-${i}`} role="option" aria-selected={chosen === i} aria-label={`${chats[i]!.title}, ${PROVIDER_NAMES[chats[i]!.app]}`} onPointerEnter={() => onChoose(i)} onPointerDown={() => onChoose(i)} data-far={near && !near.has(i) ? true : undefined}>
          <circle className="hero-graph__reach" cx={round(s.x)} cy={round(s.y)} r="34" />
          <rect
            className={`app-ink app-ink--${chats[i]!.app}`}
            x={round(s.x - s.width / 2)}
            y={round(s.y - s.height / 2)}
            width={round(s.width)}
            height={round(s.height)}
            rx={round(s.round)}
            data-on={chosen === i || undefined}
          />
        </g>
      ))}
      {shelfInk > 0 && (
        <path className="hero-graph__bands" opacity={shelfInk} aria-hidden="true" d={spots.map((s) => `M${round(s.x - s.width / 2)} ${round(s.y - s.height / 2 + 13)}h${round(s.width)}`).join('')} />
      )}
      {lineInk > 0 && (
        <g className="hero-graph__topics" opacity={round(lineInk)} aria-hidden="true">
          {topics.map((t, i) => {
            const { at, below } = layout.labels[i]!;
            return (
              <text key={t.name} x={at[0]} y={at[1]} textAnchor="middle" data-below={below}>
                {t.name}
              </text>
            );
          })}
        </g>
      )}
    </svg>
  );
}
