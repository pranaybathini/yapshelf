import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

/** The knowledge types that have colour tokens (`--ys-<type>`). */
export const KNOWLEDGE_TONES = ['decision', 'idea', 'question', 'note', 'learning', 'solution', 'task', 'reference'] as const;
export type KnowledgeTone = (typeof KNOWLEDGE_TONES)[number];

export type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx('ys-badge', `ys-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
}

export interface KnowledgeTypeBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  type: KnowledgeTone;
  /** Visible label, e.g. "Decision". */
  label: string;
}

/** A type label with its colour shown as a small square, so colour is never the only signal. */
export function KnowledgeTypeBadge({ type, label, className, ...rest }: KnowledgeTypeBadgeProps) {
  return (
    <span className={cx('ys-type-badge', `ys-tone-${type}`, className)} {...rest}>
      <span className="ys-type-badge__swatch" aria-hidden="true" />
      {label}
    </span>
  );
}

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  children: ReactNode;
  /** When given, the tag shows a remove button with this accessible label. */
  onRemove?: () => void;
  removeLabel?: string;
  /** A project colour name (`--ys-project-<color>`), shown as a dot. */
  color?: string;
}

export function Tag({ children, onRemove, removeLabel, color, className, ...rest }: TagProps) {
  return (
    <span className={cx('ys-tag', className)} {...rest}>
      {color ? <span className="ys-tag__dot" style={{ background: `var(--ys-project-${color})` }} aria-hidden="true" /> : null}
      <span className="ys-tag__text">{children}</span>
      {onRemove ? (
        <button type="button" className="ys-tag__remove" aria-label={removeLabel ?? 'Remove'} onClick={onRemove}>
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </span>
  );
}
