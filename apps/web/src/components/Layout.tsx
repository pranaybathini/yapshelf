import type { ReactNode } from 'react';
import { GITHUB, SITE } from '../site/config';
import { useRoute } from '../site/route-context';
import { LogoMark } from './Logo';
import { ThemeToggle } from './ThemeToggle';

const NAV = [
  { href: '/features/', label: 'Features' },
  { href: '/how-it-works/', label: 'How it works' },
  { href: '/mcp/', label: 'MCP' },
  { href: '/docs/', label: 'Docs' },
  { href: '/privacy/', label: 'Privacy' },
] as const;

function isCurrent(current: string, href: string): boolean {
  return href === '/docs/' ? current.startsWith('/docs/') : current === href;
}

function NavLinks({ current }: { current: string }) {
  return (
    <ul className="nav-links">
      {NAV.map((item) => (
        <li key={item.href}>
          <a href={item.href} aria-current={isCurrent(current, item.href) ? 'page' : undefined}>
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SiteHeader() {
  const route = useRoute();
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="brand" href="/" aria-label="YapShelf home">
          <LogoMark />
          <span className="brand__name">YapShelf</span>
        </a>
        <nav className="site-nav site-nav--wide" aria-label="Main">
          <NavLinks current={route.path} />
        </nav>
        <div className="site-header__actions">
          <ThemeToggle />
          <a className="button button--small" href="/install/">
            Install
          </a>
          {/* A disclosure works before (and without) JavaScript. */}
          <details className="site-nav site-nav--narrow">
            <summary className="icon-button" aria-label="Menu">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </summary>
            <nav className="site-nav__panel" aria-label="Main">
              <NavLinks current={route.path} />
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

const FOOTER_GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { href: '/features/', label: 'Features' },
      { href: '/how-it-works/', label: 'How it works' },
      { href: '/mcp/', label: 'MCP server' },
      { href: '/install/', label: 'Install' },
      { href: '/app/', label: 'Web workspace' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/docs/', label: 'Documentation' },
      { href: '/docs/getting-started/', label: 'Getting started' },
      { href: '/docs/faq/', label: 'FAQ' },
      { href: '/changelog/', label: 'Changelog' },
    ],
  },
  {
    title: 'Project',
    links: [
      { href: '/open-source/', label: 'Open source' },
      { href: '/privacy/', label: 'Privacy policy' },
      { href: '/contact/', label: 'Contact' },
      { href: GITHUB.repo, label: 'GitHub' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__about">
          <a className="brand" href="/">
            <LogoMark />
            <span className="brand__name">YapShelf</span>
          </a>
          <p>{SITE.tagline}</p>
          <p className="muted">Local-first. No account, no tracking. This site loads nothing from other servers.</p>
        </div>
        {FOOTER_GROUPS.map((group) => (
          <nav key={group.title} className="site-footer__group" aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container site-footer__base">
        <p className="muted">
          Version {SITE.version} in development. ChatGPT is a trademark of OpenAI; Claude is a trademark of Anthropic. YapShelf is
          not affiliated with either.
        </p>
      </div>
    </footer>
  );
}

/** The frame of every marketing and docs page: skip link, header, main landmark, footer. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

/** A standard page opening: eyebrow, the page's one h1 and an introduction. */
export function PageIntro({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="page-hero">
      <div className="page-hero__net" aria-hidden="true" />
      <div className="page-intro container">
        {eyebrow && (
          <p className="eyebrow" data-hero-in>
            {eyebrow}
          </p>
        )}
        <h1 data-hero-in>{title}</h1>
        {children && (
          <div className="lede" data-hero-in>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
