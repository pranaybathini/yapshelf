import type { Period } from '@yapshelf/core/periods';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/**
 * Picking a stretch of time from a row or grid of buttons, one per period. Click one, or drag over several. The Tab
 * key stops once; arrow keys move inside, Enter picks, and Shift with an arrow picks more.
 */
export function usePeriods(periods: readonly Period[], picked: Period | undefined, onPick: (range: Period | undefined) => void, steps: Record<string, number>) {
  const [active, setActive] = useState<number>();
  const from = useRef<number>(undefined);
  const list = useRef<HTMLDivElement>(null);
  const stop = Math.min(active ?? periods.length - 1, periods.length - 1);

  const pick = (a: number, b: number) => onPick({ start: periods[Math.min(a, b)]!.start, end: periods[Math.max(a, b)]!.end });
  const indexOf = (target: EventTarget | null) => {
    const index = target instanceof Element ? target.closest<HTMLElement>('[data-period]')?.dataset.period : undefined;
    return index === undefined ? undefined : Number(index);
  };
  const isPicked = (p: Period) => !!picked && p.start < picked.end && p.end > picked.start;

  return {
    /** The one under the pointer or with the focus. */
    active,
    isPicked,
    group: {
      ref: list,
      onPointerOver: (e: PointerEvent) => {
        const index = indexOf(e.target);
        setActive(index);
        if (index !== undefined && from.current !== undefined && e.buttons === 1) pick(from.current, index);
      },
      onPointerLeave: () => setActive(undefined),
      onPointerDown: (e: PointerEvent) => {
        if (!e.shiftKey) from.current = indexOf(e.target);
        // A finger would keep sending everything to the first bar.
        if (e.target instanceof Element && e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
      },
      onKeyDown: (e: KeyboardEvent) => {
        const here = indexOf(e.target);
        if (here === undefined) return;
        const step = steps[e.key];
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? periods.length - 1 : step === undefined ? undefined : here + step;
        if (next === undefined || !periods[next]) return;
        e.preventDefault();
        if (e.shiftKey) {
          from.current ??= here;
          pick(from.current, next);
        }
        list.current?.querySelector<HTMLElement>(`[data-period="${next}"]`)?.focus();
      },
    },
    button: (index: number) => ({
      type: 'button' as const,
      'data-period': index,
      'aria-pressed': isPicked(periods[index]!),
      tabIndex: index === stop ? 0 : -1,
      onFocus: () => setActive(index),
      onClick: (e: { shiftKey: boolean }) => {
        if (e.shiftKey && from.current !== undefined) return pick(from.current, index);
        const alone = picked?.start === periods[index]!.start && picked.end === periods[index]!.end;
        // A drag has already picked what it went over.
        if (from.current !== undefined && from.current !== index) return;
        from.current = index;
        if (alone) onPick(undefined);
        else pick(index, index);
      },
    }),
  };
}
