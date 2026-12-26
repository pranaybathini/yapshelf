import { useEffect, useRef, useState } from 'react';
import { QUESTIONS } from './questions';

const STEP_MS = 2100;
const STATIONS = [
  { name: 'Your AI app', text: 'Claude, Codex, Cursor or another one' },
  { name: 'The YapShelf connector', text: 'A small program on your computer' },
  { name: 'Your library', text: 'A file in your backup folder' },
];

/**
 * An AI app at work with the sample library, one step at a time. It plays once when it comes into view.
 * All of it is there from the start for readers without scripts and under reduced motion.
 */
export function McpPlayer() {
  const [which, setWhich] = useState(0);
  const question = QUESTIONS[which]!;
  const last = question.calls.length + 1;
  const [step, setStep] = useState(last);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !box.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        setStep(0);
        setPlaying(true);
      },
      { threshold: 0.35 },
    );
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const next = setTimeout(() => {
      setStep(step + 1);
      if (step + 1 >= last) setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(next);
  }, [playing, step, last]);

  const play = (index: number) => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setWhich(index);
    setStep(calm ? QUESTIONS[index]!.calls.length + 1 : 0);
    setPlaying(!calm);
  };
  const go = (to: number) => {
    setPlaying(false);
    setStep(to);
  };

  const call = step > 0 && step < last ? question.calls[step - 1] : undefined;
  const says = call ? call.why : step === 0 ? 'You ask your AI app, in your own words. You do not have to mention YapShelf.' : question.after;
  return (
    <div className="player" ref={box}>
      <ul className="player__questions" aria-label="Questions to try">
        {QUESTIONS.map((q, i) => (
          <li key={q.name}>
            <button type="button" aria-pressed={which === i} onClick={() => play(i)}>
              {q.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="player__window">
        <div className="exchange">
          <p className="exchange__ask">
            <span className="visually-hidden">You ask: </span>
            {question.ask}
          </p>
          <ul className="exchange__steps" aria-label="What the AI app does with YapShelf">
            {question.calls.map((c, i) => (
              <li key={c.tool} data-later={step < i + 1 || undefined} data-now={step === i + 1 || undefined}>
                <code>{c.tool}</code>
                <span>{c.found}</span>
              </li>
            ))}
          </ul>
          <p className="exchange__answer" data-later={step < last || undefined}>
            <span className="visually-hidden">It answers: </span>
            {question.answer}
          </p>
        </div>
        <div className="player__path">
          <ol className="player__stations" aria-label="The way of a question" data-moving={call ? true : undefined}>
            {STATIONS.map((s, i) => (
              <li key={s.name} data-on={i === 0 || !!call || undefined}>
                <strong>{s.name}</strong>
                <span>{s.text}</span>
              </li>
            ))}
            {/* One trip for each call. A new key starts the next one. */}
            {call && <li key={`${which}-${step}`} className="player__packet" aria-hidden="true" />}
          </ol>
          <p className="player__says">{says}</p>
          <div className="player__controls">
            <button type="button" className="button button--small" onClick={() => go(step - 1)} disabled={step === 0}>
              Back
            </button>
            {step === last ? (
              <button type="button" className="button button--small" onClick={() => play(which)}>
                Play again
              </button>
            ) : (
              <button type="button" className="button button--small" onClick={() => go(step + 1)}>
                Next
              </button>
            )}
            <span>
              Step {step + 1} of {last + 1}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
