import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import type { MenuItem } from './Menu';

export interface ContextMenuProps {
  /** Where the pointer was (or the focused element's corner, for the keyboard). Null closes it. */
  at: { x: number; y: number } | null;
  label: string;
  items: readonly MenuItem[];
  onClose: () => void;
}

/**
 * A menu opened at a point, for the right click and the Menu key. Same keyboard model as Menu:
 * arrows, Home, End, Escape; focus returns to where it was.
 */
export function ContextMenu({ at, label, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>();
  const [focus, setFocus] = useState(0);
  const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);

  // Keep the position from an earlier opening from showing for a frame at the new point.
  const [lastAt, setLastAt] = useState(at);
  if (lastAt !== at) {
    setLastAt(at);
    setPos(undefined);
  }

  useLayoutEffect(() => {
    if (!at) return;
    returnTo.current = document.activeElement;
    const rect = ref.current?.getBoundingClientRect();
    const w = rect?.width ?? 220;
    const h = rect?.height ?? items.length * 36;
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - w - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - h - 8)) });
    setFocus(enabled[0] ?? 0);
    // Position once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  useEffect(() => {
    if (!at) return;
    ref.current?.querySelector<HTMLElement>(`[data-index="${focus}"]`)?.focus();
  }, [at, focus, pos]);

  useEffect(() => {
    if (!at) return;
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [at, onClose]);

  if (!at) return null;

  const close = (restore: boolean) => {
    onClose();
    if (restore && returnTo.current instanceof HTMLElement) returnTo.current.focus();
  };
  const move = (d: number) => {
    const idx = enabled.indexOf(focus);
    setFocus(enabled[(idx + d + enabled.length) % enabled.length] ?? 0);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const jump = (to: number) => {
      e.preventDefault();
      setFocus(to);
    };
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Home') jump(enabled[0] ?? 0);
    else if (e.key === 'End') jump(enabled[enabled.length - 1] ?? 0);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === 'Tab') close(false);
  };

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={cx('ys-menu', 'ys-menu--context')}
      style={{ left: pos?.left ?? at.x, top: pos?.top ?? at.y, visibility: pos ? 'visible' : 'hidden' }}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) => (
        <div key={item.id} role="none">
          {item.separatorBefore ? <div role="separator" className="ys-menu__separator" /> : null}
          <button
            type="button"
            role="menuitem"
            data-index={i}
            aria-disabled={item.disabled || undefined}
            tabIndex={i === focus ? 0 : -1}
            className={cx('ys-menu__item', item.danger && 'is-danger', item.disabled && 'is-disabled')}
            onMouseEnter={() => !item.disabled && setFocus(i)}
            onClick={() => {
              if (item.disabled) return;
              close(false);
              item.onSelect();
            }}
          >
            {item.icon ? (
              <span className="ys-menu__icon" aria-hidden="true">
                {item.icon}
              </span>
            ) : null}
            <span>{item.label}</span>
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
