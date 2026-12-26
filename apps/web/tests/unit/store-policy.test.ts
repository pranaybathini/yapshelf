import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8').replace(/\s+/g, ' ');

/** Chrome Web Store rules that a listing or privacy page can break without any code changing. */
describe('Chrome Web Store policies', () => {
  const listing = readFileSync(resolve(root, 'docs/release/store-listing.md'), 'utf8');
  const description = listing.split('**Description:**')[1]!.split('**Screenshots')[0]!.replace(/<!--[\s\S]*?-->/g, '').trim();

  it('names at most five sites or apps in the description', () => {
    const names = ['ChatGPT', 'Claude', 'Gemini', 'Grok', 'Perplexity', 'DeepSeek', 'Copilot', 'Codex', 'Cursor', 'OpenAI', 'Anthropic', 'Google', 'xAI', 'Microsoft'];
    expect(names.filter((name) => description.includes(name)).length).toBeLessThanOrEqual(5);
  });

  it('uses no keyword five times or more', () => {
    const words = description.toLowerCase().replace(/https?:\S+/g, '').match(/[a-z]+/g) ?? [];
    for (const word of ['yapshelf', 'chat', 'chats', 'conversation', 'conversations', 'library', 'note', 'notes', 'graph', 'brain'])
      expect(words.filter((w) => w === word).length, word).toBeLessThan(5);
  });

  it.each(['PRIVACY.md', 'apps/web/src/pages/Privacy.tsx'])('states the Limited Use commitment in %s', (path) => {
    expect(read(path)).toContain('adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements');
  });
});
