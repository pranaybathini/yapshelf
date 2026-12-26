import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { MCP_PROMPTS, MCP_RESOURCES, MCP_TOOLS } from '../../src/site/mcp-data';

const mcp = resolve(import.meta.dirname, '../../../mcp');
const source = (name: string) => readFileSync(resolve(mcp, 'src', name), 'utf8');

it('describes every tool, address and prompt that the server has, and no others', () => {
  const { tools } = JSON.parse(readFileSync(resolve(mcp, 'manifest.json'), 'utf8')) as { tools: { name: string }[] };
  expect(MCP_TOOLS.map((t) => t.name).sort()).toEqual(tools.map((t) => t.name).sort());
  const templates = [...source('resources.ts').matchAll(/ResourceTemplate\('([^']+)'/g)].map((m) => m[1]!.replace(/\{\w+\}/, '{id}'));
  expect(MCP_RESOURCES.map((r) => r.name).sort()).toEqual(['yapshelf://profile', 'yapshelf://projects', ...templates].sort());
  const prompts = [...source('prompts.ts').matchAll(/registerPrompt\(\s*'(\w+)'/g)].map((m) => m[1]);
  expect(MCP_PROMPTS.map((p) => p.name).sort()).toEqual(prompts.sort());
});
