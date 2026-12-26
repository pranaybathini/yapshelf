import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { dayInWords } from '../../blog/posts';
import { PROVIDER_NAMES } from '../../site/apps';
import { Laptop } from '../Laptop';
import { LogoMark } from '../Logo';
import type { LiveNode } from './from-library';
import { LIVE_GRAPH } from './graph-data';
import { edge, facing, globe, halfway, inLines, isSmall, spotsFor, topicSpots, type Look, type Spot } from './places';

const { nodes, topics } = LIVE_GRAPH;
const CHATS = nodes.filter((n) => n.kind === 'chat').length;
/** Each line once, from the lower position to the higher. */
const LINES = [...new Map(nodes.flatMap((n, a) => n.near.map(({ to, own }) => [`${Math.min(a, to)}-${Math.max(a, to)}`, { a: Math.min(a, to), b: Math.max(a, to), own }] as const))).values()];
/** The chat that is open at first. It has a link of every kind. */
const FIRST = nodes.findIndex((n) => n.name.startsWith('GPS battery'));
/** The size before the browser has said how much room there is. */
const FRAME = { width: 700, height: 540 };
const MOVE_MS = 900;
/** The sphere turns by itself this long and then comes to rest. */
const TURN_MS = 6000;
const TURN = 0.32;
const DRAG = 0.0075;

const ease = (t: number) => 1 - Math.pow(1 - t, 4);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const round = (n: number) => Math.round(n * 100) / 100;
const between = (from: Spot, to: Spot, t: number): Spot => ({ x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), size: mix(from.size, to.size, t), ink: mix(from.ink, to.ink, t) });

function lineInk({ a, b }: { a: number; b: number }, spots: Spot[], chosen?: number): number {
  if (chosen === undefined) return 0.75 * Math.min(spots[a]!.ink, spots[b]!.ink) ** 1.2;
  return a === chosen || b === chosen ? 1 : 0.1;
}
const startOf = facing(nodes[FIRST]!.at);
const FIRST_LOOK: Look = { ...FRAME, ...startOf, chosen: FIRST };
const FIRST_SPOTS = spotsFor(nodes, FIRST_LOOK);

const transform = (s: Spot) => `translate(${round(s.x)} ${round(s.y)}) scale(${round(s.size)})`;
const line = (one: Spot, other: Spot) => `M${round(one.x)} ${round(one.y)}L${round(other.x)} ${round(other.y)}`;

/**
 * The sample library to walk through. Choose a chat and what belongs with it comes around it, or see all of them as
 * a sphere that can be turned. The dots are moved outside React, because all of them move in every frame.
 */
export function LiveGraph() {
  const [chosen, setChosen] = useState<number | undefined>(FIRST);
  const [topic, setTopic] = useState<number>();
  const [active, setActive] = useState<number>();
  const [find, setFind] = useState('');
  const stage = useRef<SVGSVGElement>(null);
  const last = useRef(FIRST);
  const world = useRef(new World());

  useEffect(() => {
    const moving = world.current;
    moving.attach(stage.current!);
    return () => moving.detach();
  }, []);
  useEffect(() => world.current.show({ chosen, topic }), [chosen, topic]);

  const choose = (index: number) => {
    last.current = index;
    setChosen(index);
    setTopic(undefined);
    setActive(undefined);
    setFind('');
  };
  const showAll = (next?: number) => {
    setChosen(undefined);
    setTopic(next);
    setActive(undefined);
    setFind('');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') showAll();
    if ((event.key === 'Enter' || event.key === ' ') && active !== undefined) {
      event.preventDefault();
      choose(active);
    }
    if (!by) return;
    event.preventDefault();
    setActive(((active ?? chosen ?? (by > 0 ? -1 : 0)) + by + nodes.length) % nodes.length);
  };
  const onClick = (event: PointerEvent | React.MouseEvent) => {
    if (world.current.dragged) return;
    const index = (event.target as Element).closest('[data-node]')?.getAttribute('data-node');
    if (index) choose(Number(index));
  };

  const near = useMemo(() => new Set(chosen === undefined ? [] : nodes[chosen]!.near.map((n) => n.to)), [chosen]);
  const found = find.trim() ? nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.name.toLowerCase().includes(find.trim().toLowerCase())) : undefined;

  return (
    <div className="live-graph">
      <Laptop>
        <div className="hero-graph__bar">
          <span className="hero-graph__name" aria-hidden="true">
            <LogoMark size={20} /> YapShelf
          </span>
          <div className="segmented" role="group" aria-label="What the graph shows">
            <button type="button" aria-pressed={chosen !== undefined} onClick={() => choose(last.current)}>
              One chat
            </button>
            <button type="button" aria-pressed={chosen === undefined} onClick={() => showAll()}>
              Show all
            </button>
          </div>
        </div>
        <div className="live-graph__body">
          <svg
            ref={stage}
            className="live-graph__stage"
            data-all={chosen === undefined || undefined}
            viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
            role="listbox"
            aria-label={`${CHATS} sample chats with their projects and tags. Use the arrow keys to go through them and Enter to choose one.`}
            aria-activedescendant={active === undefined ? undefined : `live-${active}`}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onClick={onClick}
            onBlur={() => setActive(undefined)}
          >
            <g className="live-graph__globe" opacity="0" aria-hidden="true">
              <defs>
                <radialGradient id="globe-shade">
                  <stop offset="55%" stopOpacity="0" />
                  <stop offset="100%" stopOpacity="1" />
                </radialGradient>
              </defs>
              <circle fill="url(#globe-shade)" />
              <path />
            </g>
            <g aria-hidden="true">
              {LINES.map((l) => (
                <path
                  key={`${l.a}-${l.b}`}
                  className="live-graph__line"
                  d={line(FIRST_SPOTS[l.a]!, FIRST_SPOTS[l.b]!)}
                  opacity={round(lineInk(l, FIRST_SPOTS, FIRST))}
                  data-own={l.own}
                  data-near={(chosen !== undefined && (l.a === chosen || l.b === chosen)) || undefined}
                />
              ))}
            </g>
            {nodes.map((n, i) => (
              <Dot key={n.name} node={n} index={i} chosen={chosen === i} near={near.has(i)} active={active === i} onActive={setActive} />
            ))}
            <g className="live-graph__topics" aria-hidden="true">
              {topics.map((t) => (
                <text key={t.name} textAnchor="middle" opacity="0">
                  {t.name}
                </text>
              ))}
            </g>
          </svg>

          <div className="live-graph__panel">
            <label className="live-graph__find">
              <span className="visually-hidden">Find in the graph</span>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.5" />
                <path d="m13 13 4.5 4.5" />
              </svg>
              <input type="search" placeholder="Find in graph" value={find} onChange={(e) => setFind(e.target.value)} />
            </label>
            {found ? (
              <Results title={found.length === 1 ? '1 match' : `${found.length} matches`} rows={found.map(({ n, i }) => ({ index: i, note: kindOf(n) }))} onChoose={choose} />
            ) : chosen !== undefined ? (
              <Chosen node={nodes[chosen]!} onChoose={choose} />
            ) : (
              <div className="live-graph__about">
                <p className="live-graph__title" aria-live="polite">
                  {topic === undefined ? `All ${CHATS} chats` : topics[topic]!.name}
                </p>
                <p>{topic === undefined ? 'Drag to turn them. Choose one to see what belongs with it.' : `${topics[topic]!.chats} chats about the same thing, whichever app they came from.`}</p>
                <ul className="live-graph__list" aria-label="Topics">
                  {topics.map((t, i) => (
                    <li key={t.name}>
                      <button type="button" aria-pressed={topic === i} onClick={() => showAll(topic === i ? undefined : i)}>
                        <strong>{t.name}</strong>
                        <span>{t.chats} chats</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </Laptop>
    </div>
  );
}

const kindOf = (n: LiveNode) => (n.kind === 'chat' ? PROVIDER_NAMES[n.app!] : n.kind === 'project' ? 'Project' : 'Tag');

function Chosen({ node, onChoose }: { node: LiveNode; onChoose: (index: number) => void }) {
  return (
    <div className="live-graph__about">
      <p className="live-graph__title" aria-live="polite">
        {node.name}
      </p>
      <p>{node.app ? `${PROVIDER_NAMES[node.app]}, ${dayInWords(node.day!)}` : kindOf(node)}</p>
      {node.start && <p className="live-graph__start">{node.start}</p>}
      <Results title={node.near.length === 1 ? '1 connection' : `${node.near.length} connections`} rows={node.near.map(({ to, why }) => ({ index: to, note: why }))} onChoose={onChoose} />
    </div>
  );
}

function Results({ title, rows, onChoose }: { title: string; rows: { index: number; note: string }[]; onChoose: (index: number) => void }) {
  return (
    <>
      <p className="live-graph__count">{title}</p>
      <ul className="live-graph__list" aria-label={title}>
        {rows.map(({ index, note }) => (
          <li key={index}>
            <button type="button" onClick={() => onChoose(index)}>
              <strong>{nodes[index]!.name}</strong>
              <span>{note}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface DotProps {
  node: LiveNode;
  index: number;
  chosen: boolean;
  near: boolean;
  active: boolean;
  onActive: (index: number | undefined) => void;
}

function Dot({ node, index, chosen, near, active, onActive }: DotProps) {
  const ink = `live-graph__mark ${node.kind === 'chat' ? `app-ink app-ink--${node.app}` : ''}`;
  return (
    <g
      id={`live-${index}`}
      className="live-graph__dot"
      role="option"
      aria-selected={chosen}
      aria-label={`${node.name}, ${kindOf(node)}`}
      data-node={index}
      data-chosen={chosen || undefined}
      data-near={near || undefined}
      data-active={active || undefined}
      transform={transform(FIRST_SPOTS[index]!)}
      opacity={round(FIRST_SPOTS[index]!.ink)}
      onPointerEnter={() => onActive(index)}
      onPointerLeave={() => onActive(undefined)}
    >
      <circle className="live-graph__reach" r="19" />
      {node.kind === 'chat' ? <circle className={ink} r="9" /> : node.kind === 'project' ? <rect className={ink} x="-9" y="-9" width="18" height="18" rx="4.5" /> : <rect className={ink} x="-7.5" y="-7.5" width="15" height="15" rx="2" transform="rotate(45)" />}
      <text textAnchor="middle" aria-hidden="true">
        {inLines(node.name).map((part, i) => (
          <Fragment key={part}>
            {i > 0 && ' '}
            <tspan x="0" y={26 + i * 15}>
              {part}
            </tspan>
          </Fragment>
        ))}
      </text>
    </g>
  );
}

/** Moves the dots and the lines: from where they are to where they belong, and with the sphere while it turns. */
class World {
  /** True from a drag until the next press, so the end of a drag chooses nothing. */
  dragged = false;
  private look: Look = { ...FIRST_LOOK };
  private spots = FIRST_SPOTS;
  private from = FIRST_SPOTS;
  private started = -MOVE_MS;
  private turnFrom?: { yaw: number; pitch: number; to: { yaw: number; pitch: number } };
  private speed = 0;
  private turning = 0;
  private frame = 0;
  private last = 0;
  private stage?: SVGSVGElement;
  private dots: SVGGElement[] = [];
  private lines: SVGPathElement[] = [];
  private names: SVGTextElement[] = [];
  private globe?: SVGGElement;
  /** 0 with one chat in the middle and 1 with all of them on the sphere. */
  private round = 0;
  private roundFrom = 0;
  private size?: ResizeObserver;
  private stop = new AbortController();
  private press?: { x: number; y: number; id: number };

  attach(stage: SVGSVGElement) {
    this.stage = stage;
    this.dots = [...stage.querySelectorAll<SVGGElement>('.live-graph__dot')];
    this.lines = [...stage.querySelectorAll<SVGPathElement>('.live-graph__line')];
    this.names = [...stage.querySelectorAll<SVGTextElement>('.live-graph__topics text')];
    this.globe = stage.querySelector<SVGGElement>('.live-graph__globe')!;
    this.stop = new AbortController();
    this.size = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      if (!width || !height) return;
      this.look = { ...this.look, width, height };
      stage.setAttribute('viewBox', `0 0 ${round(width)} ${round(height)}`);
      stage.toggleAttribute('data-small', isSmall(width));
      this.started = -MOVE_MS;
      this.paint(performance.now());
    });
    this.size.observe(stage);
    const { signal } = this.stop;
    stage.addEventListener('pointerdown', this.onDown, { signal });
    stage.addEventListener('pointermove', this.onMove, { signal });
    for (const name of ['pointerup', 'pointercancel'] as const) stage.addEventListener(name, this.onUp, { signal });
  }

  detach() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.size?.disconnect();
    this.stop.abort();
  }

  show({ chosen, topic }: Pick<Look, 'chosen' | 'topic'>) {
    if (this.look.chosen === chosen && this.look.topic === topic) return;
    const opened = this.look.chosen !== undefined && chosen === undefined;
    this.look = { ...this.look, chosen, topic };
    this.from = this.spots;
    this.roundFrom = this.round;
    this.started = this.calm() ? -MOVE_MS : performance.now();
    this.speed = 0;
    this.turning = 0;
    this.turnFrom = undefined;
    const goal = chosen !== undefined ? nodes[chosen]!.at : topic !== undefined ? topics[topic]!.at : undefined;
    if (goal) {
      const to = facing(goal);
      // The short way round.
      const yaw = this.look.yaw + Math.atan2(Math.sin(to.yaw - this.look.yaw), Math.cos(to.yaw - this.look.yaw));
      if (this.calm()) this.look = { ...this.look, yaw, pitch: to.pitch };
      else this.turnFrom = { yaw: this.look.yaw, pitch: this.look.pitch, to: { yaw, pitch: to.pitch } };
    } else if (opened && !this.calm()) {
      this.turning = performance.now();
    }
    this.run();
  }

  private calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private run() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (now: number) => {
    this.frame = 0;
    const passed = Math.min(50, now - this.last) / 1000;
    this.last = now;
    if (this.turnFrom) {
      const t = ease(Math.min(1, (now - this.started) / MOVE_MS));
      this.look = { ...this.look, yaw: mix(this.turnFrom.yaw, this.turnFrom.to.yaw, t), pitch: mix(this.turnFrom.pitch, this.turnFrom.to.pitch, t) };
      if (t === 1) this.turnFrom = undefined;
    }
    if (this.turning) {
      const left = 1 - (now - this.turning) / TURN_MS;
      if (left <= 0) this.turning = 0;
      else {
        // At full speed for the first two thirds. Then it slows down.
        const speed = TURN * Math.min(1, left * 3);
        // It also comes back upright, however it was tipped.
        this.look = { ...this.look, yaw: this.look.yaw + speed * passed, pitch: this.look.pitch + (0.3 - this.look.pitch) * Math.min(1, passed * 1.5) };
      }
    }
    if (!this.press && Math.abs(this.speed) > 0.02) {
      this.look = { ...this.look, yaw: this.look.yaw + this.speed * passed };
      this.speed *= Math.exp(-2.4 * passed);
    }
    this.paint(now);
    const moving = now - this.started < MOVE_MS || this.turnFrom || this.turning || (!this.press && Math.abs(this.speed) > 0.02);
    if (moving && !document.hidden) this.run();
  };

  private paint(now: number) {
    const { look } = this;
    const t = ease(Math.min(1, Math.max(0, (now - this.started) / MOVE_MS)));
    const goal = spotsFor(nodes, look);
    this.round = mix(this.roundFrom, look.chosen === undefined ? 1 : 0, t);
    this.spots = t === 1 ? goal : goal.map((spot, i) => between(this.from[i]!, spot, t));
    this.dots.forEach((dot, i) => {
      dot.setAttribute('transform', transform(this.spots[i]!));
      dot.setAttribute('opacity', String(round(this.spots[i]!.ink)));
    });
    this.lines.forEach((path, i) => {
      const { a, b } = LINES[i]!;
      path.setAttribute('d', this.round < 0.01 ? line(this.spots[a]!, this.spots[b]!) : this.along(a, b));
      path.setAttribute('opacity', String(round(lineInk(LINES[i]!, this.spots, look.chosen))));
    });
    this.globe!.setAttribute('opacity', String(round(this.round)));
    if (this.round > 0.01) {
      const [circle, rings] = [this.globe!.querySelector('circle')!, this.globe!.querySelector('path')!];
      const { x, y, r } = edge(look);
      for (const [name, value] of Object.entries({ cx: x, cy: y, r })) circle.setAttribute(name, String(round(value)));
      rings.setAttribute('d', globe(look));
    }
    const names = topicSpots(topics, look);
    this.names.forEach((name, i) => {
      const { x, y, ink } = names[i]!;
      const strong = look.chosen === undefined && (look.topic === undefined || look.topic === i) ? Math.max(0, (ink - 0.55) / 0.45) * t : 0;
      name.setAttribute('x', String(round(x)));
      // Above the dots it names.
      name.setAttribute('y', String(round(y - 34)));
      name.setAttribute('opacity', String(round(strong)));
    });
  }

  /** A line that follows the sphere, and gets straight as the sphere goes away. */
  private along(a: number, b: number): string {
    const [one, other] = [this.spots[a]!, this.spots[b]!];
    const [x, y] = [(one.x + other.x) / 2, (one.y + other.y) / 2];
    const top = halfway(nodes[a]!.at, nodes[b]!.at, this.look);
    // The control point of a curve is twice as far out as the curve gets.
    const bend = 2 * this.round;
    return `M${round(one.x)} ${round(one.y)}Q${round(x + (top.x - x) * bend)} ${round(y + (top.y - y) * bend)} ${round(other.x)} ${round(other.y)}`;
  }

  private onDown = (event: globalThis.PointerEvent) => {
    this.dragged = false;
    if (this.look.chosen !== undefined || event.button !== 0) return;
    this.press = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };

  private onMove = (event: globalThis.PointerEvent) => {
    if (!this.press || event.pointerId !== this.press.id) return;
    const [x, y] = [event.clientX - this.press.x, event.clientY - this.press.y];
    if (!this.dragged && Math.hypot(x, y) < 5) return;
    if (!this.dragged) {
      this.dragged = true;
      this.turning = 0;
      this.turnFrom = undefined;
      this.stage!.setPointerCapture(event.pointerId);
    }
    this.press = { ...this.press, x: event.clientX, y: event.clientY };
    this.look = { ...this.look, yaw: this.look.yaw + x * DRAG, pitch: Math.max(-1.2, Math.min(1.2, this.look.pitch + y * DRAG)) };
    this.speed = this.calm() ? 0 : mix(this.speed, x * DRAG * 60, 0.35);
    this.run();
  };

  private onUp = (event: globalThis.PointerEvent) => {
    if (event.pointerId !== this.press?.id) return;
    this.press = undefined;
    this.run();
  };
}
