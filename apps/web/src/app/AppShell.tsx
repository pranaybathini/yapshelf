import type { ReactNode } from 'react';
import { LogoMark } from '../components/Logo';

/** The app's top bar. Rendered at build time in the shell and again by the live app. */
export function AppBar({ children }: { children?: ReactNode }) {
  return (
    <header className="app-bar">
      <a className="brand" href="/">
        <LogoMark size={20} />
        <span className="brand__name">YapShelf</span>
      </a>
      <span className="app-bar__label">Web workspace</span>
      <div className="app-bar__actions">{children}</div>
    </header>
  );
}

/**
 * What /app/index.html contains before JavaScript runs: a loading state, and a plain
 * explanation for browsers with scripts turned off. The live app replaces it.
 */
export default function AppShell() {
  return (
    <div className="app">
      <AppBar>
        <a className="button button--small" href="/">
          Back to the site
        </a>
      </AppBar>
      <main id="main" className="app-main app-main--center">
        <h1 className="visually-hidden">YapShelf web workspace</h1>
        <p className="app-loading" role="status">
          Loading the workspace…
        </p>
        <noscript>
          <p className="app-note">
            The workspace runs entirely in your browser and needs JavaScript. Everything else on this site works without it.
          </p>
        </noscript>
      </main>
    </div>
  );
}
