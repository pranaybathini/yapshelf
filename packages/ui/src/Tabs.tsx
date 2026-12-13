import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

export interface TabItem {
  id: string;
  label: ReactNode;
  /** Shown after the label, e.g. a count. */
  meta?: ReactNode;
}

export interface TabsProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** The panel for the selected tab. */
  children: ReactNode;
  className?: string;
}

/**
 * WAI-ARIA tabs with automatic activation: arrow keys move and select, Home/End jump to
 * the ends, and only the selected tab is in the tab order.
 */
export function Tabs({ label, tabs, value, onChange, children, className }: TabsProps) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = Math.max(
    0,
    tabs.findIndex((t) => t.id === value),
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | undefined;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    e.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    refs.current[next]?.focus();
  };

  const selected = tabs[index];
  return (
    <div className={cx('ys-tabs', className)}>
      <div role="tablist" aria-label={label} className="ys-tabs__list" onKeyDown={onKeyDown}>
        {tabs.map((tab, i) => {
          const isSelected = i === index;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`${base}-panel`}
              tabIndex={isSelected ? 0 : -1}
              className={cx('ys-tabs__tab', isSelected && 'is-selected')}
              onClick={() => onChange(tab.id)}
            >
              {tab.label}
              {tab.meta !== undefined ? <span className="ys-tabs__meta">{tab.meta}</span> : null}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel`}
        aria-labelledby={selected ? `${base}-tab-${selected.id}` : undefined}
        tabIndex={0}
        className="ys-tabs__panel"
      >
        {children}
      </div>
    </div>
  );
}
