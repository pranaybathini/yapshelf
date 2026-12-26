import { findsIn } from '@yapshelf/core/finds';
import { diagramOf, topicsDiagram } from '@yapshelf/core/diagram/index';
import { buildGraph, clusterTitle, type KnowledgeGraph } from '@yapshelf/core/graph';
import { isoDay } from '@yapshelf/core/periods';
import { Button, Checkbox, EmptyState, Input, PageHeader, useToast } from '@yapshelf/ui';
import { ChevronLeft, MousePointerClick, Network, Play, Search, SlidersHorizontal, Square } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ImportButton } from '../components/ImportButton';
import { useActions, useLibrary } from '../context';
import { snapshotOf } from '../data/store';
import { monthYear, plural, providerLabel } from '../format';
import { navigate } from '../router';
import { useAppearance } from '../theme';
import { tableDrawing } from './export/charts';
import { ExportButton } from './export/ExportButton';
import type { Choice, Exportable } from './export/exportable';
import { startedAt } from './graph/dates';
import { DrawBoard } from './graph/DrawBoard';
import { Finds } from './graph/Finds';
import { ClusterList, ClusterPanel, LinkPanel, ListingPanel, PickedPanel, SelectedPanel } from './graph/GraphPanel';
import { LookButton, ShapesButton } from './graph/GraphTools';
import { heatTable, type HeatColumns } from './graph/heat-table';
import { Heatmap } from './graph/Heatmap';
import { drawingOf, textInk, type MakeShape } from './graph/ink-shape';
import { shorten } from './graph/labels';
import { lanesOf, type Listing } from './graph/lanes';
import { clusterHues, loadLook, saveLook, VIEWS, type GraphLook, type GraphType, type Palette } from './graph/look';
import { routeOf } from './graph/route';
import { SHAPES, shapePlaces } from './graph/shapes';
import type { Light } from './graph/stage';
import { timelineShape } from './graph/timeline';
import { useStage } from './graph/use-stage';
import { chatsOnly, providerGraph } from './provider-graph';
import './graph.css';

/** What a click on the map does: look at a chat, pick several, or choose the other end of a link. */
type Mode = 'look' | 'pick' | 'link';

interface Picture {
  name: string;
  make: MakeShape;
  /** Made on the drawing board, where it can be changed. */
  drawn?: boolean;
}

const VIEW_NAMES: Record<GraphType, string> = { map: 'Map', timeline: 'Timeline', heatmap: 'Heatmap' };
const EXPORT_NAMES: Record<GraphType, string> = { map: 'graph', timeline: 'timeline', heatmap: 'heatmap' };
const HELP: Record<GraphType, string> = {
  map: 'Drag a dot to move it or the map to look around. Scroll to zoom. Shift-click chats to group or link them.',
  timeline: 'Every chat is at the date you started it. Click one to see what it is linked to. Scroll to zoom.',
  heatmap: 'Choose a number to see the chats behind it.',
};
/** As many rows as fit without scrolling. */
const ROWS = 14;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function GraphView({ initialNode }: { initialNode?: string }) {
  const library = useLibrary();
  const actions = useActions();
  const { notify } = useToast();
  const [appearance] = useAppearance();

  const [show, setShow] = useState({
    projects: true,
    tags: true,
    similar: true,
    archived: !!(initialNode?.startsWith('c:') && library.meta.get(initialNode.slice(2))?.archivedAt),
  });
  const [byProvider, setByProvider] = useState(false);
  const [look, setLook] = useState(loadLook);
  // A link to one chat is about its connections.
  const [view, setView] = useState<GraphType>(initialNode ? 'map' : look.view);
  const [now] = useState(Date.now);
  const [find, setFind] = useState('');
  const [selected, setSelected] = useState(initialNode);
  const [trail, setTrail] = useState<string[]>([]);
  /** The topic, app or group that is open. `was` is its name until the library knows the new one. */
  const [opened, setOpened] = useState<{ label: string; own: boolean; was?: string }>();
  const [listing, setListing] = useState<Listing>();
  const [mode, setMode] = useState<Mode>('look');
  const [picked, setPicked] = useState<string[]>([]);
  const [picture, setPicture] = useState<Picture>();
  const [pictureLines, setPictureLines] = useState(true);
  const [drawing, setDrawing] = useState(false);
  const [playedTo, setPlayedTo] = useState<number>();
  const [columns, setColumns] = useState<HeatColumns>('time');

  const chats = useDeferredValue(library.conversations);
  const baseGraph = useMemo<KnowledgeGraph>(
    () =>
      buildGraph(
        { ...snapshotOf(library), conversations: chats },
        { includeProjects: !byProvider && show.projects, includeTags: !byProvider && show.tags, includeSimilar: show.similar, includeArchived: show.archived },
      ),
    // The library object changes on every table change; only these parts feed the graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chats, library.projects, library.projectConversations, library.meta, show, byProvider],
  );
  // Only chats have a date and an app.
  const graph = useMemo(
    () => (byProvider ? providerGraph(baseGraph, library.conversationsById) : view === 'map' ? baseGraph : chatsOnly(baseGraph)),
    [byProvider, baseGraph, library.conversationsById, view],
  );
  const dates = useMemo(() => startedAt(chats), [chats]);
  const lanes = useMemo(() => (view === 'map' ? [] : lanesOf(graph, ROWS)), [view, graph]);
  // Apps against apps says nothing.
  const heatBy = byProvider ? 'time' : columns;
  const heat = useMemo(() => (view === 'heatmap' ? heatTable(lanes, heatBy, dates, library.conversationsById) : undefined), [view, lanes, heatBy, dates, library.conversationsById]);
  const finds = useMemo(() => (byProvider ? [] : findsIn(baseGraph, chats, now)), [byProvider, baseGraph, chats, now]);
  const nodes = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  /** The selected node, unless a filter has taken it off the map. */
  const node = selected === undefined ? undefined : nodes.get(selected);
  const nodeId = node?.id;
  const named = (label: string | undefined) => graph.clusters.find((c) => c.label === label && (!!c.own === opened?.own || label === opened?.was));
  const cluster = opened && (named(opened.label) ?? named(opened.was));
  const clusterIndex = cluster?.index;
  const pickedNodes = picked.map((id) => nodes.get(id)).filter((n) => n !== undefined);

  const needle = find.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!needle) return [];
    const found = graph.nodes.filter((n) => n.label.toLowerCase().includes(needle));
    // Only chats can be linked or grouped.
    return mode === 'look' ? found : found.filter((n) => n.kind === 'conversation');
  }, [graph, needle, mode]);

  const light = useMemo<Light>(() => {
    const found = matches.length ? new Set(matches.map((n) => n.id)) : undefined;
    if (mode === 'pick') return { rings: new Set(picked), ids: found };
    if (mode === 'link') return { rings: new Set(selected ? [selected] : []), ids: found };
    if (found) return { ids: found };
    // Pictures and charts keep their place. On the map the view goes along.
    const follow = view === 'map' && !picture;
    if (nodeId !== undefined) return { selected: nodeId, follow };
    if (clusterIndex !== undefined) return { ids: new Set(graph.nodes.filter((n) => n.cluster === clusterIndex).map((n) => n.id)), follow };
    if (listing) return { ids: new Set(listing.ids), follow };
    return {};
  }, [mode, picked, selected, matches, nodeId, clusterIndex, listing, graph, picture, view]);
  const arranged = useMemo(
    () => (view === 'timeline' ? timelineShape(graph, lanes, dates) : picture?.make(graph.nodes.length)),
    [view, picture, graph, lanes, dates],
  );

  // ---------------------------------------------------------------- the stage follows the page
  const [stage, attach] = useStage();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useCallback(
    (el: HTMLCanvasElement | null) => {
      canvas.current = el;
      return attach(el);
    },
    [attach],
  );
  useEffect(() => {
    stage.current?.setLook(look);
  }, [stage, look]);
  useEffect(() => {
    stage.current?.setGraph(graph, dates, byProvider);
  }, [stage, graph, dates, byProvider]);
  useEffect(() => {
    stage.current?.setShape(arranged, pictureLines);
  }, [stage, arranged, pictureLines, graph]);
  useEffect(() => {
    stage.current?.setLight(light);
  }, [stage, light]);
  useEffect(() => {
    stage.current?.repaint();
  }, [stage, appearance]);

  // ---------------------------------------------------------------- what you can do
  const select = (id: string | undefined) => {
    setTrail(id && nodeId && id !== nodeId ? [...trail.slice(-49), nodeId] : id ? trail : []);
    setSelected(id);
    if (id) setFind('');
    if (!id && initialNode) navigate({ name: 'graph' });
  };
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
  const close = () => {
    setOpened(undefined);
    setListing(undefined);
  };
  const changeLook = (next: GraphLook) => {
    setLook(next);
    saveLook(next);
  };
  const changeView = (next: GraphType) => {
    if (playedTo !== undefined) stage.current?.stop();
    if (next === 'heatmap') leaveMode();
    setPicture(undefined);
    setListing(undefined);
    setView(next);
    changeLook({ ...look, view: next });
  };
  /** Dots are needed to click on. */
  const needDots = () => view === 'heatmap' && changeView('map');
  const pick = (ids: string[]) => {
    needDots();
    setPicked(ids);
    setMode('pick');
  };
  const leaveMode = () => {
    setMode('look');
    setPicked([]);
    setFind('');
  };
  const isChat = (id: string) => nodes.get(id)?.kind === 'conversation';

  /** A click on a dot, or on its name in the list of matches. */
  const choose = (id: string | undefined, more = false) => {
    if (mode === 'link') {
      if (!id || !node || id === nodeId) return;
      if (!isChat(id)) return notify({ title: 'Only chats can be linked', tone: 'info' });
      const other = nodes.get(id)!;
      void actions.linkChats(node.ref, other.ref).then(leaveMode, () => undefined);
      return;
    }
    if (mode === 'pick') {
      if (id && isChat(id)) toggle(id);
      return;
    }
    if (more && id && isChat(id)) return pick([...new Set([...(nodeId && isChat(nodeId) ? [nodeId] : []), id])]);
    if (!id) close();
    select(id);
  };
  const arrange = (next: Picture) => {
    if (!next.make(graph.nodes.length)) return notify({ title: 'That leaves nothing to fill. Try something larger.', tone: 'info' });
    select(undefined);
    close();
    if (view !== 'map') changeView('map');
    setPicture(next);
  };
  const write = async (word: string) => {
    const { fontFamily } = getComputedStyle(canvas.current!);
    // Letters are easier to read without the links across them.
    setPictureLines(false);
    arrange({ name: `“${word}”`, make: await drawingOf([textInk(1, word, { x: 0, y: 0 }, 150, fontFamily)], fontFamily) });
  };
  /** What is selected, with a name for it. */
  const partOfGraph = (): { label: string; ids: ReadonlySet<string> } | undefined => {
    if (mode === 'pick' && picked.length) return { label: plural(picked.length, 'picked chat'), ids: new Set(picked) };
    if (matches.length) return { label: `${plural(matches.length, 'match', 'matches')} for “${shorten(needle, 24)}”`, ids: new Set(matches.map((n) => n.id)) };
    if (node) return { label: `${shorten(node.label, 40)} and its links`, ids: new Set([node.id, ...graph.edges.flatMap((e) => (e.a === node.id ? [e.b] : e.b === node.id ? [e.a] : []))]) };
    if (cluster) return { label: clusterTitle(cluster), ids: new Set(graph.nodes.filter((n) => n.cluster === cluster.index).map((n) => n.id)) };
    if (listing) return { label: listing.title, ids: new Set(listing.ids) };
  };
  const exportable = (palette: Palette): Exportable => {
    // A part of the history is no picture of the graph. Who exports it while it plays wants the video.
    const playing = playedTo !== undefined;
    if (playing) stage.current?.stop();
    const name = VIEW_NAMES[view];
    if (heat) {
      const rows = lanes.map((lane, i) => ({ label: lane.label, values: heat.cells[i]!.map((ids) => ids.length) }));
      return {
        name,
        draw: ({ clear }) => tableDrawing({ title: name, clear, palette }, heat.columns.map((c) => c.short), rows),
        rows: () => [[byProvider ? 'provider' : 'topic', ...heat.columns.map((c) => c.full)], ...rows.map((r) => [r.label, ...r.values.map(String)])],
      };
    }
    const drawn = stage.current!;
    const part = partOfGraph();
    const options = ({ part: only, rest, names, clear }: Choice) => ({ title: 'YapShelf graph', rest, names, clear, ...(only && { only: part?.ids }) });
    const source = { title: 'YapShelf graph', placeOf: drawn.placeOf, colourOf: drawn.colourOf, chats: library.conversationsById };
    return {
      name: picture?.name ?? (view === 'map' ? 'Graph' : name),
      part: part?.label,
      groups: byProvider ? 'provider' : 'topic',
      // The names in a timeline are those of its rows.
      ...(view === 'map' && { names: !picture }),
      ...(playing && { first: 'mp4' }),
      draw: (choice) => drawn.forFile(options(choice)),
      film: (choice) => drawn.filmFor({ ...options(choice), clear: false }),
      diagram: (choice) => {
        const only = choice.part ? part?.ids : undefined;
        if (!choice.topics) return diagramOf(graph, source, only);
        const has = (id: string) => !only || only.has(id);
        return topicsDiagram({ ...graph, nodes: graph.nodes.filter((n) => has(n.id)), edges: graph.edges.filter((e) => has(e.a) && has(e.b)) }, source);
      },
      ...(view === 'timeline' && {
        rows: (choice) => [
          ['chat', 'topic', 'app', 'date'],
          ...lanes
            .flatMap((lane) => lane.nodes.map((n) => ({ n, topic: lane.label, date: dates.get(n.ref) ?? 0 })))
            .filter(({ n }) => !choice.part || part?.ids.has(n.id))
            .sort((a, b) => a.date - b.date)
            .map(({ n, topic, date }) => [n.label, topic, providerLabel(library.conversationsById.get(n.ref)!.provider), isoDay(date)]),
        ],
      }),
    };
  };
  const play = () => {
    select(undefined);
    needDots();
    setPicture(undefined);
    close();
    stage.current?.play();
  };

  const showAll = () => {
    close();
    select(undefined);
    canvas.current?.focus({ preventScroll: true });
  };
  /** The list that the selected node was chosen from, or the node before it. */
  const goBack = () => {
    setSelected(trail.at(-1));
    setTrail(trail.slice(0, -1));
  };
  /** One step back: out of a mode, a picture or a selection. */
  const back = () => {
    if (mode !== 'look') leaveMode();
    else if (playedTo !== undefined) stage.current?.stop();
    else if (node && (cluster || listing)) select(undefined);
    else if (node || cluster || listing) showAll();
    else setPicture(undefined);
  };
  const latest = useRef({ back });
  useEffect(() => {
    latest.current = { back };
    stage.current?.hear({
      click: choose,
      open: (id) => mode === 'look' && navigate(routeOf(nodes.get(id)!)),
      box: (ids) => pick([...new Set([...picked, ...ids.filter(isChat)])]),
      played: (date) => setPlayedTo(date),
    });
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open], [role="dialog"]')) latest.current.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The list you chose from is gone once a node is selected, so the keyboard goes on from the node's name.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (nodeId !== undefined && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [nodeId, mode]);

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

  const conversations = graph.nodes.filter((n) => n.kind === 'conversation').length;
  const links = node ? graph.edges.filter((e) => e.a === node.id || e.b === node.id).length : 0;
  const own = graph.clusters.filter((c) => c.own);
  const topics = plural(graph.clusters.length - own.length, byProvider ? 'provider' : 'topic');
  const hues = clusterHues(graph, look.colour, byProvider);
  const kind = byProvider ? 'provider' : cluster?.own ? 'group' : 'topic';

  const status =
    mode === 'link' && node ? (
      <>
        <span>Click a chat to link it to “{node.label}” or choose it in the list.</span>
        <Button size="sm" onClick={leaveMode}>
          Cancel
        </Button>
      </>
    ) : playedTo !== undefined ? (
      <strong>{monthYear(playedTo)}</strong>
    ) : picture ? (
      <>
        <strong>{picture.name}</strong>
        <Checkbox label="Lines" checked={pictureLines} onChange={(e) => setPictureLines(e.target.checked)} />
        {picture.drawn && (
          <Button size="sm" onClick={() => setDrawing(true)}>
            Edit drawing
          </Button>
        )}
        <Button size="sm" onClick={() => setPicture(undefined)}>
          Back to the graph
        </Button>
      </>
    ) : node || cluster || listing ? (
      <>
        {node && (trail.length > 0 || cluster || listing) && (
          <Button size="sm" icon={<ChevronLeft />} onClick={goBack}>
            Back
          </Button>
        )}
        <Button size="sm" onClick={showAll}>
          Show all
        </Button>
      </>
    ) : null;

  return (
    <div className="ys-graph-page">
      <header className="ys-graph-header">
        <h1>Graph</h1>
        <p>
          {plural(conversations, 'chat')} · {plural(graph.edges.length, 'link')} · {topics}
          {own.length > 0 && ` · ${plural(own.length, 'group')}`}
        </p>
        <div className="ys-segmented" role="group" aria-label="Type of graph">
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => changeView(v)}>
              {VIEW_NAMES[v]}
            </button>
          ))}
        </div>
        <div className="ys-graph-tools" role="toolbar" aria-label="Graph tools">
          <Button size="sm" icon={<MousePointerClick />} aria-pressed={mode === 'pick'} onClick={() => (mode === 'pick' ? leaveMode() : pick(nodeId && isChat(nodeId) ? [nodeId] : []))}>
            Pick chats
          </Button>
          <ShapesButton
            onShape={(id) => arrange({ name: SHAPES.find((s) => s.id === id)!.name, make: (n) => shapePlaces(id, n) })}
            onWord={(word) => void write(word)}
            onDraw={() => setDrawing(true)}
          />
          {!calm() &&
            (playedTo === undefined ? (
              <Button size="sm" icon={<Play />} onClick={play} title="Watch your chats appear in the order you had them">
                Play
              </Button>
            ) : (
              <Button size="sm" icon={<Square />} onClick={() => stage.current?.stop()}>
                Stop
              </Button>
            ))}
          <Button
            size="sm"
            aria-pressed={byProvider}
            onClick={() => {
              close();
              setByProvider(!byProvider);
            }}
          >
            By provider
          </Button>
          <LookButton look={look} onChange={changeLook} />
          <ExportButton what={EXPORT_NAMES[view]} source={exportable} />
        </div>
      </header>

      <div className="ys-graph">
        <div className="ys-graph__stage" data-view={view}>
          <canvas
            ref={canvasRef}
            className="ys-graph__canvas"
            role="img"
            tabIndex={0}
            style={view === 'heatmap' ? { visibility: 'hidden' } : undefined}
            aria-describedby="graph-help"
            aria-label={`${view === 'timeline' ? 'Timeline' : 'Map'} of ${plural(conversations, 'chat')} in ${topics}. ${node ? `${node.label} is selected, with ${plural(links, 'link')}. ` : ''}The same information is listed beside it.`}
          />
          {heat && (
            <Heatmap
              lanes={lanes}
              table={heat}
              by={heatBy}
              onBy={(next) => {
                setColumns(next);
                setListing(undefined);
              }}
              rows={byProvider ? 'Providers' : 'Topics'}
              picked={listing}
              onPick={(cell) => {
                select(undefined);
                close();
                setListing(cell);
              }}
            />
          )}
          <div className="ys-graph__status" role="status" aria-label="Map mode">
            {status}
          </div>
          {view !== 'heatmap' && <div className="ys-graph__zoom" role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom in" onClick={() => stage.current?.zoom(1.4)}>
              +
            </button>
            <button type="button" aria-label="Zoom out" onClick={() => stage.current?.zoom(1 / 1.4)}>
              −
            </button>
            <button type="button" onClick={() => stage.current?.fit()}>
              Fit
            </button>
          </div>}
          {view === 'map' && !picture && (
            <div className="ys-graph__key">
              {look.colour === 'age' && (
                <span>
                  Oldest <i className="ys-graph__scale" /> newest
                </span>
              )}
              <span>● Chats</span>
              {!byProvider && show.projects && <span>■ Projects</span>}
              {!byProvider && show.tags && <span>◆ Tags</span>}
            </div>
          )}
        </div>

        <aside className="ys-graph__side" aria-label={byProvider ? 'Graph details and providers' : 'Graph details and topics'}>
          {mode !== 'link' && (
            <div className="ys-graph__find">
              <Search size={16} />
              <Input
                label="Find in graph"
                hideLabel
                type="search"
                placeholder="Find in graph"
                value={find}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches[0]) choose(matches[0].id);
                  if (e.key === 'Escape' && find) {
                    e.preventDefault();
                    setFind('');
                  }
                }}
                onChange={(e) => {
                  setFind(e.target.value);
                  if (mode !== 'look') return;
                  setTrail([]);
                  setSelected(undefined);
                }}
              />
            </div>
          )}
          {mode !== 'link' && matches.length > 0 && (
            <section aria-label="Matches">
              <h2 className="ys-section__title">{plural(matches.length, 'match', 'matches')}</h2>
              <ul className="ys-topics">
                {matches.slice(0, 12).map((n) => (
                  <li key={n.id}>
                    <button type="button" aria-pressed={mode === 'pick' ? picked.includes(n.id) : undefined} onClick={() => choose(n.id)}>
                      <span className="ys-topics__label">{n.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {mode !== 'link' && needle && !matches.length && (
            <p role="status" className="ys-muted ys-small">
              No matches. Try another name or change the filters.
            </p>
          )}

          {mode === 'pick' ? (
            <PickedPanel picked={pickedNodes} groups={own.map((c) => c.label)} onDrop={toggle} onDone={leaveMode} />
          ) : mode === 'link' && node ? (
            <LinkPanel graph={graph} node={node} find={find} onFind={setFind} onChoose={choose} onCancel={leaveMode} />
          ) : node ? (
            <SelectedPanel
              graph={graph}
              node={node}
              heading={heading}
              onSelect={select}
              onPoint={(id) => stage.current?.point(id)}
              onLink={() => {
                needDots();
                setFind('');
                setMode('link');
              }}
              onGroup={() => pick([node.id])}
            />
          ) : cluster ? (
            <ClusterPanel
              key={`${cluster.label} ${cluster.own}`}
              graph={graph}
              cluster={cluster}
              kind={kind}
              onSelect={select}
              onRenamed={(name) => setOpened(name === undefined ? undefined : { label: name, own: true, was: cluster.label })}
            />
          ) : listing ? (
            <ListingPanel key={listing.title} listing={listing} nodes={nodes} onSelect={select} />
          ) : (
            <>
              {finds.length > 0 && (
                <Finds finds={finds} onSelect={select} onOpen={setListing} />
              )}
              {!byProvider && (
                <ClusterList
                  id="graph-groups"
                  title="Your groups"
                  clusters={own}
                  hues={hues}
                  empty="None yet. Choose Pick chats to make one."
                  onOpen={(c) => setOpened({ label: c.label, own: true })}
                />
              )}
              <ClusterList
                id="graph-topics"
                title={byProvider ? 'Providers' : 'Topics'}
                clusters={graph.clusters.filter((c) => !c.own)}
                hues={hues}
                empty={byProvider ? 'No conversations match these filters.' : 'Topics appear once conversations are connected.'}
                onOpen={(c) => setOpened({ label: c.label, own: false })}
              />
            </>
          )}

          <details className="ys-graph__filters">
            <summary>
              <SlidersHorizontal size={15} /> Map filters
            </summary>
            <fieldset>
              <legend className="ys-visually-hidden">Show on map</legend>
              {view === 'map' && !byProvider && (
                <>
                  <Checkbox label="Projects" checked={show.projects} onChange={(e) => setShow({ ...show, projects: e.target.checked })} />
                  <Checkbox label="Tags" checked={show.tags} onChange={(e) => setShow({ ...show, tags: e.target.checked })} />
                </>
              )}
              <Checkbox label="Similar subjects" checked={show.similar} onChange={(e) => setShow({ ...show, similar: e.target.checked })} />
              <Checkbox label="Archived conversations" checked={show.archived} onChange={(e) => setShow({ ...show, archived: e.target.checked })} />
            </fieldset>
          </details>
          <p id="graph-help" className="ys-graph__help">
            {graph.edges.length || byProvider ? '' : 'No connections yet. Link chats yourself, add tags or projects or save more on the same subjects. '}
            {HELP[view]}
          </p>
        </aside>
      </div>
      {drawing && (
        <DrawBoard
          graph={graph}
          dates={dates}
          byProvider={byProvider}
          look={look}
          onClose={() => setDrawing(false)}
          onDone={(make) => {
            setDrawing(false);
            leaveMode();
            setPictureLines(false);
            arrange({ name: 'Your drawing', make, drawn: true });
          }}
        />
      )}
    </div>
  );
}
