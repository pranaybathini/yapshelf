#!/usr/bin/env node
/**
 * Weekly check that saving still works on the real sites.
 *
 *   pnpm --filter @yapshelf/extension build
 *   CANARY_CHATGPT_URL=https://chatgpt.com/c/<id> CANARY_CLAUDE_URL=https://claude.ai/chat/<id> pnpm canary
 *   pnpm canary --login        # once: sign in to both sites in the canary profile, then press Enter
 *
 * It opens a separate Chrome profile (CANARY_PROFILE, default ~/.yapshelf-canary-profile) with the
 * built extension loaded, opens a test chat you keep on each site, saves it the way the popup does,
 * and compares the saved message count with the "You said:" / "ChatGPT said:" labels on the page,
 * which do not depend on the selectors the extension uses. It prints counts only, never chat text.
 * Nothing is sent anywhere. It needs your own login, so it is meant to be run by hand, not in CI.
 * Use a chat of 20+ messages with code and a picture, so the check covers what matters.
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';

const EXTENSION = path.resolve(import.meta.dirname, '../.output/chrome-mv3');
const PROFILE = process.env.CANARY_PROFILE || path.join(homedir(), '.yapshelf-canary-profile');
const TARGETS = [
  { site: 'ChatGPT', url: process.env.CANARY_CHATGPT_URL },
  { site: 'Claude', url: process.env.CANARY_CLAUDE_URL },
].filter((t) => t.url);

function fail(message) {
  console.error(message);
  process.exit(2);
}

if (!existsSync(path.join(EXTENSION, 'manifest.json'))) fail('Build the extension first: pnpm --filter @yapshelf/extension build');
const login = process.argv.includes('--login');
if (TARGETS.length === 0 && !login) {
  fail('Set CANARY_CHATGPT_URL and/or CANARY_CLAUDE_URL to a test chat on each site (see the top of this file).');
}
for (const t of TARGETS) {
  const host = new URL(t.url).hostname;
  if (!['chatgpt.com', 'chat.openai.com', 'claude.ai'].includes(host)) fail(`${t.url} is not a ChatGPT or Claude address.`);
}

mkdirSync(PROFILE, { recursive: true });
const context = await chromium.launchPersistentContext(PROFILE, {
  channel: process.env.CANARY_CHROME ? undefined : 'chromium',
  executablePath: process.env.CANARY_CHROME || undefined,
  headless: false,
  viewport: { width: 1280, height: 900 },
  args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, '--no-first-run', '--no-default-browser-check'],
});

try {
  if (login) {
    const page = await context.newPage();
    await page.goto(TARGETS[0]?.url ?? 'https://chatgpt.com/');
    for (const t of TARGETS.slice(1)) await (await context.newPage()).goto(t.url);
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await rl.question('Sign in to each site in the browser window, open the test chat, then press Enter here. ');
    rl.close();
    console.log(`Signed in. Your profile is kept in ${PROFILE}`);
  } else {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker', { timeout: 15_000 });
    const rows = [];
    for (const target of TARGETS) rows.push(await check(context, worker, target));
    print(rows);
    if (rows.some((r) => !r.pass)) process.exitCode = 1;
  }
} finally {
  await context.close();
}

/** Saves the chat in `target.url` the way the popup does and compares it with what the page shows. */
async function check(context, worker, target) {
  const page = await context.newPage();
  const row = { site: target.site, pass: false, saved: null, onPage: null, notes: [] };
  try {
    await page.goto(target.url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6_000);
    const signedOut = await page.evaluate(() => /log in|sign in|sign up/i.test(document.body.innerText.slice(0, 600)) && !document.querySelector('textarea, [contenteditable="true"]'));
    if (signedOut) {
      row.notes.push('Not signed in. Run: pnpm canary --login');
      return row;
    }
    const outcome = await worker.evaluate(async (url) => {
      const id = new URL(url).pathname.split('/').pop();
      for (const tab of await chrome.tabs.query({})) {
        if (tab.id === undefined) continue;
        const probe = await chrome.tabs.sendMessage(tab.id, { type: 'tk:probe' }).catch(() => null);
        if (probe && probe.conversationId === id) {
          const capture = await chrome.tabs.sendMessage(tab.id, { type: 'tk:capture' });
          const layout = await chrome.tabs.sendMessage(tab.id, { type: 'ys:layout' }).catch(() => null);
          return { capture, layout };
        }
      }
      return null;
    }, target.url);
    if (!outcome) {
      row.notes.push('The extension did not answer on this page (does the address match a chat you can open?).');
      return row;
    }
    const { capture, layout } = outcome;
    if (!capture?.ok) {
      row.notes.push(`Save failed: ${capture?.error ?? 'no answer'}`);
    } else {
      row.saved = capture.conversation.messages.length;
      const roles = capture.conversation.messages.map((m) => m.role);
      row.notes.push(`${roles.filter((r) => r === 'user').length} from you, ${roles.filter((r) => r === 'assistant').length} replies`);
      for (const w of capture.warnings ?? []) row.notes.push(`warning: ${w}`);
      const code = (capture.conversation.messages.map((m) => m.content).join('\n').match(/^```/gm) ?? []).length / 2;
      const images = capture.images?.length ?? 0;
      row.notes.push(`${Math.floor(code)} code blocks, ${images} pictures kept${capture.imagesFailed ? `, ${capture.imagesFailed} not kept` : ''}`);
    }
    // Independent count: the screen-reader labels, which the extension's selectors do not use.
    row.onPage = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('[data-conversation-role], .sr-only, h1, h2, h3, h4, h5, h6')].filter((el) =>
        /^(you|user|human|chatgpt|claude|assistant)\s+said\s*:?$/i.test((el.textContent ?? '').trim()) || el.hasAttribute('data-conversation-role'),
      );
      return labels.length || null;
    });
    if (row.onPage === null) row.notes.push('No "said:" labels on the page to compare with, so only the warnings above count.');
    row.pass = !!capture?.ok && (capture.warnings ?? []).length === 0 && (row.onPage === null || row.onPage === row.saved);
    if (capture?.ok && row.onPage !== null && row.onPage !== row.saved) row.notes.push(`saved ${row.saved} but the page shows ${row.onPage}`);
    if (!row.pass && layout?.ok) {
      const file = path.join(tmpdir(), `yapshelf-layout-${target.site.toLowerCase()}-${Date.now()}.txt`);
      writeFileSync(file, layout.report);
      row.notes.push(`layout report (structure only, no text): ${file}`);
    }
  } catch (error) {
    row.notes.push(`Error: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await page.close().catch(() => undefined);
  }
  return row;
}

function print(rows) {
  console.log('\nYapShelf canary');
  for (const r of rows) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.site}  saved ${r.saved ?? '-'}  on page ${r.onPage ?? '-'}`);
    for (const n of r.notes) console.log(`        ${n}`);
  }
  console.log(rows.every((r) => r.pass) ? '\nAll good.' : '\nSomething changed. Attach the layout report to a bug report, or run the manual plan, section 2.');
}
