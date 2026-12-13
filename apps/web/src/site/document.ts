import { SITE } from './config';
import { fullTitle, NOT_FOUND_PATH, type RouteMeta } from './routes';

/**
 * Content security policy for every built page. No inline scripts or styles, no third-party
 * hosts: scripts, styles, fonts and workers come from the site itself. `blob:` images and
 * downloads are allowed for files the web workspace makes on the device.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Absolute URL of a route on the public site. */
export function canonicalUrl(route: RouteMeta, origin: string): string {
  return `${origin}${route.path === NOT_FOUND_PATH ? '/' : route.path}`;
}

/** The per-page tags: title, description, canonical link, Open Graph and robots. */
export function headTags(route: RouteMeta, origin: string): string {
  const title = escapeHtml(fullTitle(route));
  const description = escapeHtml(route.description);
  const url = escapeHtml(canonicalUrl(route, origin));
  const image = escapeHtml(`${origin}/og.svg`);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE.name)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(`${SITE.name}: ${SITE.tagline}`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  if (route.noindex) tags.push('<meta name="robots" content="noindex" />');
  return tags.join('\n    ');
}

export const CSP_PLACEHOLDER = '<!--csp-->';
export const HEAD_PLACEHOLDER = '<!--head-->';
export const APP_PLACEHOLDER = '<!--app-->';

/** Fills the built index.html template with one page. */
export function renderDocument(template: string, route: RouteMeta, bodyHtml: string, origin: string): string {
  for (const marker of [CSP_PLACEHOLDER, HEAD_PLACEHOLDER, APP_PLACEHOLDER]) {
    if (!template.includes(marker)) throw new Error(`The HTML template is missing ${marker}`);
  }
  return template
    .replace(CSP_PLACEHOLDER, `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
    .replace(HEAD_PLACEHOLDER, headTags(route, origin))
    .replace(APP_PLACEHOLDER, () => bodyHtml);
}

/** sitemap.xml for every indexable route. */
export function sitemapXml(routes: readonly RouteMeta[], origin: string): string {
  const urls = routes
    .filter((r) => !r.noindex)
    .map((r) => `  <url><loc>${escapeHtml(canonicalUrl(r, origin))}</loc></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(origin: string): string {
  return `User-agent: *\nAllow: /\nDisallow: /app/\n\nSitemap: ${origin}/sitemap.xml\n`;
}
