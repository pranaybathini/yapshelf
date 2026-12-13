import type { ReactNode } from 'react';
import { DOCS_ROUTES } from '../site/routes';
import { useRoute } from '../site/route-context';
import { Layout } from './Layout';

/** Docs frame: a sidebar of every guide, the article with the page's h1, and previous/next links. */
export function DocsLayout({ lede, children }: { lede?: ReactNode; children: ReactNode }) {
  const route = useRoute();
  const index = DOCS_ROUTES.findIndex((r) => r.path === route.path);
  const prev = index > 0 ? DOCS_ROUTES[index - 1] : undefined;
  const next = index >= 0 && index < DOCS_ROUTES.length - 1 ? DOCS_ROUTES[index + 1] : undefined;
  return (
    <Layout>
      <div className="container docs">
        <nav className="docs__nav" aria-label="Documentation">
          <p className="docs__nav-title">Documentation</p>
          <ul>
            {DOCS_ROUTES.map((r) => (
              <li key={r.path}>
                <a href={r.path} aria-current={r.path === route.path ? 'page' : undefined}>
                  {r.navLabel ?? r.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="docs__article prose">
          <h1>{route.title}</h1>
          {lede && <div className="lede">{lede}</div>}
          {children}
          {(prev || next) && (
            <nav className="docs__pager" aria-label="Previous and next guides">
              {prev ? (
                <a className="docs__pager-link" href={prev.path} rel="prev">
                  <span className="muted">Previous</span>
                  <span>{prev.navLabel ?? prev.title}</span>
                </a>
              ) : (
                <span />
              )}
              {next && (
                <a className="docs__pager-link docs__pager-link--next" href={next.path} rel="next">
                  <span className="muted">Next</span>
                  <span>{next.navLabel ?? next.title}</span>
                </a>
              )}
            </nav>
          )}
        </article>
      </div>
    </Layout>
  );
}
