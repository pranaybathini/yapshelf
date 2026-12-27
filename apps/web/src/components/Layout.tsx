import type { ReactNode } from 'react';
import { GITHUB, MAKER, SITE } from '../site/config';
import { useRoute } from '../site/route-context';
import { Brand } from './Logo';
import { ThemeSwitch } from './ThemeSwitch';

const NAV = [
  { href: '/features/', label: 'Features' },
  { href: '/docs/', label: 'Docs' },
  { href: '/mcp/', label: 'MCP' },
  { href: '/blog/', label: 'Blog' },
  { href: '/support/', label: 'Support' },
] as const;

function isCurrent(current: string, href: string): boolean {
  return href === '/docs/' || href === '/blog/' ? current.startsWith(href) : current === href;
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

function GitHubMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export function SiteHeader() {
  const route = useRoute();
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand />
        <nav className="site-nav site-nav--wide" aria-label="Main">
          <NavLinks current={route.path} />
        </nav>
        <div className="site-header__actions">
          <ThemeSwitch />
          <a className="icon-link" href={GITHUB.repo} aria-label="YapShelf on GitHub" title="YapShelf on GitHub">
            <GitHubMark />
          </a>
          <a className="button button--quiet site-header__try" href="/app/">
            Try it
          </a>
          <a className="button button--primary" href={SITE.chromeWebStoreUrl}>
            Add to Chrome
          </a>
          {/* A disclosure works before (and without) JavaScript. */}
          <details className="site-nav site-nav--narrow">
            <summary aria-label="Menu">
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M4 8h16M4 16h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </summary>
            <nav className="site-nav__panel" aria-label="Main">
              <NavLinks current={route.path} />
              <a href="/app/">Try the demo</a>
              <ThemeSwitch />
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
      { href: '/mcp/', label: 'MCP server' },
      { href: SITE.chromeWebStoreUrl, label: 'Chrome Web Store' },
      { href: '/install/', label: 'Install guide' },
      { href: '/app/', label: 'Try it in the browser' },
      { href: '/changelog/', label: 'Changelog' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/blog/', label: 'Blog' },
      { href: '/blog/how-yapshelf-works/', label: 'How YapShelf works' },
      { href: '/docs/', label: 'Documentation' },
      { href: '/docs/getting-started/', label: 'Getting started' },
      { href: '/docs/faq/', label: 'Questions and answers' },
    ],
  },
  {
    title: 'Policies',
    links: [
      { href: '/privacy/', label: 'Privacy' },
      { href: '/terms/', label: 'Terms' },
      { href: '/security/', label: 'Security' },
      { href: '/open-source/', label: 'Open source' },
    ],
  },
  {
    title: 'Pranay Bathini',
    links: [
      { href: MAKER.site, label: 'pranaybathini.com' },
      { href: MAKER.blog, label: 'Personal blog' },
      { href: MAKER.stilltab, label: 'Stilltab' },
      { href: MAKER.spriteBuddy, label: 'Sprite Buddy' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__top">
          <div className="site-footer__about">
            <Brand />
            <p>
              A personal project by <a href={MAKER.site}>pranaybathini.com</a>. It is free, open source and has no account, no ads and no tracking.
            </p>
            <p className="site-footer__help">
              <a href="/support/">Support</a>
              <a href="/support/#help">Get help</a>
              <a href={GITHUB.repo}>GitHub</a>
            </p>
          </div>
          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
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
        <div className="site-footer__base">
          <p>
            Made by <a href={MAKER.site}>{MAKER.name}</a>. Version {SITE.version}, under the GPL 3.0 licence.
          </p>
          <p>ChatGPT, Claude, Gemini and the other names belong to their owners. YapShelf is not affiliated with any of them.</p>
        </div>
      </div>
    </footer>
  );
}

/** The frame of every marketing and docs page: skip link, header, main landmark, footer. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** A standard page opening: the page's one h1 and an introduction. */
export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="container page-intro">
      <h1>{title}</h1>
      {children && <div className="lede">{children}</div>}
    </div>
  );
}

export interface Heading {
  id: string;
  title: string;
}

/** A page of text: the opening, the text, and beside it the way to each heading. */
export function TextPage({ title, intro, headings, children }: { title: string; intro?: ReactNode; headings?: Heading[]; children: ReactNode }) {
  return (
    <Layout>
      <PageIntro title={title}>{intro}</PageIntro>
      <div className={headings ? 'container text-page text-page--toc' : 'container text-page'}>
        {headings && <Contents headings={headings} />}
        <div className="prose">{children}</div>
      </div>
    </Layout>
  );
}

export function Contents({ headings }: { headings: Heading[] }) {
  return (
    <nav className="toc" aria-label="On this page">
      <p>On this page</p>
      <ul>
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`}>{h.title}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
