import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { siteOrigin } from './site/config';
import { FEED_PATH, feedXml, renderDocument, robotsTxt, sitemapXml } from './site/document';
import { RouteContext } from './site/route-context';
import { outputFileFor, ROUTES, type RouteDef } from './site/routes';

/** Renders one route's body to HTML. */
export async function renderRoute(route: RouteDef): Promise<string> {
  const { default: Page } = await route.load();
  return renderToString(
    <StrictMode>
      <RouteContext.Provider value={route}>
        <Page />
      </RouteContext.Provider>
    </StrictMode>,
  );
}

export interface OutputFile {
  /** Path relative to dist/. */
  file: string;
  contents: string;
}

/** Every file the prerender writes: one HTML file per route, plus the feed, sitemap.xml and robots.txt. */
export async function prerenderSite(template: string, env: Record<string, string | undefined> = {}): Promise<OutputFile[]> {
  const origin = siteOrigin(env);
  const files: OutputFile[] = [];
  for (const route of ROUTES) {
    const body = await renderRoute(route);
    files.push({ file: outputFileFor(route), contents: renderDocument(template, route, body, origin) });
  }
  files.push({ file: FEED_PATH.slice(1), contents: feedXml(ROUTES, origin) });
  files.push({ file: 'sitemap.xml', contents: sitemapXml(ROUTES, origin) });
  files.push({ file: 'robots.txt', contents: robotsTxt(origin) });
  return files;
}
