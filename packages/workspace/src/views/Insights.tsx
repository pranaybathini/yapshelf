import { EmptyState, PageHeader, Tabs } from '@yapshelf/ui';
import type { Provider } from '@yapshelf/core/schema';
import { libraryStats } from '@yapshelf/core/stats';
import { BarChart3, Maximize2 } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { useLibrary } from '../context';
import { formatNumber, plural, providerLabel } from '../format';
import { href, navigate } from '../router';
import { barsDrawing, rowsDrawing, wordsDrawing } from './export/charts';
import { ExportButton } from './export/ExportButton';
import { scaleFor } from './timeline/Bars';
import { useHiddenWords } from './words/hidden';
import { WordsTab } from './words/WordsTab';

function compact(n: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, 1).toLocaleDateString(undefined, { month: 'short' });
}

const sourceName = (source: Provider | 'clips') => (source === 'clips' ? 'Clips' : providerLabel(source));

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'words', label: 'Words' },
];

/** Library analytics: how much you have kept, from where, and what it keeps coming back to. */
export function InsightsView({ tab, word }: { tab?: 'words'; word?: string }) {
  const library = useLibrary();

  if (!library.conversations.length) {
    return (
      <div className="ys-page">
        <PageHeader title="Insights" />
        <EmptyState
          icon={<BarChart3 />}
          title="Nothing to measure yet"
          description="Save or import a few conversations and this page shows how big your library is, where it came from and what it covers."
        />
      </div>
    );
  }

  return (
    <div className="ys-page ys-insights">
      <PageHeader title="Insights" description="Worked out on this device from what you have saved. Nothing is sent anywhere." />
      <Tabs label="Insights" tabs={TABS} value={tab ?? 'overview'} onChange={(id) => navigate({ name: 'insights', ...(id === 'words' && { tab: 'words' }) })}>
        {tab ? <WordsTab word={word} /> : <Overview />}
      </Tabs>
    </div>
  );
}

const TERMS = 32;

function Overview() {
  const library = useLibrary();
  const conversations = useDeferredValue(library.conversations);
  const hidden = useHiddenWords();
  const stats = useMemo(() => {
    const all = libraryStats(conversations, { terms: TERMS + hidden.size });
    return { ...all, topTerms: all.topTerms.filter((t) => !hidden.has(t.term)).slice(0, TERMS) };
  }, [conversations, hidden]);

  const peak = Math.max(1, ...stats.byMonth.map((m) => m.conversations));
  const maxMentions = stats.topTerms[0]?.conversations ?? 1;
  const minMentions = stats.topTerms.at(-1)?.conversations ?? 1;
  /** In rem. The most common word is about twice as large as the least common one. */
  const wordSize = (mentions: number) => (maxMentions === minMentions ? 1.125 : 0.95 + 1.05 * Math.sqrt((mentions - minMentions) / (maxMentions - minMentions)));
  const total = stats.conversations || 1;
  const highlights = library.items.filter((i) => i.anchor && i.review !== 'rejected').length;
  const tiles: [string, string, string?][] = [
    ['Conversations', formatNumber(stats.conversations), plural(stats.messages, 'message')],
    ['Words', formatNumber(stats.words), `${plural(stats.minutes, 'minute')} to read it all`],
    ['Characters', formatNumber(stats.characters)],
    ['Tokens', `≈ ${compact(stats.tokens)}`, 'estimate'],
    ['Code', formatNumber(stats.codeBlocks), `blocks, ${plural(stats.codeLines, 'line')}`],
    ['Highlights', formatNumber(highlights), `${plural(library.projects.filter((p) => !p.archivedAt).length, 'project')}`],
  ];

  return (
    <>
      <dl className="ys-tiles">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="ys-tile">
            <dt>{label}</dt>
            <dd>{value}</dd>
            {hint ? <dd className="ys-tile__hint">{hint}</dd> : null}
          </div>
        ))}
      </dl>

      <div className="ys-insights__grid">
        <section aria-labelledby="in-months" className="ys-insights__wide">
          <div className="ys-insights__head">
            <h2 id="in-months" className="ys-section__title">
              Saved per month
            </h2>
            <ExportButton
              what="saved per month"
              source={(palette) => ({
                name: 'Saved per month',
                draw: ({ clear }) =>
                  barsDrawing(
                    { title: 'Saved per month', clear, palette },
                    stats.byMonth.map((m) => ({ label: monthName(m.month), parts: m.conversations ? [{ value: m.conversations, color: palette.accent }] : [] })),
                    scaleFor(peak),
                  ),
                rows: () => [['month', 'chats', 'words'], ...stats.byMonth.map((m) => [m.month, String(m.conversations), String(m.words)])],
              })}
            />
          </div>
          <ol className="ys-bars" aria-label="Conversations saved in each of the last twelve months">
            {stats.byMonth.map((m) => (
              <li
                key={m.month}
                className="ys-bars__col"
                title={`${m.month}: ${plural(m.conversations, 'conversation')}, ${formatNumber(m.words)} words`}
              >
                <span className="ys-bars__value">{m.conversations || ''}</span>
                <span
                  className="ys-bars__bar"
                  style={{ height: `${(m.conversations / peak) * 100}%` }}
                  data-empty={m.conversations === 0}
                />
                <span className="ys-bars__label">{monthName(m.month)}</span>
                <span className="ys-visually-hidden">
                  {m.month}: {plural(m.conversations, 'conversation')}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="in-sources">
          <div className="ys-insights__head">
            <h2 id="in-sources" className="ys-section__title">
              By source
            </h2>
            <ExportButton
              what="by source"
              source={(palette) => ({
                name: 'By source',
                draw: ({ clear }) =>
                  rowsDrawing(
                    { title: 'By source', clear, palette },
                    stats.byProvider.map((p) => ({ label: sourceName(p.provider), value: p.conversations, note: `${plural(p.conversations, 'chat')}, ${compact(p.words)} words` })),
                  ),
                rows: () => [['source', 'chats', 'words'], ...stats.byProvider.map((p) => [sourceName(p.provider), String(p.conversations), String(p.words)])],
              })}
            />
          </div>
          <ul className="ys-split-bars">
            {stats.byProvider.map((p) => (
              <li key={p.provider}>
                <span className="ys-split-bars__name">{sourceName(p.provider)}</span>
                <span className="ys-split-bars__track" aria-hidden="true">
                  <span style={{ width: `${(p.conversations / total) * 100}%` }} />
                </span>
                <span className="ys-split-bars__n">
                  {formatNumber(p.conversations)} <small>· {compact(p.words)} words</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="in-terms">
          <div className="ys-insights__head">
            <h2 id="in-terms" className="ys-section__title">
              Word cloud
            </h2>
            {stats.topTerms.length > 0 && (
              <div className="ys-insights__tools">
              <a className="ys-button ys-button--secondary ys-button--sm" href={href({ name: 'insights', tab: 'words' })} aria-label="Open the full word cloud">
                <span className="ys-button__icon" aria-hidden="true"><Maximize2 /></span> Expand
              </a>
              <ExportButton
                what="word cloud"
                source={(palette) => ({
                  name: 'Word cloud',
                  draw: ({ clear }) => wordsDrawing({ title: 'Word cloud', clear, palette }, stats.topTerms.map((t) => ({ text: t.term, size: wordSize(t.conversations) * 18 }))),
                  rows: () => [['word', 'chats'], ...stats.topTerms.map((t) => [t.term, String(t.conversations)])],
                })}
              />
              </div>
            )}
          </div>
          {stats.topTerms.length ? (
            <>
              <p className="ys-muted ys-small">Larger words appear in more chats. Choose a word to search.</p>
              <ul className="ys-terms ys-word-cloud" aria-label="Words by number of conversations">
                {stats.topTerms.map((t) => (
                  <li key={t.term}>
                    <a
                      href={href({ name: 'search', q: t.term })}
                      style={{
                        fontSize: `${wordSize(t.conversations)}rem`,
                      }}
                      aria-label={t.term + ', ' + plural(t.conversations, 'conversation')}
                    >
                      {t.term} <span>{t.conversations}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="ys-muted ys-small">Words that show up in at least two conversations appear here.</p>
          )}
        </section>

        <section aria-labelledby="in-long" className="ys-insights__wide">
          <h2 id="in-long" className="ys-section__title">
            Longest conversations
          </h2>
          <ol className="ys-shelf">
            {stats.longest.map((l) => (
              <li key={l.id}>
                <a
                  className="ys-shelf__row"
                  href={href({ name: 'conversations', id: l.id })}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ name: 'conversations', id: l.id });
                  }}
                >
                  <span className="ys-shelf__title">{l.title}</span>
                  <span className="ys-shelf__meta">
                    {formatNumber(l.words)} words · ≈ {compact(l.tokens)} tokens · {plural(l.messages, 'message')}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
