import type { Provider } from './schema';

/** Manual DOM capture needs a permanent conversation address. Never retain URL queries or fragments. */
export const manualSites = {
  gemini: { hosts: ['gemini.google.com'], path: /^\/(?:u\/\d+\/)?app\/([\w-]{1,180})\/?$/ },
  grok: { hosts: ['grok.com'], path: /^\/c\/([\w-]{1,180})\/?$/ },
  deepseek: { hosts: ['chat.deepseek.com'], path: /^\/a\/chat\/s\/([\w-]{1,180})\/?$/ },
  perplexity: { hosts: ['www.perplexity.ai'], path: /^\/(?:search|session)\/([\w.-]{1,180})\/?$/ },
  copilot: { hosts: ['copilot.microsoft.com', 'copilot.com'], path: /^\/(?:chats|chat\/conversation)\/([\w-]{1,180})\/?$/ },
} as const satisfies Record<string, { hosts: readonly string[]; path: RegExp }>;
export type ManualSite = keyof typeof manualSites;
const sites = Object.keys(manualSites) as ManualSite[];
const siteOf = (hostname: string) => sites.find((key) => (manualSites[key].hosts as readonly string[]).includes(hostname));

export const SUPPORTED_MATCHES = [
  'https://chatgpt.com/*',
  'https://chat.openai.com/*',
  'https://claude.ai/*',
  ...sites.flatMap((key) => manualSites[key].hosts.map((host) => 'https://' + host + '/*')),
];

/** The sites chats can be saved from, in the order the app names them. */
export const SITES: readonly { provider: Provider; name: string; url: string }[] = [
  { provider: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { provider: 'claude', name: 'Claude', url: 'https://claude.ai/' },
  { provider: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/' },
  { provider: 'grok', name: 'Grok', url: 'https://grok.com/' },
  { provider: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai/' },
  { provider: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com/' },
  { provider: 'copilot', name: 'Copilot', url: 'https://copilot.microsoft.com/' },
];

/** YapShelf's own pages. They open only when a person clicks them. */
export const HELP_LINKS: readonly { name: string; url: string }[] = [
  { name: 'Support', url: 'https://yapshelf.pranaybathini.com/support/' },
  { name: 'GitHub', url: 'https://github.com/pranaybathini/yapshelf' },
  { name: 'Blog', url: 'https://yapshelf.pranaybathini.com/blog/' },
];

/** "ChatGPT, Claude, … or Copilot", for a sentence. */
export function siteNames(last: 'and' | 'or' = 'and'): string {
  const names = SITES.map((s) => s.name);
  return `${names.slice(0, -1).join(', ')} ${last} ${names.at(-1)}`;
}

export function manualConversation(url: URL) {
  const provider = siteOf(url.hostname);
  if (!provider || url.protocol !== 'https:' || url.port || url.username || url.password) return;
  const sourceId = manualSites[provider].path.exec(url.pathname)?.[1];
  if (sourceId) return { provider, sourceId };
}

export function providerForUrl(url: URL): Provider | undefined {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return;
  if (url.hostname === 'chatgpt.com' || url.hostname === 'chat.openai.com') return 'chatgpt';
  if (url.hostname === 'claude.ai') return 'claude';
  return siteOf(url.hostname);
}
