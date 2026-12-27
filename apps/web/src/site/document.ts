import { MAKER, SITE } from './config';
import { coverOf } from '../blog/posts';
import { APP_PATH, BLOG_PATH, coverName, fullTitle, NOT_FOUND_PATH, type RouteMeta } from './routes';

/**
 * Content security policy for every built page. No inline scripts or styles, no third-party
 * hosts: scripts, styles, fonts and workers come from the site itself. `blob:` images and
 * downloads are allowed for files the web workspace makes on the device.
 */
const csp = (styles: string) => [
  "default-src 'self'",
  "script-src 'self'",
  `style-src ${styles}`,
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

export const CSP = csp("'self'");
/**
 * The workspace also has the drawing board, and the part that reads Mermaid text measures it with inline
 * styles. A style there still cannot load anything from another host.
 */
export const APP_CSP = csp("'self' 'unsafe-inline'");

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Absolute URL of a route on the public site. */
export function canonicalUrl(route: RouteMeta, origin: string): string {
  return `${origin}${route.path === NOT_FOUND_PATH ? '/' : route.path}`;
}

/** The picture of a page for link previews and search engines. */
function imageUrl(route: RouteMeta, origin: string): string {
  const cover = coverName(route);
  return `${origin}${cover ? coverOf(cover).jpeg : '/og.png'}`;
}

/** The per-page tags: title, description, canonical link, Open Graph and robots. */
export function headTags(route: RouteMeta, origin: string): string {
  const title = escapeHtml(fullTitle(route));
  const description = escapeHtml(route.description);
  const url = escapeHtml(canonicalUrl(route, origin));
  const cover = coverName(route);
  const image = escapeHtml(imageUrl(route, origin));
  const imageAlt = route.post?.cover ?? (cover ? route.title : `${SITE.name}: ${SITE.tagline}`);
  const { post } = route;
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${post ? 'article' : 'website'}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE.name)}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${escapeHtml(imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE.name)}" href="${escapeHtml(`${origin}${FEED_PATH}`)}" />`,
  ];
  if (post) {
    tags.push(`<meta property="article:published_time" content="${post.published}" />`, `<meta name="author" content="${escapeHtml(MAKER.name)}" />`);
    if (post.updated) tags.push(`<meta property="article:modified_time" content="${post.updated}" />`);
  }
  const facts = structuredData(route, origin);
  if (facts) tags.push(`<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>`);
  if (route.noindex) tags.push('<meta name="robots" content="noindex" />');
  return tags.join('\n    ');
}

/** What a page is about, in the form search engines read. Data only: a browser never runs it. */
function structuredData(route: RouteMeta, origin: string): object | undefined {
  const maker = { '@type': 'Person', name: MAKER.name, url: MAKER.site };
  if (route.path === '/') {
    return {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE.name,
      description: SITE.description,
      url: `${origin}/`,
      installUrl: SITE.chromeWebStoreUrl,
      applicationCategory: 'BrowserApplication',
      operatingSystem: 'Chrome',
      softwareVersion: SITE.version,
      license: `${SITE.githubUrl}/blob/main/LICENSE`,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: maker,
    };
  }
  const { post } = route;
  if (!post) return undefined;
  const url = canonicalUrl(route, origin);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.description,
        datePublished: post.published,
        dateModified: post.updated ?? post.published,
        mainEntityOfPage: url,
        image: imageUrl(route, origin),
        author: maker,
        publisher: maker,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Blog', item: `${origin}${BLOG_PATH}` },
          { '@type': 'ListItem', position: 2, name: post.title, item: url },
        ],
      },
    ],
  };
}

export const FEED_PATH = `${BLOG_PATH}feed.xml`;

/** The posts for feed readers. */
export function feedXml(routes: readonly RouteMeta[], origin: string): string {
  const items = routes.flatMap((r) => {
    if (!r.post) return [];
    const url = escapeHtml(canonicalUrl(r, origin));
    return [
      `    <item>\n      <title>${escapeHtml(r.post.title)}</title>\n      <link>${url}</link>\n      <guid>${url}</guid>\n      <pubDate>${new Date(`${r.post.published}T00:00:00Z`).toUTCString()}</pubDate>\n      <description>${escapeHtml(r.post.summary)}</description>\n    </item>`,
    ];
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${escapeHtml(SITE.name)}</title>\n    <link>${origin}${BLOG_PATH}</link>\n    <description>${escapeHtml(SITE.tagline)}</description>\n    <language>en</language>\n    <atom:link href="${origin}${FEED_PATH}" rel="self" type="application/rss+xml" />\n${items.join('\n')}\n  </channel>\n</rss>\n`;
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
    .replace(CSP_PLACEHOLDER, `<meta http-equiv="Content-Security-Policy" content="${route.path === APP_PATH ? APP_CSP : CSP}" />`)
    .replace(HEAD_PLACEHOLDER, () => headTags(route, origin))
    .replace(APP_PLACEHOLDER, () => bodyHtml);
}

/** sitemap.xml for every indexable route. */
export function sitemapXml(routes: readonly RouteMeta[], origin: string): string {
  const urls = routes
    .filter((r) => !r.noindex)
    .map((r) => `  <url><loc>${escapeHtml(canonicalUrl(r, origin))}</loc>${r.post ? `<lastmod>${r.post.updated ?? r.post.published}</lastmod>` : ''}${coverName(r) ? `<image:image><image:loc>${escapeHtml(imageUrl(r, origin))}</image:loc></image:image>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(origin: string): string {
  return `User-agent: *\nAllow: /\nDisallow: /app/\n\nSitemap: ${origin}/sitemap.xml\n`;
}
