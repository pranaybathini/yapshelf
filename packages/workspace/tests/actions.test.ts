import { describe, expect, it } from 'vitest';
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { SCHEMA_VERSION, type Conversation } from '@yapshelf/core/schema';
import type { WorkspaceBackend } from '../src/backend';
import { createActions } from '../src/data/actions';

function setup() {
  const repo = new Repository(new YapShelfDB(`actions-${Math.random().toString(36).slice(2)}`));
  const backend: WorkspaceBackend = {
    repo,
    platform: 'web',
    capabilities: { captureTabs: false, folderSync: false },
    openExternal: () => undefined,
    download: () => undefined,
    copy: async () => undefined,
  };
  const notes: string[] = [];
  return { repo, actions: createActions(backend, (t) => notes.push(t.title)), notes };
}

const conversation: Conversation = {
  id: 'chatgpt:find-1',
  provider: 'chatgpt',
  sourceId: 'find-1',
  kind: 'conversation',
  title: 'Choosing a database',
  url: 'https://chatgpt.com/c/find-1',
  savedAt: 1,
  capturedVia: 'export',
  schemaVersion: SCHEMA_VERSION,
  messages: [
    { id: 'm1', role: 'user', content: 'Should we use Postgres or SQLite for the sync service?' },
    { id: 'm2', role: 'assistant', content: 'Decision: use Postgres for the sync service, because several writers need row-level locking.\n\nNext step: write the migration plan.' },
  ],
};

describe('findKnowledge', () => {
  it('saves offline suggestions for review and does not repeat them', async () => {
    const { repo, actions, notes } = setup();
    await repo.save([conversation]);
    const first = await actions.findKnowledge([conversation]);
    expect(first.created).toBeGreaterThan(0);
    const items = await repo.listItems();
    expect(items.every((i) => i.review === 'suggested' && i.origin === 'extractor')).toBe(true);
    expect(items.some((i) => i.type === 'decision')).toBe(true);
    const again = await actions.findKnowledge([conversation]);
    expect(again.created).toBe(0);
    expect(await repo.listItems()).toHaveLength(items.length);
    expect(notes.at(-1)).toBe('No new knowledge found');
  });
});
