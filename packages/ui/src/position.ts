import { useLayoutEffect, useState, type RefObject } from 'react';

export type Placement = 'bottom-start' | 'bottom-end' | 'top' | 'right';

export interface Position {
  top: number;
  left: number;
}

/**
 * Computes a fixed position next to an anchor element and keeps it there while the page
 * scrolls or resizes. Positions are viewport-relative (for `position: fixed`).
 */
export function anchoredPosition(rect: DOMRect, placement: Placement, gap = 6): Position {
  switch (placement) {
    case 'bottom-end':
      return { top: rect.bottom + gap, left: rect.right };
    case 'right':
      return { top: rect.top + rect.height / 2, left: rect.right + gap + 2 };
    case 'top':
      return { top: rect.top - gap, left: rect.left + rect.width / 2 };
    default:
      return { top: rect.bottom + gap, left: rect.left };
  }
}

export function useAnchoredPosition(
  anchor: RefObject<HTMLElement | null>,
  open: boolean,
  placement: Placement,
): Position | undefined {
  const [pos, setPos] = useState<Position>();
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const el = anchor.current;
      if (el) setPos(anchoredPosition(el.getBoundingClientRect(), placement));
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [anchor, open, placement]);
  return open ? pos : undefined;
}
