/**
 * Site-wide constants. Every external link and the public address of the site live here so
 * they can be changed in one place.
 */
export const SITE = {
  name: 'YapShelf',
  tagline: 'Your memory. Every AI. One place.',
  description:
    'YapShelf saves your ChatGPT and Claude conversations on your own device, turns them into projects, highlights, decisions and reusable knowledge, and gives that knowledge back to any AI through MCP. Local-first and open source.',
  /**
   * Public address of the site, used for canonical links, Open Graph tags and the sitemap.
   * Placeholder: `.example` is a reserved domain. Set YAPSHELF_SITE_URL at build time, or edit
   * this value, before deploying.
   */
  url: 'https://yapshelf.example',
  /** Placeholder until the public repository exists. */
  githubUrl: 'https://github.com/pranaybathini/yapshelf',
  /** Not listed yet. When it is, put the listing's address here and the Install page links to it. */
  chromeWebStoreUrl: undefined as string | undefined,
  version: '0.2.0',
} as const;

export const GITHUB = {
  repo: SITE.githubUrl,
  issues: `${SITE.githubUrl}/issues`,
  newIssue: `${SITE.githubUrl}/issues/new`,
  discussions: `${SITE.githubUrl}/discussions`,
  releases: `${SITE.githubUrl}/releases`,
  contributing: `${SITE.githubUrl}/blob/main/CONTRIBUTING.md`,
  security: `${SITE.githubUrl}/blob/main/SECURITY.md`,
} as const;

/** The only hosts a built page may link to. Checked by scripts/verify-dist.mjs. */
export const ALLOWED_LINK_HOSTS = ['github.com', 'chromewebstore.google.com'] as const;

/** Resolves the site's public origin, allowing a build-time override. */
export function siteOrigin(env: Record<string, string | undefined> = {}): string {
  const raw = env.YAPSHELF_SITE_URL?.trim() || SITE.url;
  const url = new URL(raw);
  if (url.protocol !== 'https:') throw new Error(`YAPSHELF_SITE_URL must be https, got ${raw}`);
  return url.origin;
}
