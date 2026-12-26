import { useLayoutEffect, useState, type RefObject } from 'react';

export type Placement = 'bottom-start' | 'bottom-end' | 'top' | 'right';

export interface Position {
  top: number;
  left: number;
}

/** Measure the menu after mounting. Prefer opening above the trigger to clipping below. */
export function menuPosition(
  anchor: DOMRect, placement: Placement, menu: Pick<DOMRect, 'width' | 'height'>,
  viewportWidth: number, viewportHeight: number,
): Position {
  const pos = anchoredPosition(anchor, placement);
  const x = placement === 'bottom-end' ? pos.left - menu.width : pos.left;
  const above = anchor.top - menu.height - 6;
  const bottomLimit = viewportHeight - menu.height - 8;
  const flip = placement.startsWith('bottom') && pos.top > bottomLimit && above >= 8;
  return {
    top: Math.max(8, Math.min(flip ? above : pos.top, bottomLimit)),
    left: Math.max(8, Math.min(x, viewportWidth - menu.width - 8)),
  };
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
  menu?: RefObject<HTMLElement | null>,
): Position | undefined {
  const [pos, setPos] = useState<Position>();
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const el = anchor.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setPos(menu?.current
        ? menuPosition(rect, placement, menu.current.getBoundingClientRect(), window.innerWidth, window.innerHeight)
        : anchoredPosition(rect, placement));
    };
    update();
    const observer = menu?.current && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : undefined;
    if (menu?.current) observer?.observe(menu.current);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [anchor, open, placement, menu]);
  return open ? pos : undefined;
}
