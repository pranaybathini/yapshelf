// Makes the picture that link previews show, from the first screen of the home page.
// Build first, then: pnpm exec vite preview --port 4183 & node scripts/og.mjs http://127.0.0.1:4183
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const site = process.argv[2] ?? 'http://127.0.0.1:4183';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', bypassCSP: true });
await page.addInitScript(() => localStorage.setItem('yapshelf.appearance', JSON.stringify({ theme: 'midnight' })));
await page.goto(site);
await page.addStyleTag({
  content: `
    .site-header :is(nav, .site-header__actions, details), .hero :is(.lede, .actions, .hero__note), .hero-graph__said, main > :not(.hero), footer { display: none !important }
    .site-header { position: absolute !important; inset: 30px 0 auto; border: 0 !important; background: none !important }
    .site-header .container, .hero__inner { width: 1080px !important; max-width: none !important; padding-inline: 0 !important }
    .site-header svg { zoom: 1.35 }
    .hero__inner { height: 630px; min-height: 0 !important; padding-block: 56px 0 !important; grid-template-columns: 480px 540px !important; gap: 60px !important }
    .hero h1 { font-size: 62px !important }
    body { overflow: hidden }`,
});
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: join(import.meta.dirname, '..', 'public', 'og.png') });
await browser.close();
