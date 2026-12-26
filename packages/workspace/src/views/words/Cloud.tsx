import type { LibraryWord } from '@yapshelf/core/words';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { plural } from '../../format';
import { href } from '../../router';
import { textWidth } from '../export/paint';
import type { Tie } from './graph';
import { placeWords } from './layout';

/** Room around a word, so that its focus ring and highlight never cover another one. */
const ROOM = { x: 12, y: 4 };
export const WEIGHT = 600;

export interface CloudWord extends LibraryWord {
  size: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The words with their size and place. Larger is more chats; together they fill about the height asked for. */
export function layOut(words: readonly LibraryWord[], width: number, tall: number, font: string): { words: CloudWord[]; height: number } {
  const most = words[0]?.chats ?? 1;
  const least = words.at(-1)?.chats ?? 1;
  const [small, large] = [width < 500 ? 12.5 : 13, Math.max(26, Math.min(60, width / 14))];
  const plain = words.map((w) => (most === least ? 18 : small + (large - small) * ((w.chats - least) / (most - least)) ** 0.6));
  const boxOf = (word: string, size: number) => ({ width: Math.ceil(textWidth(word, size, WEIGHT, font)) + ROOM.x, height: Math.ceil(size * 1.15) + ROOM.y });
  const area = words.reduce((sum, w, i) => {
    const box = boxOf(w.word, plain[i]!);
    return sum + box.width * box.height;
  }, 0);
  const scale = Math.max(0.7, Math.min(1.5, Math.sqrt((width * tall * 0.62) / Math.max(1, area))));
  const sizes = plain.map((size, i) => {
    const natural = Math.round(Math.max(small, size * scale) * 2) / 2;
    const wide = boxOf(words[i]!.word, natural).width;
    return wide > width ? Math.floor((natural * (width - ROOM.x)) / wide) : natural;
  });
  const boxes = words.map((w, i) => boxOf(w.word, sizes[i]!));
  const { at, height } = placeWords(boxes, width);
  return { words: words.map((w, i) => ({ ...w, size: sizes[i]!, ...boxes[i]!, ...at[i]! })), height };
}

/** The width of an element and its font, once that font is there to measure with. */
export function useStage() {
  const ref = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<{ width: number; font: string }>();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let there = true;
    const measure = () => {
      if (there) setStage((s) => (s && s.width === el.clientWidth ? s : { width: el.clientWidth || 800, font: getComputedStyle(el).fontFamily || 'sans-serif' }));
    };
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    const start = () => {
      measure();
      observer?.observe(el);
    };
    const loading = document.fonts?.load?.(`${WEIGHT} 16px ${getComputedStyle(el).fontFamily}`);
    if (loading) void loading.then(start, start);
    else start();
    return () => {
      there = false;
      observer?.disconnect();
    };
  }, []);
  return { ref, stage };
}

export const numbersOf = (w: LibraryWord) => `${plural(w.chats, 'chat')}, said ${w.times === 1 ? 'once' : `${w.times.toLocaleString()} times`}`;
const LEAN = { you: ', more by you', ai: ', more by the AI' } as const;

/** Every word as a link to its own address. The Tab key stops once; arrow keys go from word to word. */
export function Cloud({ words, height, picked, near, ties }: { words: readonly (CloudWord & { dot?: number })[]; height: number; picked?: string; near?: ReadonlySet<string>; ties?: readonly Tie[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState<string>();
  const [pointed, setPointed] = useState<string>();
  const byWord = useMemo(() => new Map(words.map((w) => [w.word, w])), [words]);
  const stop = active && byWord.has(active) ? active : picked && byWord.has(picked) ? picked : words[0]?.word;
  const shown = pointed ? byWord.get(pointed) : undefined;
  // In the graph, the word under the pointer lights up what it is tied to, before you choose it.
  const lit = ties && (pointed ?? (picked && byWord.has(picked) ? picked : undefined));
  const isTied = (t: Tie) => t.a === lit || t.b === lit;
  const beside = lit ? new Set(ties!.filter(isTied).flatMap((t) => [t.a, t.b])) : near;

  const onKeyDown = (e: KeyboardEvent) => {
    const links = [...(list.current?.querySelectorAll('a') ?? [])];
    const here = links.indexOf(e.target as HTMLAnchorElement);
    const steps: Record<string, number> = { ArrowRight: here + 1, ArrowDown: here + 1, ArrowLeft: here - 1, ArrowUp: here - 1, Home: 0, End: links.length - 1 };
    const next = steps[e.key];
    if (here < 0 || next === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    links[Math.max(0, Math.min(links.length - 1, next))]?.focus();
  };

  return (
    <>
      <ul
        className="ys-cloud"
        ref={list}
        aria-label={ties ? 'Words and what they go with' : 'Words by number of chats'}
        data-picked={!!(ties ? lit : picked)}
        data-graph={!!ties}
        style={{ height }}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setPointed(undefined)}
      >
        {ties && (
          <li className="ys-word-ties" role="presentation" aria-hidden="true">
            <svg width="100%" height={height}>
              {ties.map((t) => (
                <line key={`${t.a} ${t.b}`} x1={t.from.x} y1={t.from.y} x2={t.to.x} y2={t.to.y} strokeWidth={1 + t.strength * 2} data-lit={lit ? isTied(t) : undefined} />
              ))}
            </svg>
          </li>
        )}
        {words.map((w) => (
          <li key={w.word} style={{ transform: `translate(${w.x}px, ${w.y}px)` }}>
            <a
              className="ys-cloud__word"
              href={href({ name: 'insights', tab: 'words', word: w.word })}
              style={{ fontSize: w.size, width: w.width, height: w.height, ...(!w.dot && { lineHeight: `${w.height}px` }) } as CSSProperties}
              data-lean={w.lean}
              data-near={beside?.has(w.word) || undefined}
              aria-current={w.word === picked || undefined}
              aria-label={`${w.word}, ${numbersOf(w)}`}
              tabIndex={w.word === stop ? 0 : -1}
              onFocus={() => {
                setActive(w.word);
                setPointed(w.word);
              }}
              onBlur={() => setPointed(undefined)}
              onPointerEnter={() => setPointed(w.word)}
            >
              {w.dot && <i style={{ width: w.dot * 2, height: w.dot * 2 }} aria-hidden="true" />}
              {w.word}
            </a>
          </li>
        ))}
      </ul>
      <p className="ys-cloud__reading" aria-hidden="true">
        {shown ? (
          <>
            <strong>{shown.word}</strong> {numbersOf(shown)}
            {shown.lean && LEAN[shown.lean]}
          </>
        ) : (
          ties ? 'A line means that two words share chats more often than by chance. Point at a word to see what it goes with.' : 'Point at a word for its numbers. Choose it to see its chats and what it goes with.'
        )}
      </p>
    </>
  );
}
