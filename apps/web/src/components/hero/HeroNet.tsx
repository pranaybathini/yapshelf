import { useEffect, useRef } from 'react';
import { pace, place, REST_AFTER, scatter, threads } from './net';

/** One point for this many square pixels. */
const ROOM = 9_500;
const MOST = 170;

/**
 * The ground of the first screen. It drifts for a few seconds, comes to rest and wakes when the pointer moves over it.
 * Under reduced motion it is a still picture. It says nothing, so it is hidden from screen readers.
 */
export function HeroNet() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ground = el?.parentElement;
    const pen = el?.getContext('2d');
    if (!el || !ground || !pen) return;

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    let line = '';
    let dot = '';
    /** The colours of the theme that is on. */
    const colour = () => {
      const style = getComputedStyle(el);
      line = style.getPropertyValue('--net-line').trim();
      dot = style.getPropertyValue('--net-dot').trim();
    };
    colour();
    let width = 0;
    let height = 0;
    let points = scatter(0);
    let time = 0;
    let woken = performance.now();
    let last = woken;
    let frame = 0;
    let seen = true;
    const look = { x: 0, y: 0 };
    const wanted = { x: 0, y: 0 };

    const draw = () => {
      const dots = place(points, width, height, time, look);
      pen.clearRect(0, 0, width, height);
      pen.strokeStyle = line;
      pen.lineWidth = 1;
      for (const { a, b, strength } of threads(dots, Math.min(180, Math.max(110, width * 0.12)))) {
        const one = dots[a]!;
        const other = dots[b]!;
        pen.globalAlpha = Math.min(0.9, strength * 2.2) * (1 - ((one.depth + other.depth) / 2) * 0.62);
        pen.beginPath();
        pen.moveTo(one.x, one.y);
        pen.lineTo(other.x, other.y);
        pen.stroke();
      }
      pen.fillStyle = dot;
      for (const { x, y, depth } of dots) {
        pen.globalAlpha = 1 - depth * 0.5;
        pen.beginPath();
        pen.arc(x, y, 2.8 - depth * 1.5, 0, Math.PI * 2);
        pen.fill();
      }
    };

    const step = (now: number) => {
      frame = 0;
      const speed = pace(now - woken);
      time += Math.min(50, now - last) * speed;
      last = now;
      look.x += (wanted.x - look.x) * 0.05;
      look.y += (wanted.y - look.y) * 0.05;
      draw();
      if (seen && !document.hidden && now - woken < REST_AFTER) frame = requestAnimationFrame(step);
    };
    const wake = () => {
      if (calm.matches || !seen) return;
      woken = performance.now();
      if (frame) return;
      last = woken;
      frame = requestAnimationFrame(step);
    };
    const onMove = (event: PointerEvent) => {
      const box = ground.getBoundingClientRect();
      wanted.x = ((event.clientX - box.left) / box.width) * 2 - 1;
      wanted.y = ((event.clientY - box.top) / box.height) * 2 - 1;
      wake();
    };

    const size = new ResizeObserver(() => {
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      width = ground.clientWidth;
      height = ground.clientHeight;
      el.width = Math.round(width * sharp);
      el.height = Math.round(height * sharp);
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      points = scatter(Math.min(MOST, Math.round((width * height) / ROOM)));
      draw();
    });
    const view = new IntersectionObserver(([entry]) => {
      seen = entry?.isIntersecting ?? true;
    });
    const repaint = () => {
      colour();
      draw();
    };
    const theme = new MutationObserver(repaint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ys-theme'] });
    dark.addEventListener('change', repaint);
    size.observe(ground);
    view.observe(ground);
    ground.addEventListener('pointermove', onMove, { passive: true });
    wake();
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      view.disconnect();
      theme.disconnect();
      dark.removeEventListener('change', repaint);
      ground.removeEventListener('pointermove', onMove);
    };
  }, []);

  return <canvas ref={canvas} className="scene__net" aria-hidden="true" />;
}
