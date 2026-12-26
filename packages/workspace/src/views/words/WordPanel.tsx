import { fittingUnit, periodAt, periodsBetween, type PeriodUnit } from '@yapshelf/core/periods';
import type { LibraryWord, WordDetail } from '@yapshelf/core/words';
import { Button, IconButton } from '@yapshelf/ui';
import { X } from 'lucide-react';
import { useMemo, useState, type RefObject } from 'react';
import { useLibrary } from '../../context';
import { formatDate, formatNumber, plural, providerLabel } from '../../format';
import { href, navigate, type Route } from '../../router';
import { rangeLabel } from '../timeline/range';
import { hideWord } from './hidden';

const FEW = 8;
const wordRoute = (word?: string): Route => ({ name: 'insights', tab: 'words', ...(word && { word }) });
const WordLinks = ({ label, words }: { label: string; words: readonly { word: string; chats: number }[] }) => (
  <ul className="ys-word-links" aria-label={label}>
    {words.map((w) => (
      <li key={w.word}>
        <a className="ys-word-link" href={href(wordRoute(w.word))} aria-label={`${w.word}, ${plural(w.chats, 'chat')}`}>
          {w.word} <span>{formatNumber(w.chats)}</span>
        </a>
      </li>
    ))}
  </ul>
);

interface WordPanelProps {
  detail: WordDetail;
  span: { from: number; to: number };
  /** Off when only one side is counted. */
  sides: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
}

/** Everything about one word. */
export function WordPanel({ detail, span, sides, heading, onClose }: WordPanelProps) {
  const library = useLibrary();
  const [all, setAll] = useState(false);
  const uses = all ? detail.uses : detail.uses.slice(0, FEW);
  const theirs = detail.times - detail.yours;
  return (
    <section className="ys-word" aria-label={detail.word}>
      <div className="ys-word__head">
        <h2 tabIndex={-1} ref={heading}>
          {detail.word}
        </h2>
        <IconButton label="Close" icon={<X />} variant="ghost" size="sm" onClick={onClose} />
      </div>
      <p className="ys-word__numbers">
        <strong>{plural(detail.chats, 'chat')}</strong>, said {detail.times === 1 ? 'once' : `${formatNumber(detail.times)} times`}
      </p>
      {sides && (
        <div className="ys-word__sides">
          <span aria-hidden="true">
            {detail.yours > 0 && <i data-lean="you" style={{ flexGrow: detail.yours }} />}
            {theirs > 0 && <i data-lean="ai" style={{ flexGrow: theirs }} />}
          </span>
          <p>
            You {formatNumber(detail.yours)}, the AI {formatNumber(theirs)}
          </p>
        </div>
      )}
      <Trend detail={detail} span={span} />
      <div className="ys-button-row">
        <a className="ys-button ys-button--primary ys-button--sm" href={href({ name: 'search', q: detail.word })}>
          Search for it
        </a>
        <Button
          size="sm"
          onClick={() => {
            hideWord(detail.word);
            navigate(wordRoute());
          }}
        >
          Hide this word
        </Button>
      </div>
      {detail.together.length > 0 && (
        <div>
          <h3>Often in the same chats</h3>
          <WordLinks label="Often in the same chats" words={detail.together} />
        </div>
      )}
      <div>
        <h3>Chats</h3>
        <ul className="ys-word__chats">
          {uses.map((u) => (
            <li key={u.id}>
              <a className="ys-word__chat" href={href({ name: 'conversations', id: u.id, messageId: u.messageId })}>
                {library.conversationsById.get(u.id)?.title}
                <small>
                  {u.times === 1 ? 'Once' : `${formatNumber(u.times)} times`}, {formatDate(u.at)}
                </small>
              </a>
            </li>
          ))}
        </ul>
        {detail.uses.length > uses.length && (
          <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
            Show all {formatNumber(detail.uses.length)}
          </Button>
        )}
      </div>
      <div>
        <h3>Apps</h3>
        <ul className="ys-word__apps">
          {detail.apps.map((a) => (
            <li key={a.provider}>
              <span>{providerLabel(a.provider)}</span>
              <span className="ys-split-bars__track" aria-hidden="true">
                <span style={{ width: `${(a.chats / detail.chats) * 100}%` }} />
              </span>
              <span>{formatNumber(a.chats)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const UNITS: readonly PeriodUnit[] = ['week', 'month', 'quarter', 'year'];

/** How many chats had the word in each part of the library's time, all words on the same dates. */
function Trend({ detail, span }: { detail: WordDetail; span: { from: number; to: number } }) {
  const { unit, periods, counts } = useMemo(() => {
    const unit = fittingUnit(span.from, span.to, 26, UNITS);
    const periods = periodsBetween(span.from, span.to, unit);
    const counts = periods.map(() => 0);
    for (const u of detail.uses) {
      const at = periodAt(periods, u.at);
      if (at >= 0) counts[at]!++;
    }
    return { unit, periods, counts };
  }, [detail, span]);
  const [pointed, setPointed] = useState<number>();
  const most = Math.max(1, ...counts);
  if (periods.length < 2) return null;
  return (
    <div className="ys-word__trend">
      <h3>Over time</h3>
      <p>{pointed === undefined ? `Up to ${plural(most, 'chat')} in one ${unit}` : `${rangeLabel(periods[pointed]!)}: ${plural(counts[pointed]!, 'chat')}`}</p>
      <div className="ys-word__bars" aria-hidden="true" onPointerLeave={() => setPointed(undefined)}>
        {counts.map((n, i) => (
          <span key={periods[i]!.start} onPointerEnter={() => setPointed(i)}>
            <i style={{ height: `${(n / most) * 100}%` }} data-shown={i === pointed} />
          </span>
        ))}
      </div>
      <p className="ys-word__ends" aria-hidden="true">
        <span>{formatDate(span.from)}</span>
        <span>{formatDate(span.to)}</span>
      </p>
    </div>
  );
}

const DAY = 86_400_000;

/** Beside the cloud while no word is chosen: what stands out. */
export function WordsOverview({ words, span }: { words: readonly LibraryWord[]; span: { from: number; to: number } }) {
  const lists = useMemo(() => {
    const top = (keep: (w: LibraryWord) => boolean) => words.filter(keep).slice(0, FEW);
    // New needs something older to be new against.
    const lately = Math.max(span.to - 30 * DAY, (span.from + span.to) / 2);
    return [
      { title: 'You say it more', words: top((w) => w.lean === 'you') },
      { title: 'The AI says it more', words: top((w) => w.lean === 'ai') },
      { title: 'New lately', words: top((w) => w.first > lately) },
    ].filter((l) => l.words.length);
  }, [words, span]);
  return (
    <section className="ys-word" aria-label="What stands out">
      <div className="ys-word__head">
        <h2>What stands out</h2>
      </div>
      <p className="ys-muted ys-small">{lists.length ? 'Some words are more yours and some more the AI’s, also after allowing for who writes more.' : 'Choose a word to see its chats and what it goes with.'}</p>
      {lists.map((l) => (
        <div key={l.title}>
          <h3>{l.title}</h3>
          <WordLinks label={l.title} words={l.words} />
        </div>
      ))}
    </section>
  );
}
