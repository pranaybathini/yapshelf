/**
 * Site-wide constants. Every external link and the public address of the site live here so
 * they can be changed in one place.
 */
export const SITE = {
  name: 'YapShelf',
  tagline: 'A second brain from the chats you already have',
  description:
    'YapShelf is a free Chrome extension that saves your chats with ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot on your own computer, joins the ones that belong together, keeps your notes and diagrams beside them and lets any AI app use them through MCP. Local-first and open source.',
  /**
   * Public address of the site, used for canonical links, Open Graph tags and the sitemap.
   * Set YAPSHELF_SITE_URL at build time to override it (for a preview deploy).
   */
  url: 'https://yapshelf.pranaybathini.com',
  /** The repository. The install guide needs it to be public. */
  githubUrl: 'https://github.com/pranaybathini/yapshelf',
  /** The listing in the Chrome Web Store, where every "Add to Chrome" button goes. */
  chromeWebStoreUrl: 'https://chromewebstore.google.com/detail/yapshelf-a-second-brain-f/dbkpjkgpkcojiidblafjkhaadjnliajk',
  version: '0.1.0',
} as const;

export const GITHUB = {
  repo: SITE.githubUrl,
  issues: `${SITE.githubUrl}/issues`,
  newIssue: `${SITE.githubUrl}/issues/new`,
  discussions: `${SITE.githubUrl}/discussions`,
  releases: `${SITE.githubUrl}/releases`,
  contributing: `${SITE.githubUrl}/blob/main/CONTRIBUTING.md`,
  security: `${SITE.githubUrl}/blob/main/SECURITY.md`,
  license: `${SITE.githubUrl}/blob/main/LICENSE`,
} as const;

/** The person behind YapShelf, and what else they made. */
export const MAKER = {
  name: 'Pranay Bathini',
  site: 'https://pranaybathini.com',
  blog: 'https://pranaybathini.com/blog',
  stilltab: 'https://stilltab.pranaybathini.com',
  spriteBuddy: 'https://spritebuddy.pranaybathini.com',
} as const;

/** Ways to give something back and to reach the person behind YapShelf. The same ones as for Stilltab. */
export const SUPPORT = {
  sponsor: 'https://github.com/sponsors/pranaybathini',
  koFi: 'https://ko-fi.com/pranaybathini',
  coffee: 'https://buymeacoffee.com/pranaybathini',
  upi: 'upi://pay?pa=pranaybathini007@axl&pn=Pranay%20Bathini&cu=INR',
  email: 'pranaybathini.dev@gmail.com',
} as const;

/** The only hosts a built page may link to. Checked by scripts/verify-dist.mjs. */
export const ALLOWED_LINK_HOSTS = [
  'github.com',
  'chromewebstore.google.com',
  'pranaybathini.com',
  'stilltab.pranaybathini.com',
  'spritebuddy.pranaybathini.com',
  'modelcontextprotocol.io',
  'ko-fi.com',
  'buymeacoffee.com',
] as const;

/** Resolves the site's public origin, allowing a build-time override. */
export function siteOrigin(env: Record<string, string | undefined> = {}): string {
  const raw = env.YAPSHELF_SITE_URL?.trim() || SITE.url;
  const url = new URL(raw);
  if (url.protocol !== 'https:') throw new Error(`YAPSHELF_SITE_URL must be https, got ${raw}`);
  return url.origin;
}
