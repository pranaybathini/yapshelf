import { useAppearance } from '../theme';
import { drawContours } from './contour';
import { GraphFocus } from './GraphFocus';
import { buildGraph, layoutGraph, type GraphNode, type KnowledgeGraph } from '@yapshelf/core/graph';
import { Checkbox, EmptyState, Input, PageHeader } from '@yapshelf/ui';
import { Box, Layers2, Network, SlidersHorizontal, Search, ChevronRight, ChevronLeft } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ImportButton } from '../components/ImportButton';
import { useLibrary } from '../context';
import { snapshotOf } from '../data/store';
import { formatNumber, plural } from '../format';
import { href, navigate } from '../router';

import { initialOrbit, projectScene, spatialLayout, topicScene } from './graph-camera';
import { createLighting } from './graph-lighting';
import './graph.css';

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
  return {
    text: get('--ys-text', '#222'),
    muted: get('--ys-text-3', '#888'),
    line: get('--ys-border-strong', '#ccc'),
    surface: get('--ys-surface', '#fff'),
    accent: get('--ys-accent-base', '#a18a67'),
  };
}

/** One mid-tone per topic that reads on both the light and the dark themes. */
const hueFor = (cluster: number) => (cluster < 0 ? 199 : [209, 158, 29, 265, 353, 188, 51][cluster % 7]!);
const nodeHue = (node: GraphNode) => (node.kind === 'project' ? 37 : node.kind === 'tag' ? 166 : hueFor(node.cluster));
const clusterColor = (cluster: number) => `hsl(${hueFor(cluster)} 53% 49%)`;
const baseRadius = (n: GraphNode) =>
  n.kind === 'conversation' ? 6 + Math.min(5, Math.sqrt(n.weight) / 10) : 9 + Math.min(5, n.weight * 0.7);

function routeOf(n: GraphNode) {
  if (n.kind === 'conversation') return { name: 'conversations', id: n.ref } as const;
  if (n.kind === 'project') return { name: 'project', id: n.ref, tab: 'overview' } as const;
  return { name: 'conversations', tag: n.ref } as const;
}

/** The library as a map: conversations close together when they share projects, tags or subject matter. */
export function GraphView({ initialNode, preview = false }: { initialNode?: string; preview?: boolean }) {
  const library = useLibrary();
  const [appearance] = useAppearance();
  const [trail, setTrail] = useState<string[]>([]);
  const [show, setShow] = useState({
    projects: true,
    tags: true,
    similar: true,
    archived: !!(initialNode?.startsWith('c:') && library.meta.get(initialNode.slice(2))?.archivedAt),
  });
  const [find, setFind] = useState('');
  const [focus, setFocus] = useState<number>();
  const [hover, setHover] = useState<string>();
  const [selected, setSelected] = useState(initialNode);
  const deferredConversations = useDeferredValue(library.conversations);

  const graph = useMemo<KnowledgeGraph>(
    () =>
      buildGraph(
        { ...snapshotOf(library), conversations: preview ? deferredConversations.slice(0, 80) : deferredConversations },
        { includeProjects: show.projects, includeTags: show.tags, includeSimilar: show.similar, includeArchived: show.archived },
      ),
    // The library object changes on every table change; only these parts feed the graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deferredConversations, library.projects, library.projectConversations, library.meta, show, preview],
  );
  const [spatial, setSpatial] = useState(true);

  const [orbit, setOrbit] = useState(initialOrbit);
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState({ w: 800, h: 560 });
  const batch = size.w < 610 ? 4 : 7;
  const paged = !preview && graph.nodes.length > 85 && graph.clusters.length > 0;
  const grouped = paged && !all && focus === undefined;
  const currentPage = Math.max(0, Math.min(page, Math.ceil(graph.clusters.length / batch) - 1));
  const layout = useMemo(() => {
    if (grouped) return topicScene(graph, currentPage * batch, batch);
    const nodes = focus === undefined ? graph.nodes : graph.nodes.filter((n) => n.cluster === focus);
    const ids = new Set(nodes.map((n) => n.id));
    const edges = graph.edges.filter((e) => ids.has(e.a) && ids.has(e.b));
    return { scene: spatialLayout(layoutGraph({ ...graph, nodes, edges }), edges), hubs: new Map<string, string>() };
  }, [graph, grouped, currentPage, batch, focus]);
  const { scene, hubs } = layout;

  const overview = useMemo(() => projectScene(scene, spatial ? initialOrbit : undefined), [scene, spatial]);
  const projected = useMemo(() => projectScene(scene, spatial ? orbit : undefined), [scene, spatial, orbit]);
  const positions = useMemo(() => new Map(projected.map((p) => [p.id, p])), [projected]);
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
  const matches = useMemo(
    () => (needle ? graph.nodes.filter((n) => n.label.toLowerCase().includes(needle)) : []),
    [graph, needle],
  );
  const matchSet = useMemo(() => new Set(matches.map((n) => n.id)), [matches]);

  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(280, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [graph.nodes.length]);

  const fitFor = useCallback(
    (points: typeof projected, ids?: Set<string>): View => {
      const pts = ids ? points.filter((p) => ids.has(p.id)) : points;
      if (!pts.length) return { k: 1, x: size.w / 2, y: size.h / 2 };
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = Math.min(
        grouped ? Math.min(size.h, size.w) / 300 : preview ? 2.1 : 4.25,
        (preview ? 0.66 : 0.72) * Math.min(size.w / Math.max(40, x1 - x0), size.h / Math.max(40, y1 - y0)),
      );
      return { k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k };
    },
    [size, preview, grouped],
  );
  // The whole graph, fitted. What you pan or zoom to replaces it until the graph or window changes.
  const fitted = useMemo(
    () =>
      fitFor(
        overview,
        initialNode && nodesById.has(initialNode) ? new Set([initialNode, ...(neighbours.get(initialNode) ?? [])]) : undefined,
      ),
    [fitFor, overview, initialNode, nodesById, neighbours],
  );
  const [moved, setMoved] = useState<{ base: View; view: View }>();
  const view = moved && moved.base === fitted ? moved.view : fitted;
  const radius = useCallback(
    (node: GraphNode) =>
      Math.min((hubs.has(node.id) ? 13 : 9) / view.k, hubs.has(node.id) ? 12 : baseRadius(node) * (spatial ? 0.83 : 1)),
    [spatial, hubs, view.k],
  );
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

  const lit = useMemo(() => {
    const active = hover ?? selected;
    if (!active) return undefined;
    return new Set([active, ...(neighbours.get(active) ?? [])]);
  }, [hover, selected, neighbours]);

  const lighting = useRef<ReturnType<typeof createLighting>>(undefined);
  useEffect(() => {
    if (!spatial || !graph.nodes.length) return;
    const renderer = createLighting();
    lighting.current = renderer;
    return () => {
      renderer?.dispose();
      lighting.current = undefined;
    };
  }, [spatial, graph.nodes.length]);

  // Draw.
  useEffect(() => {
    const el = canvas.current;
    if (!el || (selected && nodesById.has(selected))) return;
    const dpr = Math.max(window.devicePixelRatio || 1, spatial && size.w * size.h < 950000 ? 2 : 1);
    if (el.width !== Math.round(size.w * dpr)) el.width = Math.round(size.w * dpr);
    if (el.height !== Math.round(size.h * dpr)) el.height = Math.round(size.h * dpr);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const pal = readPalette(el);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);
    const dimmed = (n: GraphNode) =>
      (focus !== undefined && n.cluster !== focus) ||
      (lit !== undefined && !lit.has(n.id)) ||
      (needle !== '' && !matchSet.has(n.id));

    if (grouped)
      for (const id of hubs.keys()) {
        const p = positions.get(id)!;
        const n = nodesById.get(id)!;
        drawContours(ctx, p.x, p.y, 94 * p.scale, n.cluster, nodeHue(n), view.k);
      }
    ctx.lineWidth = 1.2 / view.k;
    for (const e of graph.edges) {
      const a = positions.get(e.a)!;
      const b = positions.get(e.b)!;
      if (!a || !b) continue;
      const na = nodesById.get(e.a)!;
      const nb = nodesById.get(e.b)!;
      if (grouped && na.cluster !== nb.cluster && !hover) continue;
      const faded = dimmed(na) || dimmed(nb);
      ctx.globalAlpha = faded ? 0.07 : e.kind === 'similar' ? 0.45 + e.weight * 0.45 : 0.7;
      if (!hover && projected.length > 85) ctx.globalAlpha *= grouped ? 0.72 : 0.34;
      ctx.strokeStyle = faded ? pal.line : grouped ? clusterColor(na.cluster) : pal.muted;
      if (spatial && !grouped && !faded && projected.length < 180) {
        const link = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        link.addColorStop(0, `hsl(${nodeHue(na)} 90% 75%)`);
        link.addColorStop(0.5, '#a8bee7');
        link.addColorStop(1, `hsl(${nodeHue(nb)} 90% 75%)`);
        ctx.strokeStyle = link;
      }
      ctx.setLineDash(e.kind === 'similar' && !grouped ? [4 / view.k, 3 / view.k] : []);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const solids = lighting.current?.render({
      points: projected,
      nodes: nodesById,
      dimmed,
      radius,
      hue: nodeHue,
      view,
      orbit,
      width: size.w,
      height: size.h,
      dpr,
    });
    el.dataset.renderer = solids ? 'webgl2' : 'canvas';
    for (const p of solids ? [] : projected) {
      const n = nodesById.get(p.id)!;
      const r = radius(n) * p.scale;
      ctx.globalAlpha = dimmed(n) ? 0.12 : Math.min(1, p.scale * 0.94);
      const nodeColor = (lightness: number) => `hsl(${nodeHue(n)} 56% ${lightness}%)`;
      ctx.fillStyle = spatial ? nodeColor(60) : clusterColor(n.cluster);
      if (spatial && r * view.k >= 4) {
        const shading = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, 0, p.x, p.y, r * 1.2);
        shading.addColorStop(0, nodeColor(71));
        shading.addColorStop(0.6, nodeColor(55));
        shading.addColorStop(1, nodeColor(40));
        ctx.fillStyle = shading;
      }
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
    if (solids) {
      ctx.save();
      ctx.resetTransform();
      ctx.globalAlpha = 1;
      ctx.drawImage(solids, 0, 0);
      ctx.restore();
      for (const id of new Set([selected, hover])) {
        const point = id && positions.get(id);
        if (!point) continue;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pal.text;
        ctx.lineWidth = 1.5 / view.k;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius(nodesById.get(point.id)!) * point.scale * 1.35 + 3 / view.k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Labels: hubs and the node in focus always, conversations once you have zoomed in.
    ctx.globalAlpha = 1;
    ctx.font = `${12 / view.k}px ${getComputedStyle(el).fontFamily}`;
    ctx.textBaseline = 'middle';
    const activeId = hover ?? selected;
    const active = activeId ? nodesById.get(activeId) : undefined;
    const candidates = active ? [active, ...graph.nodes.filter((n) => n !== active)] : graph.nodes;
    const labels: { left: number; right: number; y: number }[] = [];
    const height = 17 / view.k;
    for (const n of candidates) {
      if (!positions.has(n.id)) continue;
      if (grouped && n !== active) continue;
      const show =
        n === active ||
        matchSet.has(n.id) ||
        ((!preview || n.kind !== 'conversation' || graph.nodes.length < 4) &&
          !dimmed(n) &&
          (view.k > 1.6 || (n.kind !== 'conversation' && view.k > 0.5)));
      if (!show) continue;
      const p = positions.get(n.id)!;
      const label = n.label;
      const max = size.w < 480 ? 22 : 38;
      const text = label.length > max ? label.slice(0, max - 1) + '…' : label;
      const width = ctx.measureText(text).width + 6 / view.k;
      const offset = radius(n) * p.scale * 1.25 + 4 / view.k;
      const rightOfNode = p.x + offset;
      const y = focus !== undefined ? p.y + 23 / view.k : p.y;
      const left =
        focus !== undefined
          ? Math.max(-view.x / view.k + 3, Math.min(p.x - width / 2, (size.w - view.x) / view.k - width - 3))
          : (rightOfNode + width) * view.k + view.x < size.w
            ? rightOfNode
            : p.x - offset - width;
      const right = left + width;
      if (
        right * view.k + view.x < 0 ||
        left * view.k + view.x > size.w ||
        y * view.k + view.y < 0 ||
        y * view.k + view.y > size.h
      )
        continue;
      if (labels.some((box) => left < box.right && right > box.left && Math.abs(y - box.y) < height)) continue;
      labels.push({ left, right, y });
      ctx.fillStyle = pal.surface;
      ctx.globalAlpha = 0.95;
      ctx.fillRect(left, y - height / 2, width, height);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.text;
      ctx.fillText(text, left + 3 / view.k, y);
    }
    ctx.globalAlpha = 1;
  }, [
    graph,
    appearance,
    projected,
    positions,
    nodesById,
    radius,
    orbit,
    spatial,
    preview,
    size,
    view,
    focus,
    lit,
    hover,
    selected,
    needle,
    matchSet,
    grouped,
    hubs,
    batch,
  ]);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - view.x) / view.k, y: (clientY - rect.top - view.y) / view.k };
  };
  const nodeAt = (clientX: number, clientY: number): GraphNode | undefined => {
    const w = toWorld(clientX, clientY);
    let nearest: GraphNode | undefined;
    let best = Infinity;
    for (let i = projected.length - 1; i >= 0; i--) {
      const p = projected[i]!;
      const n = nodesById.get(p.id)!;
      const distance = Math.hypot(p.x - w.x, p.y - w.y);
      if (distance < best && distance < Math.max(radius(n) * p.scale * 1.15 + 3, 8 / view.k)) {
        best = distance;
        nearest = n;
      }
    }
    return nearest;
  };

  const [rotating, setRotating] = useState(false);
  useEffect(() => {
    if (!rotating || !spatial) return;
    let frame: number;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(50, now - last);
      if (delta >= 30) {
        setOrbit((current) => ({ ...current, yaw: current.yaw + delta * 0.00024 }));
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [rotating, spatial]);

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  // Wheel zoom needs a non-passive listener so the page does not scroll as well.
  useEffect(() => {
    const el = canvas.current;
    if (!el || preview) return;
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
  }, [graph.nodes.length, setView, preview]);

  const zoomBy = (f: number) =>
    setView((v) => {
      const k = Math.min(6, Math.max(0.1, v.k * f));
      return { k, x: size.w / 2 - ((size.w / 2 - v.x) / v.k) * k, y: size.h / 2 - ((size.h / 2 - v.y) / v.k) * k };
    });

  const conversations = graph.nodes.filter((n) => n.kind === 'conversation').length;
  const focusNode = selected ? nodesById.get(selected) : undefined;

  if (!library.conversations.length) {
    return (
      <div className="ys-page">
        <PageHeader title="Graph" />
        <EmptyState
          icon={<Network />}
          title="Nothing to map yet"
          action={<ImportButton>Import conversations</ImportButton>}
          description="Save a few conversations and this page shows how they connect through projects, tags and shared subject matter."
        />
      </div>
    );
  }

  const selectNode = (id?: string) => {
    setRotating(false);
    setHover(undefined);
    setTrail([]);
    setSelected(id);
    if (id) setFind('');
    if (!id && initialNode) navigate({ name: 'graph' });
  };
  const reset = () => {
    setFocus(undefined);
    setOrbit(initialOrbit);
    setRotating(false);
    setMoved(undefined);
    setHover(undefined);
  };
  const stage = (
    <div className="ys-graph__stage" ref={wrap}>
      {grouped &&
        !focusNode &&
        Array.from(hubs, ([id, label], idx) => {
          const earlier = Array.from(hubs.keys()).slice(0, idx);

          const p = positions.get(id)!;
          const n = nodesById.get(id)!;
          const x = p.x * view.k + view.x;
          const y = (p.y + 86 * p.scale) * view.k + view.y;
          if (x < 0 || x > size.w || y < 0 || y > size.h - 24) return null;
          if (
            earlier.some((key) => {
              const prev = positions.get(key)!;
              return (
                Math.abs((prev.y + 86 * prev.scale) * view.k + view.y - y) < 34 &&
                Math.abs(prev.x - p.x) * view.k < Math.min(size.w * 0.32, 195)
              );
            })
          )
            return null;
          return (
            <button
              key={id}
              className="ys-atlas-caption"
              title={'Explore ' + label}
              style={{ left: Math.max(70, Math.min(size.w - 70, x)), top: y }}
              onClick={() => {
                reset();
                setFocus(n.cluster);
              }}
            >
              <span>{label}</span>
              <ChevronRight size={13} />
            </button>
          );
        })}

      {focusNode && !preview && (
        <GraphFocus
          key={focusNode.id}
          graph={graph}
          node={focusNode}
          open={href(routeOf(focusNode))}
          select={(id) => {
            setTrail((old) => [...old.slice(-49), focusNode.id]);
            setSelected(id);
          }}
          previous={
            trail.length
              ? () => {
                  setSelected(trail.at(-1));
                  setTrail(trail.slice(0, -1));
                }
              : undefined
          }
          back={() => {
            reset();
            selectNode();
          }}
        />
      )}
      {paged && !focusNode && (
        <div className="ys-topic-pages">
          {grouped && (
            <>
              <button
                aria-label="Previous topics"
                disabled={!currentPage}
                onClick={() => {
                  reset();
                  setPage(currentPage - 1);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <span>
                Topics {currentPage * batch + 1}–{Math.min((currentPage + 1) * batch, graph.clusters.length)}
              </span>
              <button
                aria-label="Next topics"
                disabled={(currentPage + 1) * batch >= graph.clusters.length}
                onClick={() => {
                  reset();
                  setPage(currentPage + 1);
                }}
              >
                <ChevronRight size={15} />
              </button>
            </>
          )}
          <button
            onClick={() => {
              reset();
              setAll(grouped);
            }}
          >
            {grouped ? 'All nodes' : 'Overview'}
          </button>
        </div>
      )}
      {!preview && !focusNode && (
        <div className="ys-map-mode" role="group" aria-label="Graph view">
          <button type="button" aria-pressed={spatial} onClick={() => setSpatial(true)}>
            <Box />
            3D
          </button>
          <button
            type="button"
            aria-pressed={!spatial}
            onClick={() => {
              setRotating(false);
              setSpatial(false);
            }}
          >
            <Layers2 />
            2D
          </button>
          {spatial && (
            <button type="button" aria-pressed={rotating} onClick={() => setRotating(!rotating)}>
              {rotating ? 'Pause' : 'Orbit'}
            </button>
          )}
        </div>
      )}
      <canvas
        ref={canvas}
        className="ys-graph__canvas"
        style={{ width: size.w, height: size.h }}
        role="img"
        hidden={!!focusNode}
        tabIndex={focusNode ? -1 : 0}
        aria-describedby="graph-gestures"
        onKeyDown={(e) => {
          const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!step) return;
          e.preventDefault();
          const [dx, dy] = step;
          if (spatial && !e.shiftKey) setOrbit((o) => ({ yaw: o.yaw + dx! * 0.16, pitch: o.pitch + dy! * 0.16 }));
          else setView((v) => ({ ...v, x: v.x + dx! * 28, y: v.y + dy! * 28 }));
        }}
        aria-label={`Map of ${plural(conversations, 'conversation')} in ${plural(graph.clusters.length, 'topic')}. ${preview ? 'Open the graph to browse connections.' : 'The same information is listed beside it.'}`}
        onPointerDown={(e) => {
          setRotating(false);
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
              if (spatial && !e.shiftKey) setOrbit((o) => ({ yaw: o.yaw + dx * 0.008, pitch: o.pitch - dy * 0.008 }));
              else setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
            }
          } else setHover(nodeAt(e.clientX, e.clientY)?.id);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) {
            const node = nodeAt(e.clientX, e.clientY);
            if (preview && node) navigate({ name: 'graph', node: node.id });
            else selectNode(node?.id);
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onPointerLeave={() => setHover(undefined)}
        onDoubleClick={(e) => {
          const n = nodeAt(e.clientX, e.clientY);
          if (n) navigate(routeOf(n));
        }}
      />
      {!preview && !focusNode && (
        <div className="ys-graph__zoom" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.3)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.3)}>
            −
          </button>
          <button
            type="button"
            onClick={() => {
              setRotating(false);
              setFocus(undefined);
              setSelected(undefined);
              setOrbit(initialOrbit);
              setView(() => fitFor(overview));
            }}
          >
            Fit
          </button>
        </div>
      )}
      {!preview && !focusNode && (
        <div className="ys-map-key" aria-label="Node shapes">
          <span>● Chats</span>
          <span>■ Projects</span>
          <span>{spatial ? '◆' : '▲'} Tags</span>
        </div>
      )}
      {!preview && !graph.edges.length ? (
        <p className="ys-graph__hint">
          No connections yet. Add tags or projects, or save more conversations on the same subjects.
        </p>
      ) : null}
    </div>
  );
  if (preview)
    return (
      <div className="ys-map-preview">
        {stage}
        <a href={href({ name: 'graph' })}>Explore graph ↗</a>
        <span id="graph-gestures">{library.conversations.length > 80 ? 'Latest 80 chats · ' : ''}Drag to rotate</span>
      </div>
    );

  return (
    <div className="ys-graph-page">
      <div className="ys-atlas-header">
        <h1>Graph</h1>
        <p>
          {plural(conversations, 'conversation')} <span>·</span> {plural(graph.edges.length, 'connection')} <span>·</span>{' '}
          {plural(graph.clusters.length, 'topic')}
        </p>
      </div>
      <div className="ys-graph">
        {stage}
        <aside className="ys-graph__side" aria-label="Graph controls and topics">
          <div className="ys-atlas-find">
            <Search size={16} />
            <Input
              label="Find in graph"
              hideLabel
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches[0]) selectNode(matches[0].id);
                if (e.key === 'Escape') setFind('');
              }}
              type="search"
              placeholder="Find in graph"
              value={find}
              onChange={(e) => {
                setFind(e.target.value);
                setTrail([]);
                setSelected(undefined);
              }}
            />
          </div>
          {focus !== undefined && !focusNode && !needle && (
            <section aria-label="In this topic">
              <h2 className="ys-section__title">{graph.clusters[focus]?.label}</h2>
              <ul className="ys-topics">
                {graph.nodes
                  .filter((n) => n.cluster === focus)
                  .map((n) => (
                    <li key={n.id}>
                      <button onClick={() => selectNode(n.id)}>{n.label}</button>
                    </li>
                  ))}
              </ul>
            </section>
          )}
          {focusNode ? (
            <section className="ys-graph__selected" aria-label="Selected">
              <p className="ys-section__title">
                {focusNode.kind === 'conversation' ? 'Conversation' : focusNode.kind === 'project' ? 'Project' : 'Tag'}
              </p>
              <p className="ys-graph__name">{focusNode.label}</p>
              {focusNode.kind === 'conversation' && (
                <p className="ys-atlas-excerpt">
                  {library.conversationsById
                    .get(focusNode.ref)
                    ?.messages.find((m) => m.role === 'user')
                    ?.content.slice(0, 280)}
                </p>
              )}
              <p className="ys-muted ys-small">{plural(neighbours.get(focusNode.id)?.size ?? 0, 'connection')}</p>
              <a className="ys-button ys-button--secondary ys-button--sm" href={href(routeOf(focusNode))}>
                Open
              </a>
              <ul className="ys-node-links" aria-label="Connected nodes">
                {graph.edges
                  .filter((e) => e.a === focusNode.id || e.b === focusNode.id)
                  .map((edge) => {
                    const other = nodesById.get(edge.a === focusNode.id ? edge.b : edge.a)!;
                    const why =
                      edge.kind === 'similar' ? 'Similar wording' : edge.kind === 'tag' ? 'Tag membership' : 'Project membership';
                    return (
                      <li key={other.id}>
                        <a href={href({ name: 'graph', node: other.id })}>
                          <small>{why}</small>
                          {other.label}
                        </a>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ) : null}

          {matches.length ? (
            <section aria-label="Matches">
              <h2 className="ys-section__title">{plural(matches.length, 'match', 'matches')}</h2>
              <ul className="ys-topics">
                {matches.slice(0, 12).map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        selectNode(n.id);
                      }}
                    >
                      <span className="ys-topics__label">{n.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {needle && !matches.length ? (
            <p role="status" className="ys-muted ys-small">
              No matches. Try another name or change the filters.
            </p>
          ) : null}
          <details className="ys-atlas-filters" open={needle.length > 0 || undefined}>
            <summary>
              <SlidersHorizontal size={15} /> Map filters
            </summary>
            <fieldset className="ys-graph__toggles">
              <legend className="ys-section__title">Show on map</legend>
              <Checkbox
                label="Projects"
                checked={show.projects}
                onChange={(e) => setShow({ ...show, projects: e.target.checked })}
              />
              <Checkbox label="Tags" checked={show.tags} onChange={(e) => setShow({ ...show, tags: e.target.checked })} />
              <Checkbox
                label="Similar subjects"
                checked={show.similar}
                onChange={(e) => setShow({ ...show, similar: e.target.checked })}
              />
              <Checkbox
                label="Archived conversations"
                checked={show.archived}
                onChange={(e) => setShow({ ...show, archived: e.target.checked })}
              />
            </fieldset>
          </details>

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
                        reset();
                        setSelected(undefined);
                        setFocus(next);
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

          <p id="graph-gestures" className="ys-map-help">
            {spatial ? 'Drag or use arrow keys to orbit. Hold Shift to pan.' : 'Drag or use arrow keys to pan.'} Scroll to zoom.
            Select a node to see its connections.
          </p>
        </aside>
      </div>
    </div>
  );
}
