import { render, screen, waitFor } from '@testing-library/react';
import { Repository, YapShelfDB } from '@yapshelf/core/db';
import { importFromJson } from '@yapshelf/core/import/files';
import type { Conversation } from '@yapshelf/core/schema';
import { chatgptExport, claudeExport } from '@yapshelf/core/testing/data';
import { act } from 'react';
import { expect, vi } from 'vitest';
import type { FolderSyncController, WorkspaceBackend } from '../src/backend';
import { TOUR_KEY } from '../src/data/tour';
import { WorkspaceApp } from '../src/index';

let dbCount = 0;

export function newRepo(): Repository {
  dbCount += 1;
  return new Repository(new YapShelfDB(`ws-test-${Date.now()}-${dbCount}`));
}

export interface TestBackend extends WorkspaceBackend {
  downloads: { data: Uint8Array | string; fileName: string; mime: string }[];
  copies: string[];
  opened: string[];
}

export function makeBackend(repo: Repository, extra: Partial<WorkspaceBackend> = {}): TestBackend {
  const downloads: TestBackend['downloads'] = [];
  const copies: string[] = [];
  const opened: string[] = [];
  return {
    repo,
    platform: 'web',
    capabilities: { captureTabs: false, folderSync: false },
    openExternal: (url) => void opened.push(url),
    download: (data, fileName, mime) => void downloads.push({ data, fileName, mime }),
    copy: async (text) => void copies.push(text),
    downloads,
    copies,
    opened,
    ...extra,
  };
}

/** Real ChatGPT and Claude export fixtures from core, parsed by core's importer. */
export function fixtureConversations(): Conversation[] {
  const savedAt = Date.UTC(2026, 11, 1);
  return [...importFromJson(chatgptExport, savedAt).conversations, ...importFromJson(claudeExport, savedAt).conversations];
}

export async function seedFixtures(repo: Repository): Promise<Conversation[]> {
  const conversations = fixtureConversations();
  await repo.save(conversations);
  return conversations;
}

/** Plain synthetic conversations for volume tests (deterministic). */
export function syntheticConversations(n: number): Conversation[] {
  const base = Date.UTC(2026, 0, 1);
  return Array.from({ length: n }, (_, i) => ({
    id: `claude:synthetic-${i}`,
    provider: 'claude' as const,
    sourceId: `synthetic-${i}`,
    kind: 'conversation' as const,
    title: `Synthetic conversation ${i}`,
    savedAt: base + i * 60_000,
    updatedAt: base + i * 60_000,
    capturedVia: 'backup' as const,
    schemaVersion: 1 as const,
    messages: [
      { id: `s${i}-u`, role: 'user' as const, content: `Question number ${i}` },
      { id: `s${i}-a`, role: 'assistant' as const, content: `Answer number ${i}` },
    ],
  }));
}

export function fakeFolderSync(): FolderSyncController & { calls: string[] } {
  const calls: string[] = [];
  let connected = false;
  return {
    calls,
    status: async () => ({ connected, folderName: connected ? 'YapShelf' : undefined }),
    choose: async () => {
      calls.push('choose');
      connected = true;
      return { connected, folderName: 'YapShelf', lastSyncedAt: Date.now() };
    },
    restore: async () => {
      calls.push('restore');
      connected = true;
      return { connected, folderName: 'YapShelf', lastSyncedAt: Date.now(), restored: { conversations: 90, pictures: 12, review: 0 } };
    },
    syncNow: async () => {
      calls.push('sync');
      return { connected, folderName: 'YapShelf', lastSyncedAt: Date.now(), inboxApplied: 2 };
    },
    show: async () => {
      calls.push('show');
    },
    undo: async () => ({ connected }),
    disconnect: async () => {
      calls.push('disconnect');
      connected = false;
    },
  };
}

export async function renderApp(backend: WorkspaceBackend, hash = '#/', { tour = false } = {}) {
  // The walk for newcomers has its own tests, and would cover the page in the others.
  if (!tour) localStorage.setItem(TOUR_KEY, '1');
  history.replaceState(null, '', hash);
  const utils = render(<WorkspaceApp backend={backend} />);
  await waitFor(() => expect(screen.queryByRole('status', { name: /Loading your library/ })).toBeNull());
  return utils;
}

export async function go(hash: string) {
  await act(async () => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

export { vi };
