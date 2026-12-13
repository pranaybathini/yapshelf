import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { trapTab } from './focus';
import { useAnchoredPosition, type Placement } from './position';

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Makes the item a checkbox item; the menu stays open when it is toggled. */
  checked?: boolean;
  /** Draws a separator before this item. */
  separatorBefore?: boolean;
}

export interface MenuTriggerProps {
  ref: Ref<HTMLButtonElement>;
  id: string;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

export interface MenuProps {
  /** Accessible name of the menu, usually the trigger's label. */
  label: string;
  items: readonly MenuItem[];
  renderTrigger: (props: MenuTriggerProps) => ReactNode;
  placement?: Placement;
  /** Shown when there are no items. */
  emptyText?: string;
}

/**
 * WAI-ARIA menu button. Enter, Space or ArrowDown opens on the first item, ArrowUp on the
 * last; arrows, Home and End move; typing a letter jumps; Escape closes and returns focus.
 */
export function Menu({ label, items, renderTrigger, placement = 'bottom-start', emptyText = 'Nothing here yet' }: MenuProps) {
  const id = useId();
  const triggerId = `${id}-trigger`;
  const menuId = `${id}-menu`;
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const pos = useAnchoredPosition(trigger, open, placement);
  const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }, []);

  const openAt = (where: 'first' | 'last') => {
    setFocusIndex(where === 'first' ? (enabled[0] ?? 0) : (enabled[enabled.length - 1] ?? 0));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const el = menu.current?.querySelector<HTMLElement>(`[data-index="${focusIndex}"]`);
    (el ?? menu.current)?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, close]);

  const move = (delta: number) => {
    if (!enabled.length) return;
    const at = enabled.indexOf(focusIndex);
    const next = enabled[(at + delta + enabled.length) % enabled.length]!;
    setFocusIndex(next);
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        move(-1);
        break;
      case 'Home':
        e.preventDefault();
        setFocusIndex(enabled[0] ?? 0);
        break;
      case 'End':
        e.preventDefault();
        setFocusIndex(enabled[enabled.length - 1] ?? 0);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case 'Tab':
        close(false);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const k = e.key.toLowerCase();
          const at = enabled.indexOf(focusIndex);
          const order = [...enabled.slice(at + 1), ...enabled.slice(0, at + 1)];
          const hit = order.find((i) => items[i]!.label.toLowerCase().startsWith(k));
          if (hit !== undefined) setFocusIndex(hit);
        }
    }
  };

  const select = (item: MenuItem) => {
    if (item.disabled) return;
    item.onSelect();
    if (item.checked === undefined) close();
  };

  return (
    <>
      {renderTrigger({
        ref: trigger,
        id: triggerId,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: () => (open ? close(false) : openAt('first')),
        onKeyDown: (e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openAt('first');
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            openAt('last');
          }
        },
      })}
      {open
        ? createPortal(
            <div
              ref={menu}
              id={menuId}
              role="menu"
              aria-label={label}
              aria-labelledby={triggerId}
              tabIndex={-1}
              className={cx('ys-menu', placement === 'bottom-end' && 'ys-menu--end')}
              style={pos ? { top: pos.top, left: pos.left } : undefined}
              onKeyDown={onMenuKey}
            >
              {items.length === 0 ? <p className="ys-menu__empty">{emptyText}</p> : null}
              {items.map((item, i) => (
                <div key={item.id} role="none">
                  {item.separatorBefore ? <div role="separator" className="ys-menu__separator" /> : null}
                  <button
                    type="button"
                    role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                    aria-checked={item.checked === undefined ? undefined : item.checked}
                    aria-disabled={item.disabled || undefined}
                    data-index={i}
                    tabIndex={i === focusIndex ? 0 : -1}
                    className={cx('ys-menu__item', item.danger && 'is-danger', item.disabled && 'is-disabled')}
                    onClick={() => select(item)}
                    onMouseEnter={() => !item.disabled && setFocusIndex(i)}
                  >
                    {item.checked !== undefined ? (
                      <span className={cx('ys-menu__check', item.checked && 'is-on')} aria-hidden="true">
                        {item.checked ? '✓' : ''}
                      </span>
                    ) : item.icon ? (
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
          )
        : null}
    </>
  );
}

export interface PopoverProps {
  open: boolean;
  onClose: () => void;
  anchor: RefObject<HTMLElement | null>;
  /** Accessible name of the popover. */
  label: string;
  children: ReactNode;
  placement?: Placement;
  className?: string;
}

/**
 * A non-modal panel next to its anchor (for small forms like the highlight composer).
 * Focus moves in on open and stays inside; Escape or a click outside closes it and returns
 * focus to the anchor.
 */
export function Popover({ open, onClose, anchor, label, children, placement = 'bottom-start', className }: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null);
  const pos = useAnchoredPosition(anchor, open, placement);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const anchorEl = anchor.current;
    const first = panel.current?.querySelector<HTMLElement>('[autofocus], input, textarea, select, button');
    (first ?? panel.current)?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !anchor.current?.contains(t)) onCloseRef.current();
    };
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      const back = anchorEl ?? previous;
      if (back?.isConnected) back.focus();
    };
  }, [open, anchor]);

  if (!open) return null;
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className={cx('ys-popover', placement === 'bottom-end' && 'ys-popover--end', className)}
      style={pos ? { top: pos.top, left: pos.left } : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (panel.current) {
          trapTab(e, panel.current);
        }
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
