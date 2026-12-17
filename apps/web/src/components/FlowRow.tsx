import type { ReactNode } from 'react';

/**
 * An animated row of cards joined by links with a pulse running along each. Plain HTML and CSS, so
 * it prerenders, wraps to a column on a phone, and stops moving under reduced motion.
 */

const PATHS: Record<string, ReactNode> = {
  chat: <path d="M4 5h16v11H9l-5 4V5Z" />,
  save: <path d="M6 3h9l3 3v15H6V3Zm3 0v5h6V3M9 14h6v7H9z" />,
  folder: <path d="M3 6h7l2 2h9v11H3V6Z" />,
  server: (
    <>
      <rect x="4" y="4" width="16" height="6" rx="1" />
      <rect x="4" y="14" width="16" height="6" rx="1" />
      <path d="M8 7h.01M8 17h.01" />
    </>
  ),
  plug: <path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0V8Zm6 10v3" />,
  spark: <path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z" />,
  shelf: <path d="M4 20V5h4v15M10 20V8h4v12M16 20V3h4v17M3 20h18" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  mark: <path d="M5 4h14v16l-7-4-7 4V4Z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </>
  ),
};

export type FlowIcon = keyof typeof PATHS;

export interface FlowNode {
  icon: FlowIcon;
  kicker?: string;
  name: string;
  desc: string;
  /** Drawn struck through: something YapShelf does not have. */
  none?: boolean;
}

function Icon({ name }: { name: FlowIcon }) {
  return (
    <svg className="flow-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}

export function FlowRow({ nodes, links, label }: { nodes: FlowNode[]; links?: string[]; label: string }) {
  return (
    <ol className="flow-row" aria-label={label} data-reveal-group>
      {nodes.flatMap((n, i) => {
        const items = [
          <li key={n.name} className="flow-row__node" data-none={n.none || undefined}>
            <span className="flow-row__badge">
              <Icon name={n.icon} />
            </span>
            {n.kicker && <span className="flow-row__kicker">{n.kicker}</span>}
            <strong>{n.name}</strong>
            <span>{n.desc}</span>
          </li>,
        ];
        if (i < nodes.length - 1) {
          items.push(
            <li key={`${n.name}-link`} className="flow-row__link" aria-hidden={links?.[i] ? undefined : 'true'}>
              <i />
              {links?.[i] && <span>{links[i]}</span>}
            </li>,
          );
        }
        return items;
      })}
    </ol>
  );
}
