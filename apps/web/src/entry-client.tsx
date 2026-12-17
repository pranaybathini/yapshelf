import '@yapshelf/ui/tokens.css';
import './styles/fonts.css';
import './styles/site.css';
import './styles/illustrations.css';
import './styles/app.css';
import { StrictMode, type ReactNode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { RouteContext } from './site/route-context';
import { fullTitle, matchRoute } from './site/routes';

async function main(): Promise<void> {
  const container = document.getElementById('root');
  if (!container) return;
  const route = matchRoute(window.location.pathname);

  // The app is client-only: its prerendered HTML is just a loading shell, replaced here.
  if (route.section === 'app') {
    const { default: AppRoute } = await import('./app/AppRoute');
    createRoot(container).render(
      <StrictMode>
        <AppRoute />
      </StrictMode>,
    );
    return;
  }

  const { default: Page } = await route.load();
  const startMotionAfterPaint = () => void import('./motion').then((m) => m.startMotion());
  const tree: ReactNode = (
    <StrictMode>
      <RouteContext.Provider value={route}>
        <Page />
      </RouteContext.Provider>
    </StrictMode>
  );
  if (container.firstElementChild) {
    hydrateRoot(container, tree);
  } else {
    // Development server: pages are not prerendered there.
    document.title = fullTitle(route);
    createRoot(container).render(tree);
  }
  // Marketing and docs pages only; the app returned above.
  requestAnimationFrame(() => requestAnimationFrame(startMotionAfterPaint));
}

void main();
