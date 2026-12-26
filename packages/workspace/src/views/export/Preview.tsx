import type { Drawing, Film, Mark } from '@yapshelf/core/drawing';
import { Button } from '@yapshelf/ui';
import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { paintSheet } from './paint';

/** Paints a drawing in the middle of a canvas, as large as fits. */
function paintIn(el: HTMLCanvasElement, sheet: Omit<Drawing, 'marks'>, marks: readonly Mark[]) {
  const ctx = el.getContext('2d');
  if (!ctx) return;
  const { width, height } = sheet;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const scale = Math.min((el.clientWidth * dpr) / width, (el.clientHeight * dpr) / height);
  // This also clears it.
  el.width = Math.round(el.clientWidth * dpr);
  el.height = Math.round(el.clientHeight * dpr);
  ctx.translate((el.width - width * scale) / 2, (el.height - height * scale) / 2);
  ctx.beginPath();
  ctx.rect(0, 0, width * scale, height * scale);
  ctx.clip();
  paintSheet(ctx, sheet, marks, scale);
}

/** Paints now, and again when the canvas gets another size. */
function usePainted(paint: (el: HTMLCanvasElement) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const watch = new ResizeObserver(() => paint(el));
    watch.observe(el);
    paint(el);
    return () => watch.disconnect();
  }, [paint]);
  return canvas;
}

export function Preview({ drawing }: { drawing: Drawing }) {
  const canvas = usePainted(useCallback((el) => paintIn(el, drawing, drawing.marks), [drawing]));
  return <canvas ref={canvas} className="ys-export__preview" data-clear={!drawing.background} role="img" aria-label="Preview" />;
}

/** Plays once by itself, unless someone prefers less motion. Then it shows how the video ends. */
export function FilmPreview({ film, busy }: { film: Film; busy: boolean }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** The second it is at. */
  const at = useRef(playing ? 0 : film.seconds);
  const canvas = usePainted(useCallback((el) => paintIn(el, film, film.at(at.current)), [film]));
  const moves = playing && !busy;
  useEffect(() => {
    if (!moves) return;
    let last: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      at.current = Math.min(film.seconds, at.current + (now - (last ?? now)) / 1000);
      last = now;
      if (canvas.current) paintIn(canvas.current, film, film.at(at.current));
      if (at.current < film.seconds) frame = requestAnimationFrame(step);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [film, moves, canvas]);
  const toggle = () => {
    if (!playing && at.current >= film.seconds) at.current = 0;
    setPlaying(!playing);
  };
  return (
    <div className="ys-export__film">
      <canvas ref={canvas} className="ys-export__preview" role="img" aria-label="Preview" />
      <Button size="sm" icon={playing ? <Pause /> : <Play />} disabled={busy} onClick={toggle}>
        {playing ? 'Pause' : 'Play'}
      </Button>
    </div>
  );
}
