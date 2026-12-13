import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  /** Heading level for the title, so panels fit the page outline. */
  level?: 2 | 3 | 4;
  actions?: ReactNode;
  /** Render as a <section> (default) or a plain <div>. */
  as?: 'section' | 'div';
  padded?: boolean;
}

/** A bordered region with an optional heading row. */
export function Panel({ title, level = 2, actions, as = 'section', padded = true, className, children, ...rest }: PanelProps) {
  const Tag = as;
  const H = `h${level}` as const;
  const titleId = useId();
  // A titled section is named by its heading, so it is listed as a landmark region.
  const named = title && !rest['aria-label'] && !rest['aria-labelledby'];
  return (
    <Tag className={cx('ys-panel', padded && 'ys-panel--padded', className)} aria-labelledby={named ? titleId : undefined} {...rest}>
      {title || actions ? (
        <header className="ys-panel__header">
          {title ? (
            <H id={titleId} className="ys-panel__title">
              {title}
            </H>
          ) : (
            <span />
          )}
          {actions ? <div className="ys-panel__actions">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </Tag>
  );
}

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

/** A quiet surface for one thing. Not a template grid: use sparingly. */
export function Card({ interactive, className, ...rest }: CardProps) {
  return <div className={cx('ys-card', interactive && 'ys-card--interactive', className)} {...rest} />;
}
