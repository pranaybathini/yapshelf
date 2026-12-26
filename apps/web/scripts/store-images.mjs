// Makes the pictures of the Chrome Web Store listing: a line of text above a real screen with the sample library.
// Build first, then: pnpm exec vite preview --port 4183 & node scripts/store-images.mjs http://127.0.0.1:4183
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'http://127.0.0.1:4183';
const web = join(import.meta.dirname, '..');
const out = join(web, '../../docs/release/store-images');
const LOOKS = {
  dark: { ground: '#0d1220', glow: '#24407f', ink: '#f4f6fb', quiet: '#b9c3d8' },
  light: { ground: '#f5f8ff', glow: '#cfdffd', ink: '#121826', quiet: '#45506a' },
  paper: { ground: '#faf9f6', glow: '#efe6d3', ink: '#1c1a15', quiet: '#5c5546' },
};
const PICTURES = [
  { file: '1-graph', look: 'dark', shot: 'chat', title: 'A second brain from your AI chats', text: 'Saved on your own computer and connected for you.' },
  { file: '2-save', look: 'light', popup: true, title: 'Save the chat you have open', text: 'One click, a shortcut or by itself. Works on ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot.' },
  { file: '3-notes', look: 'paper', shot: 'note', title: 'Write next to your chats', text: 'Markdown notes and diagrams that link to them.' },
  { file: '4-words', look: 'light', shot: 'words', title: 'See what you keep talking about', text: 'Your words, your topics and your busy weeks.' },
  { file: '5-prompts', look: 'paper', shot: 'prompt', title: 'Keep the prompts that work', text: 'Type / on seven AI sites to use them.' },
];
const data = async (path, type) => `data:${type};base64,${(await readFile(path)).toString('base64')}`;

const css = `
  body{margin:0}
  .store{position:relative;overflow:hidden;box-sizing:border-box;width:1280px;height:800px;padding:56px 80px 0;color:var(--ink);background:radial-gradient(900px 520px at 82% 0,var(--glow),transparent 70%),var(--ground);font-family:var(--ys-font)}
  .store h1{margin:0;color:inherit;font-size:60px;line-height:1.08;letter-spacing:-.034em;font-weight:680}
  .store p{margin:14px 0 0;color:var(--quiet);font-size:27px;line-height:1.35}
  .store>.shot{display:block;width:1120px;margin-top:38px;border-radius:18px 18px 0 0;box-shadow:0 0 0 1px rgb(120 130 150/25%),0 30px 80px rgb(0 0 0/26%)}
  .store--popup{padding:190px 640px 0 80px}
  .store--popup>.popup{position:absolute;top:38px;right:92px;width:456px;border-radius:15px;box-shadow:0 0 0 1px rgb(120 130 150/25%),0 30px 80px rgb(0 0 0/22%)}
  .tile{display:grid;align-content:center;justify-items:start;box-sizing:border-box;width:440px;height:280px;padding:0 36px;color:#fff;background:radial-gradient(320px 220px at 88% 0,#5b8def,transparent 72%),#1f4bb0;font-family:var(--ys-font)}
  .tile img{width:60px;height:60px}
  .tile h1{margin:16px 0 0;color:inherit;font-size:44px;line-height:1;letter-spacing:-.034em;font-weight:680}
  .tile p{margin:12px 0 0;color:#dfe9ff;font-size:21px;line-height:1.3}
`;

const browser = await chromium.launch();
async function draw(file, width, height, look, html) {
  const context = await browser.newContext({ viewport: { width, height }, bypassCSP: true });
  const page = await context.newPage();
  await page.goto(`${site}/blog/`);
  await page.evaluate(
    ({ html, css, look }) => {
      document.body.innerHTML = `<style>${css}</style>${html}`;
      document.body.className = '';
      for (const [name, value] of Object.entries(look)) document.documentElement.style.setProperty(`--${name}`, value);
    },
    { html, css, look },
  );
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  // The store takes PNG files without transparency.
  await writeFile(join(out, `${file}.png`), await page.screenshot({ clip: { x: 0, y: 0, width, height }, omitBackground: false }));
  await context.close();
}

await Promise.all(
  PICTURES.map(async ({ file, look, shot, popup, title, text }) => {
    const src = popup ? await data(join(out, 'source/popup.png'), 'image/png') : await data(join(web, `public/shots/${shot}-${look}.webp`), 'image/webp');
    await draw(file, 1280, 800, LOOKS[look], `<div class="store${popup ? ' store--popup' : ''}"><h1>${title}</h1><p>${text}</p><img class="${popup ? 'popup' : 'shot'}" src="${src}" alt=""></div>`);
  }),
);
const icon = await data(join(web, '../extension/assets/icon.svg'), 'image/svg+xml');
await draw('small-tile', 440, 280, {}, `<div class="tile"><img src="${icon}" alt=""><h1>YapShelf</h1><p>A second brain from your AI chats</p></div>`);
await browser.close();
