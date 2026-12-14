import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

export interface VirtualListboxProps {
  /** Accessible name of the list. */
  label: string;
  count: number;
  /** One height for every row, or a function when rows differ (e.g. a row that starts a date group). */
  rowHeight: number | ((index: number) => number);
  /** Stable key for a row. */
  getKey: (index: number) => string;
  renderRow: (index: number, state: { active: boolean; selected: boolean }) => ReactNode;
  /** The row that is open, if any (aria-selected). */
  selectedIndex?: number;
  /** Called with Enter or a click. */
  onActivate: (index: number) => void;
  /** Called with the X key on the active row, for bulk selection. */
  onToggleSelect?: (index: number) => void;
  /** Rows that are ticked for bulk actions; exposed as aria-checked on the row. */
  isChecked?: (index: number) => boolean;
  /** Rows rendered above and below the visible window. */
  overscan?: number;
  /**
   * Height used before the container has been measured (and in test environments without
   * layout). Keeps the first render small instead of rendering every row.
   */
  fallbackHeight?: number;
  className?: string;
}

/** Pure windowing maths, exported for tests. */
export function visibleRange(scrollTop: number, viewport: number, rowHeight: number, count: number, overscan: number) {
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const last = Math.min(count, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { first, last };
}

/** Index of the row that contains `offset`, given row start offsets (offsets[count] is the total height). */
function rowAt(offsets: readonly number[], offset: number): number {
  let lo = 0;
  let hi = offsets.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/**
 * A windowed listbox for long lists (thousands of conversations). Only visible rows are in
 * the DOM. Keyboard: the list is one tab stop; arrows, Page Up/Down, Home and End move the
 * active row (announced with aria-activedescendant); Enter opens it.
 */
export function VirtualListbox({
  label,
  count,
  rowHeight,
  getKey,
  renderRow,
  selectedIndex,
  onActivate,
  onToggleSelect,
  isChecked,
  overscan = 6,
  fallbackHeight = 640,
  className,
}: VirtualListboxProps) {
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(fallbackHeight);
  const [active, setActive] = useState(selectedIndex ?? 0);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setViewport(el.clientHeight || fallbackHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallbackHeight]);

  // Follow the selected row when it changes from outside (state derived from props).
  const [seenSelected, setSeenSelected] = useState(selectedIndex);
  if (seenSelected !== selectedIndex) {
    setSeenSelected(selectedIndex);
    if (selectedIndex !== undefined && selectedIndex >= 0) setActive(selectedIndex);
  }

  const clamped = Math.min(Math.max(0, active), Math.max(0, count - 1));
  const heightOf = typeof rowHeight === 'number' ? () => rowHeight : rowHeight;
  const offsets = useMemo(() => {
    const out = new Array<number>(count + 1);
    out[0] = 0;
    for (let i = 0; i < count; i++) out[i + 1] = out[i]! + heightOf(i);
    return out;
    // heightOf is rebuilt every render; rowHeight is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, rowHeight]);
  const total = offsets[count] ?? 0;
  const first = Math.max(0, rowAt(offsets, scrollTop) - overscan);
  const last = Math.min(count, rowAt(offsets, scrollTop + viewport) + 1 + overscan);
  const avg = count ? total / count : 1;

  const reveal = (index: number) => {
    const el = scroller.current;
    if (!el) return;
    const top = offsets[index] ?? 0;
    const bottom = offsets[index + 1] ?? top;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + viewport) el.scrollTop = bottom - viewport;
    setScrollTop(el.scrollTop);
  };

  const go = (index: number) => {
    const next = Math.min(Math.max(0, index), count - 1);
    setActive(next);
    reveal(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return;
    const page = Math.max(1, Math.floor(viewport / (avg || 1)) - 1);
    const map: Record<string, number> = {
      ArrowDown: clamped + 1,
      ArrowUp: clamped - 1,
      PageDown: clamped + page,
      PageUp: clamped - page,
      Home: 0,
      End: count - 1,
    };
    if (e.key in map) {
      e.preventDefault();
      go(map[e.key]!);
    } else if ((e.key === 'x' || e.key === 'X') && onToggleSelect && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      onToggleSelect(clamped);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate(clamped);
    }
  };

  const rows: ReactNode[] = [];
  for (let i = first; i < last; i++) {
    rows.push(
      <div
        key={getKey(i)}
        id={`${id}-row-${i}`}
        role="option"
        aria-selected={i === selectedIndex}
        aria-checked={isChecked ? isChecked(i) : undefined}
        aria-posinset={i + 1}
        aria-setsize={count}
        className={cx('ys-vlist__row', i === clamped && 'is-active', i === selectedIndex && 'is-selected')}
        style={{ transform: `translateY(${offsets[i]}px)`, height: heightOf(i) }}
        onClick={() => {
          setActive(i);
          onActivate(i);
        }}
      >
        {renderRow(i, { active: i === clamped, selected: i === selectedIndex })}
      </div>,
    );
  }

  return (
    <div
      ref={scroller}
      role="listbox"
      aria-label={label}
      aria-activedescendant={count ? `${id}-row-${clamped}` : undefined}
      tabIndex={0}
      className={cx('ys-vlist', className)}
      onKeyDown={onKeyDown}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div className="ys-vlist__spacer" style={{ height: total }}>
        {rows}
      </div>
    </div>
  );
}
