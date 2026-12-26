// Makes the pictures of the posts and the guides: real drawings and screens on the grounds of the first screen.
// Build first, then: pnpm exec vite preview --port 4183 & node scripts/covers.mjs http://127.0.0.1:4183 [name …]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'http://127.0.0.1:4183';
const only = process.argv.slice(3);
const web = join(import.meta.dirname, '..');
const out = join(web, 'public', 'covers');
const THEMES = { light: 'light', paper: 'paper', dark: 'midnight' };
const GROUNDS = {
  light: { ground: '#f5f8ff', glow: '#cfdffd', line: '#b9cdf0', dot: '#82a8ed' },
  paper: { ground: '#faf9f6', glow: '#efe6d3', line: '#ddd3bf', dot: '#c2b08d' },
  dark: { ground: '#0d1220', glow: '#24407f', line: '#2b3f6b', dot: '#5b8def' },
};

const showAll = async (page) => {
  await page.getByRole('button', { name: 'Show all' }).click();
  await page.waitForTimeout(400);
};
const choose = (name) => (page) => page.getByRole('button', { name }).first().click();

/** A piece of a page of this site. */
const part = (path, selector, act) => ({ path, selector, act });
/** A screen of the app with the sample library. */
const screen = (at, selector, act, width = 1100, height = 760) => ({ path: '/app/', at, selector, act, width, height });
const POPUP = 'data-popup';

/**
 * Each cover: its ground, what is on it and where that is. A place is left, top and width in pixels, `zoom` makes
 * the words larger and `frame` puts a thin window around it.
 */
const COVERS = {
  // posts
  'second-brain-from-ai-chats': { on: 'dark', items: [{ ...part('/', '.live-graph__stage', showAll), left: 150, top: 24, width: 900, size: [900, 900], css: '.live-graph__topics text{font-size:22px!important}' }] },
  'save-chatgpt-claude-gemini-chats': {
    on: 'light',
    items: [{ ...part('/', '.hub'), left: 70, top: 62, width: 1060, css: '.hub{grid-template-columns:215px 1fr 560px!important}.hub__uses,.hub__wires:nth-of-type(2){display:none!important}.hub__pulse{display:none}.site .hub__library p{min-height:0}' }],
  },
  'give-claude-and-codex-a-memory': { on: 'paper', items: [{ ...part('/mcp/', '.player__window'), left: 60, top: 60, width: 1080, css: '.player__controls{display:none!important}' }] },
  'search-all-your-ai-chats': {
    on: 'paper',
    items: [
      {
        ...screen('#/', '[role=dialog]', async (page) => {
          await page.keyboard.press('ControlOrMeta+k');
          await page.getByRole('dialog').getByRole('combobox').or(page.getByRole('dialog').getByRole('searchbox')).or(page.getByRole('dialog').getByRole('textbox')).first().fill('storage');
          await page.waitForTimeout(1200);
        }),
        left: 170,
        top: 70,
        width: 860,
        frame: true,
      },
    ],
  },
  'see-how-your-chats-connect': { on: 'dark', items: [{ ...part('/', '.live-graph__stage'), left: 170, top: 0, width: 860, size: [760, 557], css: '.live-graph__stage text{font-size:15px!important}' }] },
  'markdown-notes-next-to-ai-chats': { on: 'light', items: [{ ...part('/', '.notes-demo .laptop'), left: 110, top: 56, width: 980 }] },
  'how-yapshelf-works': { on: 'light', items: [{ ...part('/mcp/', '.stays__map', choose('With an AI app')), left: 100, top: 62, width: 1000 }] },
  'second-brain-chrome-extension': { on: 'paper', items: [{ [POPUP]: true }] },
  'obsidian-alternative-chrome-extension': {
    on: 'dark',
    items: [
      { image: 'public/shots/graph-dark.webp', left: 70, top: 64, width: 860, frame: true },
      { image: 'public/shots/note-dark.webp', left: 640, top: 250, width: 500, frame: true },
    ],
  },
  'move-a-project-to-another-ai': { on: 'dark', items: [{ ...part('/features/', '.decisions'), left: 260, top: 120, width: 680, zoom: 1.12, sides: ['chatgpt', 'claude'] }] },
  'read-your-chatgpt-export': {
    on: 'dark',
    items: [
      { image: 'public/shots/chat-dark.webp', left: 250, top: 70, width: 880, frame: true },
      { html: '<p class="exchange__ask">chatgpt-export.zip</p>', left: 70, top: 250, width: 330, css: '.exchange__ask{max-width:none;font-size:27px!important;padding:18px 24px!important;box-shadow:0 20px 50px rgb(0 0 0/45%)}' },
    ],
  },
  'back-up-ai-chats': { on: 'dark', items: [{ ...part('/', '.stays__map', choose('Two computers')), left: 100, top: 62, width: 1000 }] },
  'export-ai-chats-to-markdown': { on: 'paper', items: [{ image: 'public/shots/export-paper.webp', left: 130, top: 56, width: 940, frame: true }] },
  'ask-your-own-ai-chats': { on: 'light', items: [{ image: 'public/shots/ask-light.webp', left: 170, top: 56, width: 860, frame: true }] },
  'what-do-you-talk-to-ai-about': { on: 'paper', items: [{ image: 'public/shots/words-paper.webp', left: 110, top: 60, width: 980, frame: true }] },
  'ai-chats-as-art': {
    on: 'dark',
    // Only the heart, on a ground of its own colour.
    items: [
      { html: '<i class="cover-plain"></i>', left: 0, top: 0, width: 1200, css: '.cover-plain{display:block;height:630px;background:#181921}' },
      { image: 'public/shots/heart-dark.webp', left: 84, top: -208, width: 1600 },
    ],
  },
  'decisions-from-ai-chats': {
    on: 'light',
    items: [{ ...screen('#/knowledge', 'main', async (page) => { await page.getByRole('link', { name: /Store routes in SQLite/ }).first().click(); await page.waitForTimeout(700); }), left: 110, top: 56, width: 980, frame: true }],
  },
  'organise-ai-chats': { on: 'paper', items: [{ ...screen('#/projects', 'main'), left: 110, top: 56, width: 980, frame: true }] },
  'compare-ai-answers': { on: 'dark', items: [{ image: 'public/shots/compare-dark.webp', left: 140, top: 60, width: 920, frame: true }] },
  'prompt-library-for-every-ai': { on: 'light', items: [{ image: 'public/shots/prompt-light.webp', left: 120, top: 60, width: 960, frame: true }] },
  // guides
  'docs-getting-started': { on: 'light', items: [{ ...part('/', '.hero-graph__picture--wide'), left: 90, top: 36, width: 1020, size: [980, 528] }] },
  'docs-extension': { on: 'dark', items: [{ [POPUP]: 'alone', left: 330, top: 46, width: 540, zoom: 1.18 }] },
  'docs-graph-and-words': { on: 'dark', items: [{ image: 'public/shots/words-dark.webp', left: 110, top: 60, width: 980, frame: true }] },
  'docs-notes-and-diagrams': { on: 'paper', items: [{ image: 'public/shots/diagram-paper.webp', left: 150, top: 64, width: 900, frame: true }] },
  'docs-projects-and-highlights': { on: 'light', items: [{ ...screen('#/projects', 'main', async (page) => { await page.getByRole('main').getByRole('link', { name: /Trail app/ }).first().click(); await page.waitForTimeout(900); }), left: 110, top: 60, width: 980, frame: true }] },
  'docs-knowledge': { on: 'dark', items: [{ ...screen('#/knowledge', 'main', undefined), left: 110, top: 60, width: 980, frame: true }] },
  'docs-mcp': { on: 'light', items: [{ ...part('/', '.exchange', choose('Tidy up')), left: 230, top: 56, width: 740, css: '.exchange{border:1px solid var(--ys-border-strong);border-radius:20px;background:var(--ys-surface);min-height:0!important}' }] },
  'docs-backup-and-sync': { on: 'paper', items: [{ ...part('/', '.stays__map', choose('Two computers')), left: 100, top: 62, width: 1000 }] },
  'docs-faq': {
    on: 'dark',
    items: [{ html: ['Is it free?', 'Does it read chats I do not save?', 'What if I remove the extension?'].map((q, i) => `<p class="exchange__ask" data-row="${i}">${q}</p>`).join(''), left: 190, top: 120, width: 820, css: '.exchange__ask{justify-self:start;width:max-content;max-width:none;margin:0 0 34px!important;padding:26px 36px;border-radius:32px 32px 10px 32px;font-size:34px}.exchange__ask[data-row="1"]{margin-left:200px!important}.exchange__ask[data-row="2"]{margin-left:60px!important}' }],
  },
};

const browser = await chromium.launch();

async function open(on, viewport = { width: 1300, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: 'reduce', bypassCSP: true });
  await context.addInitScript((theme) => {
    localStorage.setItem('yapshelf.tour', '1');
    localStorage.setItem('yapshelf.appearance', JSON.stringify({ theme }));
  }, THEMES[on]);
  return context.newPage();
}

/** The HTML of one item, with what it shows already in the state it should be in. */
async function htmlOf(item, on) {
  if (item.html) return item.html;
  if (item.image) return `<img src="data:image/webp;base64,${(await readFile(join(web, item.image))).toString('base64')}">`;
  if (item[POPUP]) return popup(item[POPUP] === 'alone');
  const page = await open(on, item.at ? { width: item.width === 860 ? 1100 : 1240, height: 780 } : undefined);
  await page.goto(`${site}${item.path}`);
  let html;
  if (item.at) {
    await page.getByRole('button', { name: 'Load demo data' }).click();
    await page.getByRole('navigation', { name: 'Workspace' }).waitFor();
    await page.evaluate((at) => (location.hash = at), item.at);
    await page.waitForTimeout(900);
    await item.act?.(page);
    await page.addStyleTag({ content: '.ys-dock,.demo-banner{display:none!important}' });
    const png = await page.locator(item.selector).first().screenshot();
    html = `<img src="data:image/png;base64,${png.toString('base64')}">`;
  } else {
    const at = page.locator(item.selector).first();
    // Some parts load when they are near.
    await page.evaluate((selector) => document.querySelector(selector.split(' ')[0])?.scrollIntoView(), item.selector);
    await page.waitForTimeout(900);
    await item.act?.(page);
    if (item.size) await page.addStyleTag({ content: `.live-graph__stage{position:fixed!important;width:${item.size[0]}px!important;height:${item.size[1]}px!important}` });
    await page.waitForTimeout(700);
    html = await at.evaluate((el) => el.outerHTML);
  }
  await page.context().close();
  return html;
}

/** The popup as it is in Chrome, from the picture for the store, under a drawn toolbar with an AI chat behind it. */
async function popup(alone) {
  const picture = (await readFile(join(web, '../../docs/release/store-images/1-popup.png'))).toString('base64');
  const window = `<div class="cover-popup" style="background-image:url(data:image/png;base64,${picture})"></div>`;
  if (alone) return window;
  return `<div class="cover-browser"><div class="cover-browser__bar"><i></i><i></i><i></i><span></span><b><svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="8" fill="#2859c5"/><path d="M9 8h4v16H9zM15 8h4v16h-4z" fill="#fff"/><path d="m21 9 3.6-.8 2 15-3.6.8z" fill="#ffb35c"/></svg></b></div>
    <p class="exchange__ask">Draw an elevation chart for this route</p><div class="cover-lines"><i></i><i></i><i></i></div><p class="exchange__ask">Can it show the climbs in colour?</p><div class="cover-lines"><i></i><i></i></div>
    ${window}</div>`;
}

const LAYOUT = `
  html,body{margin:0;overflow:hidden;background:var(--g)}
  .cover{position:relative;width:1200px;height:630px;overflow:hidden;background:radial-gradient(760px 520px at 74% 8%,var(--glow),transparent 70%),radial-gradient(620px 460px at 8% 100%,var(--glow),transparent 72%),var(--g)}
  .cover>svg{position:absolute;inset:0}
  .cover__item{position:absolute}
  .cover__item>img{display:block;width:100%;height:auto}
  .cover__item>svg{display:block;width:100%;height:auto}
  .cover__item[data-frame]{overflow:hidden;border-radius:16px;box-shadow:0 0 0 1px var(--ys-border-strong),0 34px 80px -18px rgb(8 14 30 / 45%)}
  .cover__item .player__window,.cover__item .hub__library{box-shadow:0 34px 80px -24px rgb(8 14 30 / 38%)}
  .cover__item *{animation:none!important;transition:none!important}
  .cover__item .live-graph__stage{--ys-bg:var(--g)}
  .cover-side::before,.cover-side::after{content:'';position:absolute;top:50%;width:64px;height:2px;background:var(--dot)}
  .cover-side[data-at=left]::after{left:calc(100% + 10px)}.cover-side[data-at=right]::before{right:calc(100% + 10px)}.cover-side[data-at=left]::before,.cover-side[data-at=right]::after{display:none}
  .cover-side{position:absolute;top:50%;display:flex;align-items:center;gap:12px;height:60px;padding:0 22px;border:1px solid var(--ys-border-strong);border-radius:14px;background:var(--ys-surface);color:var(--ys-text);font:650 22px/1 var(--ys-font);transform:translateY(-50%)}
  .cover-browser{position:relative;height:600px;border-radius:18px;background:#fff;box-shadow:0 0 0 1px var(--ys-border-strong),0 34px 80px -18px rgb(8 14 30 / 40%);padding:92px 60px 0;box-sizing:border-box}
  .cover-browser__bar{position:absolute;inset:0 0 auto;display:flex;align-items:center;gap:9px;height:60px;padding:0 22px;border-radius:18px 18px 0 0;background:#ece8de}
  .cover-browser__bar i{width:13px;height:13px;border-radius:50%;background:#c4bdac}
  .cover-browser__bar span{flex:1;height:34px;margin:0 16px 0 18px;border-radius:17px;background:#fff}
  .cover-browser__bar b{display:grid;place-items:center;width:44px;height:44px;margin-right:34px;border-radius:12px;background:#d9d2c1}
  .cover-browser .exchange__ask{justify-self:start;width:max-content;margin:0 0 26px 40px!important;font-size:21px}
  .cover-lines{display:grid;gap:14px;width:420px;margin-bottom:34px}
  .cover-lines i{height:15px;border-radius:8px;background:#e9e5da}.cover-lines i:last-child{width:62%}
  .cover-browser .cover-popup{position:absolute;top:66px;right:40px;height:534px}
  .cover-popup{width:456px;height:720px;border-radius:14px;background-position:-704px -40px;background-size:1280px 800px;box-shadow:0 26px 60px -12px rgb(8 14 30 / 42%)}`;

/** The same net for the same name: a few dots, joined when they are close. */
function net(name, { line, dot }) {
  let seed = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const dots = Array.from({ length: 46 }, () => [next() * 1200, next() * 630, 1.6 + next() * 2.4]);
  const lines = dots.flatMap(([x, y], i) => dots.slice(i + 1).flatMap(([a, b]) => (Math.hypot(a - x, b - y) < 135 ? [`M${x | 0} ${y | 0}L${a | 0} ${b | 0}`] : [])));
  return `<svg width="1200" height="630"><path d="${lines.join('')}" fill="none" stroke="${line}"/>${dots.map(([x, y, r]) => `<circle cx="${x | 0}" cy="${y | 0}" r="${r.toFixed(1)}" fill="${dot}"/>`).join('')}</svg>`;
}

const NAMES = { chatgpt: 'ChatGPT', claude: 'Claude' };
const side = (app, where) => `<div class="cover-side" data-at="${where}" style="${where}:54px"><i class="spine app-ink app-ink--${app}"></i>${NAMES[app]}</div>`;

async function make(name, { on, items }) {
  const parts = await Promise.all(items.map(async (item) => ({ item, html: await htmlOf(item, on) })));
  const page = await open(on, { width: 1200, height: 630 });
  await page.goto(`${site}/blog/`);
  const colours = GROUNDS[on];
  const body = parts
    .map(({ item, html }) => {
      const { left = 90, top = 54, width = 1020, zoom = 1, frame, sides, css = '' } = item;
      const style = `left:${left}px;top:${top}px;width:${width / zoom}px;zoom:${zoom}`;
      return `<style>${css}</style>${sides ? side(sides[0], 'left') + side(sides[1], 'right') : ''}<div class="cover__item" ${frame ? 'data-frame' : ''} style="${style}">${html}</div>`;
    })
    .join('');
  await page.evaluate(
    ({ body, net, css, colours }) => {
      document.body.innerHTML = `<style>${css}</style><div class="cover">${net}${body}</div>`;
      document.body.className = 'site';
      const root = document.documentElement.style;
      root.setProperty('--g', colours.ground);
      root.setProperty('--glow', colours.glow);
      root.setProperty('--dot', colours.dot);
    },
    { body, net: net(name, colours), css: LAYOUT, colours },
  );
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await page.waitForTimeout(400);
  const png = (await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } })).toString('base64');
  const files = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const at = (width, type, quality) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = (width * 630) / 1200;
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(type, quality).split(',')[1];
    };
    return { '.jpg': at(1200, 'image/jpeg', 0.86), '.webp': at(1200, 'image/webp', 0.84), '-small.webp': at(800, 'image/webp', 0.82) };
  }, png);
  const sizes = [];
  for (const [end, data] of Object.entries(files)) {
    const file = Buffer.from(data, 'base64');
    await writeFile(join(out, `${name}${end}`), file);
    sizes.push(`${Math.round(file.length / 1000)} kB`);
  }
  await page.context().close();
  console.warn(name, sizes.join(', '));
}

await mkdir(out, { recursive: true });
const wanted = Object.entries(COVERS).filter(([name]) => !only.length || only.includes(name));
// Four at a time is quick and leaves the computer usable.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = wanted.shift(); next; next = wanted.shift()) await make(...next);
  }),
);
await browser.close();
