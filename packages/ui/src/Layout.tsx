import { Menu, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { Tooltip } from './Tooltip';

export interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
  /** Id of the main region, used by the skip link. */
  mainId?: string;
  className?: string;
}

/** Sidebar + main layout with a skip link as the first focusable element. */
export function AppShell({ sidebar, children, mainId = 'ys-main', className }: AppShellProps) {
  return (
    <div className={cx('ys-shell', className)}>
      <a className="ys-skip-link" href={`#${mainId}`} onClick={(e) => {
        // Hash routing owns the URL fragment; move focus without navigating.
        e.preventDefault();
        document.getElementById(mainId)?.focus();
      }}>
        Skip to content
      </a>
      <div className="ys-shell__sidebar">{sidebar}</div>
      <main id={mainId} className="ys-shell__main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

export interface SidebarNavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  active?: boolean;
  /** A number shown after the label, e.g. items waiting for review. */
  count?: number;
  countLabel?: string;
  /** Shown as a hint in the tooltip, e.g. "G H". */
  shortcut?: string;
}

export interface SidebarGroup {
  /** A short name for the group, shown above it (and as its accessible name). */
  label?: string;
  items: readonly SidebarNavItem[];
}

export interface SidebarProps {
  /** Brand or title row. */
  header?: ReactNode;
  label: string;
  items: readonly SidebarNavItem[];
  /** Named groups of links. When given they replace `items`. */
  groups?: readonly SidebarGroup[];
  /** A quieter second group below the main one (settings, connections). */
  secondaryItems?: readonly SidebarNavItem[];
  footer?: ReactNode;
  children?: ReactNode;
  /** Icons only; each label moves into a tooltip and stays as the accessible name. */
  collapsed?: boolean;
  /** On a phone the links live in a sheet under the top bar. This opens and closes it. */
  menu?: { open: boolean; onToggle: () => void };
}

export function Sidebar({ header, label, items, groups, secondaryItems, footer, children, collapsed = false, menu }: SidebarProps) {
  return (
    <nav className={cx('ys-sidebar', collapsed && 'is-collapsed', menu?.open && 'is-menu-open')} aria-label={label}>
      {header ? <div className="ys-sidebar__header">{header}</div> : null}
      {menu ? (
        <button type="button" className="ys-sidebar__menu-btn" aria-expanded={menu.open} aria-controls="ys-sidebar-sheet" onClick={menu.onToggle}>
          {menu.open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          {menu.open ? 'Close' : 'Menu'}
        </button>
      ) : null}
      <div id="ys-sidebar-sheet" className="ys-sidebar__sheet">
      {groups ? (
        groups.map((g, i) => (
          <div key={g.label ?? i} className="ys-sidebar__group">
            {g.label ? <p className="ys-sidebar__group-label">{g.label}</p> : null}
            <NavList items={g.items} label={g.label} />
          </div>
        ))
      ) : (
        <NavList items={items} />
      )}
      {secondaryItems?.length ? <NavList items={secondaryItems} secondary /> : null}
      {children}
      {footer ? <div className="ys-sidebar__footer">{footer}</div> : null}
      </div>
    </nav>
  );
}

function NavList({ items, secondary = false, label }: { items: readonly SidebarNavItem[]; secondary?: boolean; label?: string }) {
  return (
    <ul className={cx('ys-sidebar__list', secondary && 'ys-sidebar__list--secondary')} aria-label={label}>
      {items.map((item) => {
        const link = (
          <a href={item.href} className={cx('ys-sidebar__link', item.active && 'is-active')} aria-current={item.active ? 'page' : undefined} aria-keyshortcuts={item.shortcut ? item.shortcut.replace(/\s+/g, ' ') : undefined}>
            {item.icon ? (
              <span className="ys-sidebar__icon" aria-hidden="true">
                {item.icon}
              </span>
            ) : null}
            <span className="ys-sidebar__label">{item.label}</span>
            {item.count ? (
              <span className="ys-sidebar__count">
                {item.count}
                {item.countLabel ? <span className="ys-visually-hidden"> {item.countLabel}</span> : null}
              </span>
            ) : null}
          </a>
        );
        const tip = item.shortcut ? `${item.label}  ·  ${item.shortcut}` : item.label;
        return (
          <li key={item.href}>
            <Tooltip label={tip} describe={false} placement="right">
              {link}
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}

export interface SplitViewProps {
  list: ReactNode;
  detail: ReactNode;
  /** On narrow screens only one pane shows; this says which. */
  showDetail?: boolean;
  className?: string;
}

/** List and detail side by side; on narrow screens the detail replaces the list. */
export function SplitView({ list, detail, showDetail = false, className }: SplitViewProps) {
  return (
    <div className={cx('ys-split', showDetail && 'is-detail', className)}>
      <div className="ys-split__list">{list}</div>
      <div className="ys-split__detail">{detail}</div>
    </div>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}

export function PageHeader({ title, description, actions, eyebrow }: PageHeaderProps) {
  return (
    <header className="ys-page-header">
      <div className="ys-page-header__text">
        {eyebrow ? <p className="ys-page-header__eyebrow">{eyebrow}</p> : null}
        <h1 className="ys-page-header__title">{title}</h1>
        {description ? <p className="ys-page-header__description">{description}</p> : null}
      </div>
      {actions ? <div className="ys-page-header__actions">{actions}</div> : null}
    </header>
  );
}
