import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverOf, postPath, POSTS, TOPICS } from '../../src/blog/posts';
import { DEMO_CONVERSATIONS } from '../../src/app/demo-data';
import { DEMO_PROMPTS } from '../../src/app/demo-extras';
import { prerenderSite } from '../../src/entry-server';
import { LINK_HOSTS } from '../../scripts/verify-dist.mjs';
import { ALLOWED_LINK_HOSTS } from '../../src/site/config';
import { coverName, DOCS_ROUTES, outputFileFor, ROUTES } from '../../src/site/routes';

const web = join(__dirname, '../..');
const texts = join(web, 'src/blog/content');
const ORIGIN = 'https://yapshelf.pranaybathini.com';
let files: Map<string, string>;

beforeAll(async () => {
  files = new Map((await prerenderSite(readFileSync(join(web, 'index.html'), 'utf8'))).map((f) => [f.file, f.contents]));
});

const pageOf = (slug: string) => files.get(`${postPath(slug).slice(1)}index.html`)!;
const factsOf = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)![1]!) as Record<string, unknown>;

describe('the blog', () => {
  it('has one text for every post and a post for every text', () => {
    expect(readdirSync(texts).sort()).toEqual(POSTS.map((p) => `${p.slug}.md`).sort());
  });

  it.each(POSTS.map((p) => [p.slug, p] as const))('%s is described, dated and long enough to be worth opening', (slug, post) => {
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(post.title.length).toBeLessThanOrEqual(65);
    expect(post.description.length).toBeGreaterThanOrEqual(110);
    expect(post.description.length).toBeLessThanOrEqual(160);
    expect(new Date(`${post.published}T00:00:00Z`).toISOString().slice(0, 10)).toBe(post.published);
    const text = readFileSync(join(texts, `${slug}.md`), 'utf8');
    expect(text.split(/\s+/).length).toBeGreaterThan(400);
    // The page adds the title, so the text starts below it.
    expect(text).not.toMatch(/^# /m);
    expect(text).not.toMatch(/to come|lorem|TODO/i);
  });

  it.each(POSTS.map((p) => [p.slug, p] as const))('%s is a full page with its facts for search engines', (slug, post) => {
    const html = pageOf(slug);
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain(`<time dateTime="${post.published}">`);
    const graph = factsOf(html)['@graph'] as Record<string, unknown>[];
    expect(graph[0]).toMatchObject({ '@type': 'BlogPosting', headline: post.title, datePublished: post.published, mainEntityOfPage: `${ORIGIN}${postPath(slug)}` });
    expect(graph[1]).toMatchObject({ '@type': 'BreadcrumbList' });
  });

  it('links headings, pictures and other pages that exist', () => {
    const known = new Set(ROUTES.map((r) => r.path));
    for (const { slug } of POSTS) {
      const html = pageOf(slug);
      expect(html, slug).toMatch(/href="\/(blog|docs|app|install|mcp)\//);
      for (const [, href] of html.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g)) {
        const [path, hash] = href!.split('#');
        if (/\.\w+$/.test(path!)) continue;
        expect(known.has(path!), `${slug} links to ${href}`).toBe(true);
        // The part after # in the workspace is a place in the app.
        if (hash && path !== '/app/') expect(files.get(outputFileFor(ROUTES.find((r) => r.path === path)!)), `${slug} links to ${href}`).toContain(`id="${hash}"`);
      }
    }
  });

  it('lists every post on the blog, in the feed and in the sitemap', () => {
    const feed = files.get('blog/feed.xml')!;
    expect(feed.match(/<item>/g)).toHaveLength(POSTS.length);
    for (const { slug, published } of POSTS) {
      expect(files.get('blog/index.html')).toContain(`href="${postPath(slug)}"`);
      expect(feed).toContain(`<link>${ORIGIN}${postPath(slug)}</link>`);
      expect(files.get('sitemap.xml')).toContain(`<loc>${ORIGIN}${postPath(slug)}</loc><lastmod>${published}</lastmod>`);
    }
    // The newest first, as the list says it is.
    expect(POSTS.map((p) => p.published)).toEqual(POSTS.map((p) => p.published).sort().reverse());
  });

  it('puts every post under its topic, once', () => {
    const page = files.get('blog/index.html')!;
    const sections = page.split('<section aria-labelledby="topic-').slice(1);
    expect(sections.map((s) => s.slice(0, s.indexOf('"')))).toEqual(TOPICS.map((t) => t.id));
    for (const [at, topic] of TOPICS.entries()) {
      const own = POSTS.filter((p) => p.topic === topic.id);
      expect(own.length, topic.name).toBeGreaterThan(1);
      const cards = [...sections[at]!.split('</section>')[0]!.matchAll(/<a href="(\/blog\/[^"]+\/)"/g)].map((m) => m[1]);
      expect(cards, topic.name).toEqual(own.map((p) => postPath(p.slug)));
    }
  });

  it('says no other numbers about the sample library than it has', () => {
    const said = (slug: string, words: RegExp) => expect(readFileSync(join(texts, `${slug}.md`), 'utf8'), slug).toMatch(words);
    expect(DEMO_CONVERSATIONS).toHaveLength(28);
    expect(DEMO_PROMPTS).toHaveLength(3);
    said('ai-chats-as-art', /has 28 chats/);
    said('prompt-library-for-every-ai', /has three prompts/);
  });

  it('suggests a post on the same topic first', () => {
    for (const { slug, topic } of POSTS) {
      const next = pageOf(slug).split('id="more-posts"')[1]!.match(/href="\/blog\/([^"/]+)\/"/)![1];
      expect(next).not.toBe(slug);
      expect(POSTS.find((p) => p.slug === next)!.topic, slug).toBe(topic);
    }
  });
});

describe('the pictures of posts and guides', () => {
  const pictured = ROUTES.filter((r) => coverName(r));

  it('are there for each post and each guide, in every size', () => {
    expect(pictured).toHaveLength(POSTS.length + DOCS_ROUTES.length - 1);
    for (const route of pictured) for (const path of Object.values(coverOf(coverName(route)!))) expect(existsSync(join(web, 'public', path)), path).toBe(true);
  });

  it('are what a link preview, a search engine and the sitemap show', () => {
    for (const route of pictured) {
      const html = files.get(outputFileFor(route))!;
      const image = `${ORIGIN}${coverOf(coverName(route)!).jpeg}`;
      expect(html).toContain(`<meta property="og:image" content="${image}" />`);
      expect(files.get('sitemap.xml')).toContain(`<image:loc>${image}</image:loc>`);
      if (route.post) expect(html).toContain(`"image":"${image}"`);
    }
  });

  it('are on the cards that lead there, without text to repeat the title', () => {
    for (const [page, names] of [['blog/index.html', POSTS.map((p) => p.slug)], ['docs/index.html', pictured.filter((r) => !r.post).map((r) => coverName(r)!)], ['index.html', POSTS.slice(0, 3).map((p) => p.slug)]] as const)
      for (const name of names) expect(files.get(page), `${name} on ${page}`).toMatch(new RegExp(`<img class="cover"[^>]*src="/covers/${name}-small.webp"[^>]*alt=""`));
  });
});

describe('every page', () => {
  it('has the pictures it shows, in every theme', () => {
    const pictures = new Set([...files.values()].flatMap((html) => [...html.matchAll(/(?:src|content)="(?:https:\/\/yapshelf\.pranaybathini\.com)?(\/(?:shots\/[^"]+|covers\/[^"]+|og\.\w+))"/g)].map((m) => m[1]!)));
    expect([...pictures].some((p) => p.startsWith('/shots/'))).toBe(true);
    expect(pictures).toContain('/og.png');
    for (const path of pictures) expect(existsSync(join(web, 'public', path)), path).toBe(true);
  });

  it('leads to the policies and to the person behind YapShelf', () => {
    for (const route of ROUTES.filter((r) => r.section !== 'app')) {
      const footer = files.get(outputFileFor(route))!.split('<footer')[1] ?? '';
      for (const href of ['/privacy/', '/terms/', '/security/', '/blog/', 'https://pranaybathini.com']) expect(footer, `${route.path} footer`).toContain(`href="${href}"`);
    }
  });

  it('has a description that search engines show whole', () => {
    for (const route of ROUTES.filter((r) => !r.noindex)) expect(route.description.length, route.path).toBeLessThanOrEqual(200);
  });

  it('may link to the hosts that the check of the built site knows', () => {
    expect([...LINK_HOSTS].sort()).toEqual([...ALLOWED_LINK_HOSTS].sort());
  });
});
