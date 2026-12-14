import { buildGraph, layoutGraph, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';
import { Checkbox, EmptyState, Input, PageHeader } from '@yapshelf/ui';
import { Network } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLibrary } from '../context';
import { snapshotOf } from '../data/store';
import { formatNumber, plural } from '../format';
import { href, navigate } from '../router';

interface View {
  k: number;
  x: number;
  y: number;
}

interface Palette {
  text: string;
  muted: string;
  line: string;
  surface: string;
  accent: string;
}

function readPalette(el: HTMLElement): Palette {
  const css = getComputedStyle(el);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return { text: get('--ys-text', '#222'), muted: get('--ys-text-3', '#888'), line: get('--ys-border-strong', '#ccc'), surface: get('--ys-surface', '#fff'), accent: get('--ys-accent-base', '#a18a67') };
}

/** One mid-tone per topic that reads on both the light and the dark themes. */
const clusterColor = (cluster: number) => (cluster < 0 ? 'hsl(40 6% 56%)' : `hsl(${(cluster * 137.508 + 24) % 360} 44% 56%)`);
const radius = (n: GraphNode) => (n.kind === 'conversation' ? 3.5 + Math.min(6, Math.sqrt(n.weight) / 9) : 5 + Math.min(8, n.weight * 0.9));

function routeOf(n: GraphNode) {
  if (n.kind === 'conversation') return { name: 'conversations', id: n.ref } as const;
  if (n.kind === 'project') return { name: 'project', id: n.ref, tab: 'overview' } as const;
  return { name: 'conversations', tag: n.ref } as const;
}

/** The library as a map: conversations close together when they share projects, tags or subject matter. */
export function GraphView() {
  const library = useLibrary();
  const [show, setShow] = useState({ projects: true, tags: true, similar: true, archived: false });
  const [find, setFind] = useState('');
  const [focus, setFocus] = useState<number>();
  const [hover, setHover] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const deferredConversations = useDeferredValue(library.conversations);

  const graph = useMemo<KnowledgeGraph>(
    () =>
      buildGraph(
        { ...snapshotOf(library), conversations: deferredConversations },
        { includeProjects: show.projects, includeTags: show.tags, includeSimilar: show.similar, includeArchived: show.archived },
      ),
    // The library object changes on every table change; only these parts feed the graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deferredConversations, library.projects, library.projectConversations, library.meta, show],
  );
  const positions = useMemo(() => new Map(layoutGraph(graph).map((p) => [p.id, p])), [graph]);
  const nodesById = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const neighbours = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const e of graph.edges) {
      (map.get(e.a) ?? map.set(e.a, new Set()).get(e.a)!).add(e.b);
      (map.get(e.b) ?? map.set(e.b, new Set()).get(e.b)!).add(e.a);
    }
    return map;
  }, [graph]);

  const needle = find.trim().toLowerCase();
  const matches = useMemo(() => (needle ? graph.nodes.filter((n) => n.label.toLowerCase().includes(needle)) : []), [graph, needle]);
  const matchSet = useMemo(() => new Set(matches.map((n) => n.id)), [matches]);

  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(280, el.clientWidth), h: Math.max(360, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [graph.nodes.length]);

  const fitFor = useCallback(
    (ids?: Set<string>): View => {
      const pts = graph.nodes.filter((n) => !ids || ids.has(n.id)).map((n) => positions.get(n.id)!).filter(Boolean);
      if (!pts.length) return { k: 1, x: size.w / 2, y: size.h / 2 };
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = Math.min(2.5, 0.88 * Math.min(size.w / Math.max(40, x1 - x0), size.h / Math.max(40, y1 - y0)));
      return { k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k };
    },
    [graph, positions, size],
  );
  // The whole graph, fitted. What you pan or zoom to replaces it until the graph or window changes.
  const fitted = useMemo(() => fitFor(), [fitFor]);
  const [moved, setMoved] = useState<{ base: View; view: View }>();
  const view = moved && moved.base === fitted ? moved.view : fitted;
  const fittedRef = useRef(fitted);
  useEffect(() => {
    fittedRef.current = fitted;
  }, [fitted]);
  // Reads the view as it is when the change is applied, so handlers registered once never use an old one.
  const setView = useCallback((next: (v: View) => View) => {
    setMoved((m) => {
      const base = fittedRef.current;
      return { base, view: next(m && m.base === base ? m.view : base) };
    });
  }, []);
  const fit = (ids?: Set<string>) => {
    const next = fitFor(ids);
    setView(() => next);
  };

  const lit = useMemo(() => {
    const active = hover ?? selected;
    if (!active) return undefined;
    return new Set([active, ...(neighbours.get(active) ?? [])]);
  }, [hover, selected, neighbours]);

  // Draw.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = size.w * dpr;
    el.height = size.h * dpr;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const pal = readPalette(el);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);
    const dimmed = (n: GraphNode) => (focus !== undefined && n.cluster !== focus) || (lit !== undefined && !lit.has(n.id)) || (needle !== '' && !matchSet.has(n.id));

    ctx.lineWidth = 1.2 / view.k;
    for (const e of graph.edges) {
      const a = positions.get(e.a)!;
      const b = positions.get(e.b)!;
      const na = nodesById.get(e.a)!;
      const nb = nodesById.get(e.b)!;
      const faded = dimmed(na) || dimmed(nb);
      ctx.globalAlpha = faded ? 0.07 : e.kind === 'similar' ? 0.45 + e.weight * 0.45 : 0.7;
      ctx.strokeStyle = pal.line;
      ctx.setLineDash(e.kind === 'similar' ? [4 / view.k, 3 / view.k] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const n of graph.nodes) {
      const p = positions.get(n.id)!;
      const r = radius(n);
      ctx.globalAlpha = dimmed(n) ? 0.12 : 1;
      ctx.fillStyle = clusterColor(n.cluster);
      ctx.beginPath();
      if (n.kind === 'conversation') ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      else if (n.kind === 'project') ctx.rect(p.x - r, p.y - r, r * 2, r * 2);
      else {
        ctx.moveTo(p.x, p.y - r * 1.2);
        ctx.lineTo(p.x + r * 1.1, p.y + r * 0.8);
        ctx.lineTo(p.x - r * 1.1, p.y + r * 0.8);
        ctx.closePath();
      }
      ctx.fill();
      if (n.id === selected || n.id === hover) {
        ctx.lineWidth = 2 / view.k;
        ctx.strokeStyle = pal.text;
        ctx.stroke();
      }
    }
    // Labels: hubs and the node in focus always, conversations once you have zoomed in.
    ctx.globalAlpha = 1;
    ctx.font = `${12 / view.k}px ${getComputedStyle(el).fontFamily}`;
    ctx.textBaseline = 'middle';
    for (const n of graph.nodes) {
      const show = n.id === hover || n.id === selected || matchSet.has(n.id) || (n.kind !== 'conversation' && view.k > 0.5) || (view.k > 1.6 && !dimmed(n));
      if (!show) continue;
      const p = positions.get(n.id)!;
      const text = n.label.length > 38 ? `${n.label.slice(0, 37)}…` : n.label;
      ctx.fillStyle = pal.surface;
      ctx.globalAlpha = 0.75;
      const w = ctx.measureText(text).width;
      ctx.fillRect(p.x + radius(n) + 2 / view.k, p.y - 8 / view.k, w + 6 / view.k, 16 / view.k);
      ctx.globalAlpha = dimmed(n) && n.id !== hover ? 0.4 : 1;
      ctx.fillStyle = pal.text;
      ctx.fillText(text, p.x + radius(n) + 5 / view.k, p.y);
    }
    ctx.globalAlpha = 1;
  }, [graph, positions, nodesById, size, view, focus, lit, hover, selected, needle, matchSet]);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - view.x) / view.k, y: (clientY - rect.top - view.y) / view.k };
  };
  const nodeAt = (clientX: number, clientY: number): GraphNode | undefined => {
    const w = toWorld(clientX, clientY);
    let best: GraphNode | undefined;
    let bestD = Infinity;
    for (const n of graph.nodes) {
      const p = positions.get(n.id)!;
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      if (d < Math.max(radius(n) + 3, 8 / view.k) && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  };

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  // Wheel zoom needs a non-passive listener so the page does not scroll as well.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setView((v) => {
        const k = Math.min(6, Math.max(0.1, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [graph.nodes.length, setView]);

  const zoomBy = (f: number) => setView((v) => {
    const k = Math.min(6, Math.max(0.1, v.k * f));
    return { k, x: size.w / 2 - ((size.w / 2 - v.x) / v.k) * k, y: size.h / 2 - ((size.h / 2 - v.y) / v.k) * k };
  });

  const conversations = graph.nodes.filter((n) => n.kind === 'conversation').length;
  const focusNode = selected ? nodesById.get(selected) : undefined;

  if (!library.conversations.length) {
    return (
      <div className="ys-page">
        <PageHeader title="Graph" />
        <EmptyState icon={<Network />} title="Nothing to map yet" description="Save a few conversations and this page shows how they connect through projects, tags and shared subject matter." />
      </div>
    );
  }

  return (
    <div className="ys-graph-page">
      <PageHeader title="Graph" description="Conversations sit close together when they share projects, tags or subject matter. Worked out on this device." />
      <div className="ys-graph">
        <div className="ys-graph__stage" ref={wrap}>
          <canvas
            ref={canvas}
            className="ys-graph__canvas"
            style={{ width: size.w, height: size.h }}
            role="img"
            aria-label={`Map of ${plural(conversations, 'conversation')} in ${plural(graph.clusters.length, 'topic')}. The same information is listed beside it.`}
            onPointerDown={(e) => {
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, moved: false };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d) {
                const dx = e.clientX - d.x;
                const dy = e.clientY - d.y;
                if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
                if (d.moved) {
                  d.x = e.clientX;
                  d.y = e.clientY;
                  setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
                }
              } else setHover(nodeAt(e.clientX, e.clientY)?.id);
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (d && !d.moved) setSelected(nodeAt(e.clientX, e.clientY)?.id);
            }}
            onPointerLeave={() => setHover(undefined)}
            onDoubleClick={(e) => {
              const n = nodeAt(e.clientX, e.clientY);
              if (n) navigate(routeOf(n));
            }}
          />
          <div className="ys-graph__zoom" role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.3)}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.3)}>−</button>
            <button type="button" onClick={() => { setFocus(undefined); setSelected(undefined); fit(); }}>Fit</button>
          </div>
          {!graph.edges.length ? <p className="ys-graph__hint">No connections yet. Add tags or projects, or save more conversations on the same subjects.</p> : null}
        </div>

        <aside className="ys-graph__side" aria-label="Graph controls and topics">
          <Input label="Find in graph" hideLabel type="search" placeholder="Find a conversation, project or tag" value={find} onChange={(e) => setFind(e.target.value)} />
          <fieldset className="ys-graph__toggles">
            <legend className="ys-section__title">Show</legend>
            <Checkbox label="Projects" checked={show.projects} onChange={(e) => setShow({ ...show, projects: e.target.checked })} />
            <Checkbox label="Tags" checked={show.tags} onChange={(e) => setShow({ ...show, tags: e.target.checked })} />
            <Checkbox label="Similar subject (dashed)" checked={show.similar} onChange={(e) => setShow({ ...show, similar: e.target.checked })} />
            <Checkbox label="Archived conversations" checked={show.archived} onChange={(e) => setShow({ ...show, archived: e.target.checked })} />
          </fieldset>

          {focusNode ? (
            <section className="ys-graph__selected" aria-label="Selected">
              <p className="ys-section__title">{focusNode.kind === 'conversation' ? 'Conversation' : focusNode.kind === 'project' ? 'Project' : 'Tag'}</p>
              <p className="ys-graph__name">{focusNode.label}</p>
              <p className="ys-muted ys-small">{plural(neighbours.get(focusNode.id)?.size ?? 0, 'connection')}</p>
              <a className="ys-button ys-button--secondary ys-button--sm" href={href(routeOf(focusNode))}>
                Open
              </a>
            </section>
          ) : null}

          <section aria-labelledby="gr-topics">
            <h2 id="gr-topics" className="ys-section__title">
              Topics
            </h2>
            {graph.clusters.length ? (
              <ol className="ys-topics">
                {graph.clusters.map((c) => (
                  <li key={c.index}>
                    <button
                      type="button"
                      aria-pressed={focus === c.index}
                      onClick={() => {
                        const next = focus === c.index ? undefined : c.index;
                        setFocus(next);
                        fit(next === undefined ? undefined : new Set(graph.nodes.filter((n) => n.cluster === next).map((n) => n.id)));
                      }}
                    >
                      <span className="ys-topics__dot" style={{ background: clusterColor(c.index) }} aria-hidden="true" />
                      <span className="ys-topics__label">{c.label}</span>
                      <span className="ys-topics__n">{formatNumber(c.conversations)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ys-muted ys-small">Topics appear once conversations are connected.</p>
            )}
          </section>

          {matches.length ? (
            <section aria-label="Matches">
              <h2 className="ys-section__title">{plural(matches.length, 'match')}</h2>
              <ul className="ys-topics">
                {matches.slice(0, 12).map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => { setSelected(n.id); fit(new Set([n.id, ...(neighbours.get(n.id) ?? [])])); }}>
                      <span className="ys-topics__label">{n.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className="ys-muted ys-small">Drag to move, scroll to zoom, click to select, double-click to open. Circles are conversations, squares projects, triangles tags.</p>
        </aside>
      </div>
    </div>
  );
}
