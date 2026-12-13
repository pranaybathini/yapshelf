import type { ReactNode } from 'react';

export function Callout({ tone = 'note', title, children }: { tone?: 'note' | 'warn'; title?: string; children: ReactNode }) {
  return (
    <aside className={`callout callout--${tone}`}>
      {title && <p className="callout__title">{title}</p>}
      <div className="callout__body">{children}</div>
    </aside>
  );
}
