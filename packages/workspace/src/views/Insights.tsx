import { EmptyState, PageHeader } from '@yapshelf/ui';
import { libraryStats } from '@yapshelf/core/stats';
import { BarChart3 } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { useLibrary } from '../context';
import { formatNumber, plural, providerLabel } from '../format';
import { href, navigate } from '../router';

function compact(n: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, 1).toLocaleDateString(undefined, { month: 'short' });
}

/** Library analytics: how much you have kept, from where, and what it keeps coming back to. */
export function InsightsView() {
  const library = useLibrary();
  const conversations = useDeferredValue(library.conversations);
  const stats = useMemo(() => libraryStats(conversations), [conversations]);

  if (!library.conversations.length) {
    return (
      <div className="ys-page">
        <PageHeader title="Insights" />
        <EmptyState icon={<BarChart3 />} title="Nothing to measure yet" description="Save or import a few conversations and this page shows how big your library is, where it came from and what it covers." />
      </div>
    );
  }

  const peak = Math.max(1, ...stats.byMonth.map((m) => m.conversations));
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
    <div className="ys-page ys-insights">
      <PageHeader title="Insights" description="Worked out on this device from what you have saved. Nothing is sent anywhere." />

      <dl className="ys-tiles">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="ys-tile">
            <dt>{label}</dt>
            <dd>{value}</dd>
            {hint ? <span className="ys-tile__hint">{hint}</span> : null}
          </div>
        ))}
      </dl>

      <div className="ys-insights__grid">
        <section aria-labelledby="in-months" className="ys-insights__wide">
          <h2 id="in-months" className="ys-section__title">
            Saved per month
          </h2>
          <ol className="ys-bars" aria-label="Conversations saved in each of the last twelve months">
            {stats.byMonth.map((m) => (
              <li key={m.month} className="ys-bars__col" title={`${m.month}: ${plural(m.conversations, 'conversation')}, ${formatNumber(m.words)} words`}>
                <span className="ys-bars__value">{m.conversations || ''}</span>
                <span className="ys-bars__bar" style={{ height: `${(m.conversations / peak) * 100}%` }} data-empty={m.conversations === 0} />
                <span className="ys-bars__label">{monthName(m.month)}</span>
                <span className="ys-visually-hidden">
                  {m.month}: {plural(m.conversations, 'conversation')}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="in-sources">
          <h2 id="in-sources" className="ys-section__title">
            By source
          </h2>
          <ul className="ys-split-bars">
            {stats.byProvider.map((p) => (
              <li key={p.provider}>
                <span className="ys-split-bars__name">{p.provider === 'clips' ? 'Clips' : providerLabel(p.provider)}</span>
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
          <h2 id="in-terms" className="ys-section__title">
            What keeps coming up
          </h2>
          {stats.topTerms.length ? (
            <ul className="ys-terms">
              {stats.topTerms.map((t) => (
                <li key={t.term}>
                  <a href={href({ name: 'search', q: t.term })}>
                    {t.term} <span>{t.conversations}</span>
                  </a>
                </li>
              ))}
            </ul>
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
    </div>
  );
}
