import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Heading level of the title. */
  level?: 2 | 3;
}

export function EmptyState({ icon, title, description, action, className, level = 2 }: EmptyStateProps) {
  const H = `h${level}` as const;
  return (
    <div className={cx('ys-empty', className)}>
      {icon ? (
        <div className="ys-empty__icon" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <H className="ys-empty__title">{title}</H>
      {description ? <p className="ys-empty__text">{description}</p> : null}
      {action ? <div className="ys-empty__action">{action}</div> : null}
    </div>
  );
}

export interface SkeletonProps {
  lines?: number;
  className?: string;
  /** Announced to screen readers while content loads. */
  label?: string;
}

export function Skeleton({ lines = 3, className, label = 'Loading' }: SkeletonProps) {
  return (
    <div className={cx('ys-skeleton', className)} role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="ys-skeleton__line" style={{ width: `${92 - ((i * 17) % 40)}%` }} aria-hidden="true" />
      ))}
    </div>
  );
}

export function Kbd({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <kbd className={cx('ys-kbd', className)} {...rest} />;
}

export interface AvatarProps {
  /** Full name, e.g. "ChatGPT". Used for the accessible name when not decorative. */
  label: string;
  /** One or two characters. Defaults to the first letters of the label. */
  monogram?: string;
  tone?: 'neutral' | 'accent' | 'warm' | 'cool';
  size?: 'sm' | 'md';
  /** Decorative avatars sit next to their visible label. */
  decorative?: boolean;
  className?: string;
}

/** A text monogram for an AI provider. Never a brand logo. */
export function Avatar({ label, monogram, tone = 'neutral', size = 'md', decorative = true, className }: AvatarProps) {
  const text = (monogram ?? initials(label)).slice(0, 2);
  return (
    <span
      className={cx('ys-avatar', `ys-avatar--${tone}`, `ys-avatar--${size}`, className)}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
    >
      {text}
    </span>
  );
}

function initials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0]![0]}${words[1]![0]}`.toUpperCase();
  return (words[0] ?? '?').slice(0, 2);
}

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="ys-visually-hidden">{children}</span>;
}
