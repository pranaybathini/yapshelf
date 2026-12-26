import { isoDay } from '@yapshelf/core/periods';
import type { Provider } from '@yapshelf/core/schema';
import { libraryWords, wordDetail, wordLinks, type Who } from '@yapshelf/core/words';
import { Button, Input, Select } from '@yapshelf/ui';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLibrary } from '../../context';
import { formatNumber, plural, providerLabel } from '../../format';
import { navigate } from '../../router';
import { cloudDrawing, tableDrawing } from '../export/charts';
import { ExportButton } from '../export/ExportButton';
import { HUES, mix, type Palette } from '../graph/look';
import { Cloud, layOut, useStage } from './Cloud';
import { layOutGraph } from './graph';
import { resetHiddenWords, useHiddenWords } from './hidden';
import { WordTimeline, wordTimes } from './Timeline';
import { WordPanel, WordsOverview } from './WordPanel';
import { WordTable } from './WordTable';
import './words.css';

const DAY = 86_400_000;
const SIDES: [Who | undefined, string][] = [
  [undefined, 'Everyone'],
  ['you', 'You'],
  ['ai', 'The AI'],
];
const TIMES = [
  { value: '', label: 'Any time' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 3 months' },
  { value: '365', label: 'Last 12 months' },
];
const LEAN = [
  { who: 'you', label: 'You say it more' },
  { who: 'ai', label: 'The AI says it more' },
] as const;
const MORE = 100;
/** More than this is a wall of words. The list has them all. */
const MOST_IN_CLOUD = 450;
/** The ties of more words than this cross too much to follow. */
const MOST_IN_GRAPH = 140;
const VIEWS = { cloud: 'Cloud', graph: 'Graph', timeline: 'Timeline', list: 'List' } as const;
type View = keyof typeof VIEWS;

/** The same colours as on the page: the chart colour, darkened or lightened towards the text so it can be read. */
const leanColour = (palette: Palette, who: Who) => mix(palette.text, palette.hues[HUES.indexOf(who === 'you' ? 'sky' : 'clay')]!, 0.62);

/** The word cloud with room for detail: many more words, who says them, and everything about the one you choose. */
export function WordsTab({ word }: { word?: string }) {
  const library = useLibrary();
  const conversations = useDeferredValue(library.conversations);
  const [now] = useState(() => Date.now());
  const [who, setWho] = useState<Who>();
  const [app, setApp] = useState('');
  const [days, setDays] = useState('');
  const [find, setFind] = useState('');
  const [view, setView] = useState<View>('cloud');
  const [more, setMore] = useState(0);
  const hidden = useHiddenWords();
  const { ref, stage } = useStage();
  const narrow = !!stage && stage.width < 560;
  const first = (view === 'graph' ? (narrow ? 26 : 60) : view === 'timeline' ? 25 : narrow ? 60 : 150) + more * (view === 'graph' ? 0.4 : view === 'timeline' ? 0.25 : 1);
  const limit = view === 'cloud' ? MOST_IN_CLOUD : view === 'graph' ? MOST_IN_GRAPH : Infinity;

  const apps = useMemo(() => [...new Set(conversations.map((c) => c.provider))].sort((a, b) => providerLabel(a).localeCompare(providerLabel(b))), [conversations]);
  const chats = useMemo(() => {
    const since = days ? now - Number(days) * DAY : -Infinity;
    return conversations.filter((c) => (!app || c.provider === (app as Provider)) && (c.createdAt ?? c.savedAt) >= since);
  }, [conversations, app, days, now]);
  const span = useMemo(() => {
    const dates = chats.map((c) => c.createdAt ?? c.savedAt);
    return { from: dates.reduce((a, b) => Math.min(a, b), Infinity), to: dates.reduce((a, b) => Math.max(a, b), -Infinity) };
  }, [chats]);
  const all = useMemo(() => libraryWords(chats, { who }), [chats, who]);
  const hiddenHere = useMemo(() => all.filter((w) => hidden.has(w.word)).length, [all, hidden]);
  const looking = useDeferredValue(find.trim().toLowerCase());
  const words = useMemo(() => all.filter((w) => !hidden.has(w.word) && w.word.includes(looking)), [all, hidden, looking]);
  const detail = useMemo(() => (word ? wordDetail(chats, word, { who }) : undefined), [chats, word, who]);
  const near = useMemo(() => detail && new Set(detail.together.map((w) => w.word)), [detail]);
  const cloud = useMemo(() => stage && view === 'cloud' && layOut(words.slice(0, Math.min(first, MOST_IN_CLOUD)), stage.width, narrow ? 420 : 520, stage.font), [words, first, stage, narrow, view]);
  const tied = useMemo(() => {
    if (view !== 'graph') return;
    // Only words that go with something. The others would float around without telling anything.
    const among = words.slice(0, MOST_IN_GRAPH);
    const links = wordLinks(chats, among.map((w) => w.word), { who });
    const ends = new Set(links.flatMap((l) => [l.a, l.b]));
    return { words: among.filter((w) => ends.has(w.word)), links };
  }, [view, words, chats, who]);
  const graph = useMemo(() => {
    if (!tied || !stage) return;
    const shown = tied.words.slice(0, first);
    const there = new Set(shown.map((w) => w.word));
    return layOutGraph(shown, tied.links.filter((l) => there.has(l.a) && there.has(l.b)), stage.width, narrow ? 460 : 560, stage.font);
  }, [tied, first, stage, narrow]);
  const times = useMemo(() => (view === 'timeline' && words.length ? wordTimes(words.slice(0, first), chats, span, narrow ? 5 : 12, who) : undefined), [view, words, first, chats, span, narrow, who]);

  // Beside the cloud there is nothing to do. Below it, on a small screen, go where the answer is.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!word || !heading.current || !window.matchMedia?.('(max-width: 960px)').matches) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: 'start' });
  }, [word, detail]);
  const close = () => {
    const from = ref.current?.querySelector<HTMLAnchorElement>('a[aria-current]');
    navigate({ name: 'insights', tab: 'words' });
    from?.focus();
  };

  const narrowed = !!(who || app || days || looking);
  const clear = () => {
    setWho(undefined);
    setApp('');
    setDays('');
    setFind('');
  };
  if (!all.length && !narrowed) return <p className="ys-muted">Words that show up in at least two chats appear here. Save a few more and look again.</p>;

  const listed = tied?.words.length ?? words.length;
  const shown = Math.min(listed, first, limit);
  const canShowMore = shown < listed && first < limit;
  const howMany = shown < words.length ? `${formatNumber(shown)} of ${plural(words.length, 'word')}` : plural(words.length, 'word');
  const leans = (cloud || graph)?.words.some((w) => w.lean);
  return (
    <div className="ys-words">
      <div className="ys-words__tools">
        <Input label="Find a word" hideLabel type="search" placeholder="Find a word" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="ys-segmented" role="group" aria-label="Whose words">
          {SIDES.map(([side, label]) => (
            <button key={label} type="button" aria-pressed={who === side} onClick={() => setWho(side)}>
              {label}
            </button>
          ))}
        </div>
        <Select label="App" hideLabel value={app} onChange={(e) => setApp(e.target.value)} options={[{ value: '', label: 'All apps' }, ...apps.map((a) => ({ value: a, label: providerLabel(a) }))]} />
        <Select label="Time" hideLabel value={days} onChange={(e) => setDays(e.target.value)} options={TIMES} />
        {words.length > 0 && stage && (cloud || times || !!graph?.words.length) && (
          <ExportButton
            what={view === 'cloud' ? 'word cloud' : `word ${view}`}
            source={(palette) => {
              const name = view === 'cloud' ? 'Word cloud' : view === 'graph' ? 'Words that go together' : 'Words over time';
              const placed = (cloud || graph)?.words.map((w) => ({ ...w, text: w.word, color: w.lean && leanColour(palette, w.lean) })) ?? [];
              const size = { width: stage.width, height: (cloud || graph)?.height ?? 0 };
              const legend = leans ? LEAN.map((l) => ({ label: l.label, color: leanColour(palette, l.who) })) : [];
              return {
                name,
                draw: ({ clear }) =>
                  times
                    ? tableDrawing({ title: name, clear, palette }, times.columns.map((c) => c.short), times.rows.map((r) => ({ label: r.word, values: r.counts })), true)
                    : cloudDrawing({ title: name, clear, palette }, placed, size, legend, graph?.ties),
                rows: () =>
                  times
                    ? [['word', ...times.columns.map((c) => c.full)], ...times.rows.map((r) => [r.word, ...r.counts.map(String)])]
                    : graph
                      ? [['word', 'goes with', 'chats with both'], ...graph.ties.map((t) => [t.a, t.b, String(t.chats)])]
                      : [
                          ['word', 'chats', 'times', 'by you', 'by the AI', 'first', 'last'],
                          ...words.map((w) => [w.word, String(w.chats), String(w.times), String(w.yours), String(w.times - w.yours), isoDay(w.first), isoDay(w.last)]),
                        ],
              };
            }}
          />
        )}
      </div>

      <div className="ys-words__body">
        <div className="ys-words__main">
          <div className="ys-words__bar">
            <div className="ys-segmented" role="group" aria-label="Show as">
              {(Object.keys(VIEWS) as View[]).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                  {VIEWS[v]}
                </button>
              ))}
            </div>
            <p className="ys-words__count" role="status">
            {words.length ? `${howMany} in ${plural(chats.length, 'chat')}` : 'No words match. Each word shown is in at least two chats.'}
            {!words.length && narrowed && (
              <Button size="sm" onClick={clear}>
                Clear filters
              </Button>
            )}
          </p>
          </div>
          <div ref={ref}>
            {cloud && words.length > 0 && <Cloud words={cloud.words} height={cloud.height} picked={detail?.word} near={near} />}
            {graph && words.length > 0 && (graph.words.length ? <Cloud words={graph.words} height={graph.height} picked={detail?.word} ties={graph.ties} /> : <p className="ys-muted">No two of these words share chats more often than by chance.</p>)}
            {times && <WordTimeline times={times} picked={detail?.word} />}
            {view === 'list' && words.length > 0 && <WordTable words={words} most={first} picked={detail?.word} sides={!who} />}
          </div>
          <div className="ys-words__foot">
            {leans && (
              <ul className="ys-words__key" aria-label="Colours">
                {LEAN.map((l) => (
                  <li key={l.who}>
                    <i data-lean={l.who} aria-hidden="true" />
                    {l.label}
                  </li>
                ))}
              </ul>
            )}
            {canShowMore && (
              <Button size="sm" variant="ghost" onClick={() => setMore(more + MORE)}>
                Show more words
              </Button>
            )}
            {hiddenHere > 0 && (
              <Button size="sm" variant="ghost" onClick={resetHiddenWords}>
                Show {plural(hiddenHere, 'hidden word')}
              </Button>
            )}
          </div>
        </div>
        <aside className="ys-words__side">
          {detail ? (
            <WordPanel key={detail.word} detail={detail} span={span} sides={!who} heading={heading} onClose={close} />
          ) : word ? (
            <p>
              No chat here says “{word}”.{' '}
              {narrowed && (
                <Button size="sm" onClick={clear}>
                  Clear filters
                </Button>
              )}
            </p>
          ) : (
            <WordsOverview words={words} span={span} />
          )}
        </aside>
      </div>
      <p className="ys-muted ys-small">Words of four letters or more, without common words and code. {formatNumber(chats.length)} chats counted on this device.</p>
    </div>
  );
}
