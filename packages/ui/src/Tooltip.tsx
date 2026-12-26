import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';
import { anchoredPosition, type Position } from './position';

type TriggerProps = { 'aria-describedby'?: string };

export interface TooltipProps {
  label: string;
  /** One focusable element. */
  children: ReactElement<TriggerProps>;
  /**
   * When true (default) the tooltip text describes the element (aria-describedby). Set false
   * when the element's accessible name already says the same thing, e.g. icon buttons.
   */
  describe?: boolean;
  delay?: number;
  /** Which side of the element it appears on. */
  placement?: 'top' | 'right' | 'bottom-end';
}

/**
 * Shows a short label on hover and on keyboard focus. Escape hides it (WCAG 1.4.13).
 * Never put interactive content or essential information only in a tooltip.
 */
export function Tooltip({ label, children, describe = true, delay = 400, placement = 'top' }: TooltipProps) {
  const id = useId();
  const [pos, setPos] = useState<Position>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPos(undefined);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pos]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (el: HTMLElement, wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPos(anchoredPosition(el.getBoundingClientRect(), placement, placement === 'bottom-end' ? 16 : 6)), wait);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setPos(undefined);
  };

  const described = children.props['aria-describedby'];
  const trigger = describe
    ? cloneElement(children, { 'aria-describedby': [described, id].filter(Boolean).join(' ') })
    : children;
  const target = (e: { currentTarget: HTMLElement }) => (e.currentTarget.firstElementChild as HTMLElement | null) ?? e.currentTarget;

  return (
    <>
      <span
        className="ys-tooltip-anchor"
        onMouseEnter={(e: MouseEvent<HTMLElement>) => show(target(e), delay)}
        onMouseLeave={hide}
        onFocus={(e: FocusEvent<HTMLElement>) => {
          if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) show(target(e), 0);
        }}
        onBlur={hide}
      >
        {trigger}
      </span>
      {describe ? (
        <span id={id} className="ys-visually-hidden">
          {label}
        </span>
      ) : null}
      {pos
        ? createPortal(
            <span className={placement === 'top' ? 'ys-tooltip' : `ys-tooltip ys-tooltip--${placement}`} role="tooltip" aria-hidden="true" style={{ top: pos.top, left: pos.left }}>
              {label}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
