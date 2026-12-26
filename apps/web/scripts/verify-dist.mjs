// Checks the built site for anything that would reach another server, and counts its size.
// HTML and CSS may not reference other hosts at all, except plain <a href> links to the
// allowed hosts and the site's own canonical/Open Graph tags. JavaScript may only mention
// hosts on a reviewed list of strings that are never requested; the page's CSP
// (connect-src 'self', script-src 'self') would block a request to any of them anyway.
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

// The same list as ALLOWED_LINK_HOSTS in src/site/config.ts; a test compares the two.
export const LINK_HOSTS = new Set([
  'github.com',
  'chromewebstore.google.com',
  'pranaybathini.com',
  'stilltab.pranaybathini.com',
  'spritebuddy.pranaybathini.com',
  'modelcontextprotocol.io',
  'ko-fi.com',
  'buymeacoffee.com',
]);
const JS_TEXT_HOSTS = new Set([
  ...LINK_HOSTS,
  'www.w3.org', // SVG and XML namespaces
  'schemas.openxmlformats.org', // namespace names the Word (.docx) export must write; never requested
  'graphml.graphdrawing.org', // namespace name a GraphML export must write; never requested
  'purl.org', // Dublin Core namespace in the .docx document properties; never requested
  'local.yapshelf.invalid', // Reserved offline image keys in saved Markdown, never requested
  'react.dev', // React's error-message links
  'reactjs.org',
  'tinyurl.com', // Dexie's error messages
  'bit.ly',
  'rolldown.rs', // The bundler's error message about require
  'json-schema.org', // zod's JSON Schema identifiers
  'chatgpt.com', // @yapshelf/core recognises conversation links from these providers
  'chat.openai.com',
  'claude.ai',
  'gemini.google.com',
  'chat.deepseek.com', 'grok.com', 'www.perplexity.ai', 'copilot.microsoft.com', 'copilot.com',
]);

// The drawing board and its Mermaid reader come from other projects. They may name these hosts, in their own files only.
const BOARD_TEXT_HOSTS = [
  [
    /(?:^|\/)DiagramEditor-[^/]*\.js$/,
    new Set([
      // Links in the board's help and messages, which open only when a person clicks them.
      'docs.excalidraw.com', 'plus.excalidraw.com', 'libraries.excalidraw.com', 'youtube.com', 'x.com', 'discord.gg', 'mermaid.js.org',
      // Patterns for pages of other sites inside a drawing. The board has that turned off, and openScene() in
      // @yapshelf/core takes such elements out of a file before it is opened.
      'www.youtube.com', 'player.vimeo.com', 'www.figma.com', 'twitter.com', 'reddit.com', 'gist.github.com', 'giphy.com',
    ]),
  ],
  // Error messages with the address of an explanation.
  [/(?:^|\/)mermaid-parser[^/]*\.js$/, new Set(['chevrotain.io', 'en.wikipedia.org', 'langium.org'])],
];

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

/** Problems in one HTML document. `siteHost` is the site's own public host. */
export function htmlProblems(html, siteHost) {
  const problems = [];
  const tags = html.match(/<[a-zA-Z][^>]*>/g) ?? [];
  for (const tag of tags) {
    const name = tag.slice(1).split(/[\s>/]/)[0].toLowerCase();
    for (const m of tag.matchAll(/\s(src|href|content|srcset|action|poster|data)\s*=\s*"([^"]*)"/g)) {
      const [, attr, value] = m;
      // A UPI payment link opens an app on the person's phone and only when they click it.
      if (name === 'a' && attr === 'href' && /^upi:\/\/pay\?[^/]*$/.test(value)) continue;
      const urls = value.match(/(?:https?:)?\/\/[^\s"',)]+/g) ?? [];
      for (const url of urls) {
        const host = hostOf(url.startsWith('//') ? `https:${url}` : url);
        if (!host || host === siteHost) continue;
        if (name === 'a' && attr === 'href' && LINK_HOSTS.has(host)) continue;
        problems.push(`<${name} ${attr}> points to ${host}`);
      }
    }
  }
  // Facts for search engines are data, which a browser never runs. They have to be valid JSON.
  for (const [, facts] of html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)) {
    try {
      JSON.parse(facts);
    } catch {
      problems.push('structured data that is not JSON');
    }
  }
  if (/<script(?![^>]*\ssrc=)(?! type="application\/ld\+json">)[^>]*>[^<]+<\/script>/i.test(html)) problems.push('inline <script> found');
  if (/<style[\s>]/i.test(html)) problems.push('inline <style> found');
  if (/\sstyle="/i.test(html)) problems.push('inline style attribute found');
  if (!/http-equiv="Content-Security-Policy"/.test(html)) problems.push('no Content-Security-Policy');
  return problems;
}

export function cssProblems(css) {
  const problems = [];
  for (const m of css.matchAll(/url\(\s*['"]?((?:https?:)?\/\/[^'")\s]+)/g)) problems.push(`url() to ${hostOf(m[1].startsWith('//') ? `https:${m[1]}` : m[1])}`);
  for (const m of css.matchAll(/@import\s+(?:url\()?['"]?((?:https?:)?\/\/[^'")\s]+)/g)) problems.push(`@import of ${m[1]}`);
  return problems;
}

export function jsProblems(js, siteHost, file = '') {
  const hosts = new Set();
  for (const m of js.matchAll(/https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g)) hosts.add(m[1]);
  const here = BOARD_TEXT_HOSTS.filter(([name]) => name.test(file)).map(([, allowed]) => allowed);
  return [...hosts].filter((h) => h !== siteHost && !JS_TEXT_HOSTS.has(h) && !here.some((allowed) => allowed.has(h))).map((h) => `mentions ${h}`);
}

export async function verifyDist(dist, siteHost = hostOf(process.env.YAPSHELF_SITE_URL || 'https://yapshelf.pranaybathini.com')) {
  const report = { pages: 0, files: 0, bytes: 0, jsBytes: 0, cssBytes: 0, fontBytes: 0 };
  const problems = [];
  for await (const path of walk(dist)) {
    const size = (await stat(path)).size;
    report.files++;
    report.bytes += size;
    const ext = extname(path);
    const rel = relative(dist, path);
    if (ext === '.html') {
      report.pages++;
      for (const p of htmlProblems(await readFile(path, 'utf8'), siteHost)) problems.push(`${rel}: ${p}`);
    } else if (ext === '.css') {
      report.cssBytes += size;
      for (const p of cssProblems(await readFile(path, 'utf8'))) problems.push(`${rel}: ${p}`);
    } else if (ext === '.js') {
      report.jsBytes += size;
      for (const p of jsProblems(await readFile(path, 'utf8'), siteHost, rel)) problems.push(`${rel}: ${p}`);
    } else if (ext === '.woff2') {
      report.fontBytes += size;
    }
  }
  if (problems.length) throw new Error(`The built site would contact other servers:\n${problems.join('\n')}`);
  return report;
}
