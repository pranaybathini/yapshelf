import type { Provider } from '@yapshelf/core/schema';

/** What people call the apps that chats come from. */
export const PROVIDER_NAMES: Record<Provider, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  'claude-code': 'Claude Code',
  gemini: 'Gemini',
  grok: 'Grok',
  perplexity: 'Perplexity',
  deepseek: 'DeepSeek',
  copilot: 'Copilot',
  other: 'Other chats',
};

/** The seven sites the extension saves from, in the order people meet them on this site. */
export const SAVED_FROM = ['chatgpt', 'claude', 'gemini', 'grok', 'perplexity', 'deepseek', 'copilot'] as const satisfies readonly Provider[];
