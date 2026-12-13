import type { Provider } from './schema';

/**
 * The only sites the extension runs on. Keep in sync with src/adapters/capture.ts
 * and docs/permissions.md. The manifest test checks the built extension against this.
 */
export const SUPPORTED_MATCHES = ['https://chatgpt.com/*', 'https://chat.openai.com/*', 'https://claude.ai/*'];

const PROVIDER_BY_HOST: Record<string, Provider> = {
  'chatgpt.com': 'chatgpt',
  'chat.openai.com': 'chatgpt',
  'claude.ai': 'claude',
};

/** The provider for a supported https page, or undefined. */
export function providerForUrl(url: URL): Provider | undefined {
  return url.protocol === 'https:' ? PROVIDER_BY_HOST[url.hostname] : undefined;
}
