import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { prerenderSite } from '../../src/entry-server';
import { GITHUB, SUPPORT } from '../../src/site/config';
import { ROUTES } from '../../src/site/routes';

const web = join(__dirname, '../..');
let files: Map<string, string>;

beforeAll(async () => {
  files = new Map((await prerenderSite(readFileSync(join(web, 'index.html'), 'utf8'))).map((f) => [f.file, f.contents]));
});

describe('the menu', () => {
  it('has the five places in order, on a wide screen and in the menu of a narrow one', () => {
    const header = files.get('index.html')!.split('<header')[1]!.split('</header>')[0]!;
    const lists = [...header.matchAll(/<ul class="nav-links">(.*?)<\/ul>/gs)].map((m) => [...m[1]!.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)</g)].map((a) => `${a[2]} ${a[1]}`));
    const places = ['Features /features/', 'Docs /docs/', 'MCP /mcp/', 'Blog /blog/', 'Support /support/'];
    expect(lists).toEqual([places, places]);
  });

  it('leads to the source on every page', () => {
    for (const [file, html] of files) {
      if (!file.endsWith('.html') || file.startsWith('app/')) continue;
      expect(html.split('<header')[1]!.split('</header>')[0], file).toMatch(new RegExp(`<a [^>]*href="${GITHUB.repo}"[^>]*aria-label="YapShelf on GitHub"`));
    }
  });
});

describe('the support page', () => {
  it('has every way to give and every way to get help', () => {
    const html = files.get('support/index.html')!;
    for (const href of [SUPPORT.sponsor, SUPPORT.koFi, SUPPORT.coffee, GITHUB.newIssue, GITHUB.security]) expect(html).toContain(`href="${href}"`);
    expect(html).toContain(`href="${SUPPORT.upi.replaceAll('&', '&amp;')}"`);
    expect(html).toContain('src="/support/upi-qr.svg"');
    expect(html).toContain('id="help"');
  });
});

describe('the first screen in three themes', () => {
  const css = readFileSync(join(web, 'src/styles/site.css'), 'utf8');

  it('is as dark on a dark device as when a reader picks dark', () => {
    const values = (block: string) => [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => `${m[1]}: ${m[2]!.replace(/\s+/g, ' ')}`);
    const picked = css.match(/:root\[data-ys-theme='midnight'\] \.scene \{([^}]*)\}/)![1]!;
    const device = css.match(/:root:not\(\[data-ys-theme\]\) \.scene \{([^}]*)\}/)![1]!;
    expect(values(picked).length).toBeGreaterThan(8);
    expect(values(device)).toEqual(values(picked));
  });
});

describe('addresses that moved', () => {
  it('lead to a page that is there, with and without the last slash', () => {
    const rules = readFileSync(join(web, 'public/_redirects'), 'utf8').split('\n').filter((line) => line && !line.startsWith('#')).map((line) => line.split(/\s+/));
    const pages = new Set(ROUTES.map((r) => r.path));
    expect(rules.map(([from]) => from)).toEqual(['/how-it-works/', '/how-it-works', '/contact/', '/contact']);
    for (const [from, to, status] of rules) {
      expect(pages.has(from!), from).toBe(false);
      expect(pages.has(to!), to).toBe(true);
      expect(status).toBe('301');
    }
  });
});
