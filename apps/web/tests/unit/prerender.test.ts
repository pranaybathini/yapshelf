import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { htmlProblems } from '../../scripts/verify-dist.mjs';
import { prerenderSite } from '../../src/entry-server';
import { SITE } from '../../src/site/config';
import { CSP } from '../../src/site/document';
import { APP_PATH, matchRoute, normalizePath, NOT_FOUND_PATH, outputFileFor, ROUTES } from '../../src/site/routes';

const template = readFileSync(join(__dirname, '../../index.html'), 'utf8');
const ORIGIN = 'https://yapshelf.pranaybathini.com';

let files: Map<string, string>;

beforeAll(async () => {
  files = new Map((await prerenderSite(template)).map((f) => [f.file, f.contents]));
});

function count(html: string, re: RegExp): number {
  return html.match(re)?.length ?? 0;
}

describe('route table', () => {
  it('has unique, slash-terminated paths and unique output files', () => {
    const paths = ROUTES.map((r) => r.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) expect(p).toMatch(/^\/([a-z0-9-]+\/)*$/);
    expect(new Set(ROUTES.map(outputFileFor)).size).toBe(ROUTES.length);
  });

  it('includes every page the site promises', () => {
    const expected = [
      '/',
      '/features/',
      '/how-it-works/',
      '/mcp/',
      '/privacy/',
      '/open-source/',
      '/docs/',
      '/docs/getting-started/',
      '/docs/extension/',
      '/docs/projects-and-highlights/',
      '/docs/knowledge/',
      '/docs/mcp/',
      '/docs/backup-and-sync/',
      '/docs/faq/',
      '/changelog/',
      '/install/',
      '/contact/',
      APP_PATH,
      NOT_FOUND_PATH,
    ];
    expect(ROUTES.map((r) => r.path).sort()).toEqual([...expected].sort());
  });

  it('matches locations to routes', () => {
    expect(normalizePath('/features')).toBe('/features/');
    expect(normalizePath('/docs/mcp/index.html')).toBe('/docs/mcp/');
    expect(matchRoute('/docs/faq').path).toBe('/docs/faq/');
    expect(matchRoute('/app').path).toBe(APP_PATH);
    expect(matchRoute('/app/projects/123').path).toBe(APP_PATH);
    expect(matchRoute('/nope').path).toBe(NOT_FOUND_PATH);
    expect(outputFileFor(matchRoute('/'))).toBe('index.html');
    expect(outputFileFor(matchRoute('/docs/mcp/'))).toBe('docs/mcp/index.html');
    expect(outputFileFor(matchRoute('/missing'))).toBe('404.html');
  });
});

describe('prerendered pages', () => {
  it('writes one HTML file per route plus sitemap and robots', () => {
    expect(files.size).toBe(ROUTES.length + 2);
    expect(files.has('sitemap.xml')).toBe(true);
    expect(files.has('robots.txt')).toBe(true);
  });

  it.each(ROUTES.map((r) => [r.path, r] as const))('%s has its title, one h1, description, canonical and CSP', (_path, route) => {
    const html = files.get(outputFileFor(route))!;
    expect(html).toBeDefined();
    expect(count(html, /<title>/g)).toBe(1);
    expect(html).toContain(`<title>${route.path === '/' ? `YapShelf — ${route.title}` : `${route.title} · YapShelf`}</title>`);
    expect(count(html, /<h1[\s>]/g)).toBe(1);
    expect(count(html, /<meta name="description" content="[^"]{50,}"/g)).toBe(1);
    expect(count(html, /<link rel="canonical" href="https:\/\/[^"]+"/g)).toBe(1);
    expect(html).toContain(`http-equiv="Content-Security-Policy" content="${CSP}"`);
    expect(html).toContain('property="og:image"');
    expect(html).not.toContain('<!--app-->');
    expect(html).not.toContain('<!--head-->');
    if (route.noindex) expect(html).toContain('<meta name="robots" content="noindex" />');
    else expect(html).not.toContain('noindex');
  });

  it.each(ROUTES.map((r) => [r.path, r] as const))('%s loads nothing from other servers', (_path, route) => {
    const html = files.get(outputFileFor(route))!;
    expect(htmlProblems(html, new URL(ORIGIN).host)).toEqual([]);
    for (const m of html.matchAll(/<(?:script|link|img|iframe|source)\b[^>]*\s(?:src|href)="([^"]+)"/g)) {
      const url = m[1]!;
      if (url.startsWith('https://')) expect(new URL(url).origin).toBe(ORIGIN); // canonical only
      else expect(url.startsWith('/')).toBe(true);
    }
  });

  it('only links to known pages, GitHub or the Chrome Web Store', () => {
    const known = new Set(ROUTES.map((r) => r.path));
    for (const [file, html] of files) {
      if (!file.endsWith('.html')) continue;
      for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
        const href = m[1]!;
        if (href.startsWith('#')) continue;
        if (href.startsWith('/')) {
          expect(known.has(href.split('#')[0]!), `${file} links to ${href}`).toBe(true);
        } else {
          expect(['github.com', 'chromewebstore.google.com'], `${file} links to ${href}`).toContain(new URL(href).host);
        }
      }
    }
  });

  it('renders the full content of marketing and docs pages, and only a shell for the app', () => {
    expect(files.get('index.html')).toContain('Your memory.');
    expect(files.get('docs/mcp/index.html')).toContain('search_conversations');
    expect(files.get('mcp/index.html')).toContain('yapshelf://projects/{id}/decisions');
    expect(files.get('mcp/index.html')).toContain('node /path/to/yapshelf/apps/mcp/dist/index.js');
    const app = files.get('app/index.html')!;
    expect(app).toContain('Loading the workspace');
    expect(app).not.toContain('site-footer');
  });

  it('keeps the GitHub link in one place', () => {
    const html = [...files.values()].join('\n');
    const githubLinks = html.match(/https:\/\/github\.com\/[^"#\s<]+/g) ?? [];
    expect(githubLinks.length).toBeGreaterThan(0);
    for (const link of githubLinks) expect(link.startsWith(SITE.githubUrl)).toBe(true);
  });

  it('lists indexable pages in the sitemap and points robots at it', () => {
    const sitemap = files.get('sitemap.xml')!;
    expect(sitemap).toContain(`<loc>${ORIGIN}/</loc>`);
    expect(sitemap).toContain(`<loc>${ORIGIN}/docs/faq/</loc>`);
    expect(sitemap).not.toContain('/app/');
    expect(sitemap).not.toContain('/404/');
    expect(count(sitemap, /<url>/g)).toBe(ROUTES.filter((r) => !r.noindex).length);
    expect(files.get('robots.txt')).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it('uses the site address from YAPSHELF_SITE_URL when set', async () => {
    const out = await prerenderSite(template, { YAPSHELF_SITE_URL: 'https://shelf.test/' });
    const home = out.find((f) => f.file === 'index.html')!.contents;
    expect(home).toContain('<link rel="canonical" href="https://shelf.test/" />');
    await expect(prerenderSite(template, { YAPSHELF_SITE_URL: 'http://insecure.test' })).rejects.toThrow(/https/);
  });
});
