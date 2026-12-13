import { browser } from 'wxt/browser';
import { Repository } from '@yapshelf/core/db';
import { providerForUrl } from '@yapshelf/core/hosts';
import { safeHttpsUrl } from '@yapshelf/core/schema';
import type { FolderSyncController, WorkspaceBackend } from '@yapshelf/workspace/backend';
import { downloadBytes } from './ui/format';

/**
 * The extension's host for the shared workspace UI. Not mounted yet: the library page
 * will switch to the workspace at integration. Everything platform-specific the
 * workspace needs comes through here.
 */
export function createExtensionBackend(options: { repo?: Repository; folderSync?: FolderSyncController } = {}): WorkspaceBackend {
  const folderSync = options.folderSync;
  return {
    repo: options.repo ?? new Repository(),
    platform: 'extension',
    capabilities: { captureTabs: true, folderSync: !!folderSync },
    folderSync,
    openExternal(url) {
      // Only https links to the supported chat sites, the ones conversations come from.
      const safe = safeHttpsUrl(url);
      if (!safe || !providerForUrl(new URL(safe))) return;
      void browser.tabs.create({ url: safe });
    },
    download(bytes, fileName, mime) {
      downloadBytes(bytes, fileName, mime);
    },
    copy(text) {
      return navigator.clipboard.writeText(text);
    },
  };
}
