import type { Repository } from '@yapshelf/core/db';
import { FolderSync, type FolderSyncOptions } from '@yapshelf/workspace/sync/folder';
import { dexieSyncStore, SyncSettingsDB } from '@yapshelf/workspace/sync/store';

/**
 * The extension's own settings database. Earlier versions kept the sync folder here, under the same
 * keys the shared store uses, so a connected folder survives the update.
 */
export const EXTENSION_SETTINGS_DB_NAME = 'yapshelf-extension';

/** The copy of the library in a folder, as the library page and the worker both see it. */
export function folderCopy(repo: Repository, options: Omit<FolderSyncOptions, 'repo' | 'store'> & Partial<Pick<FolderSyncOptions, 'store'>>): FolderSync {
  return new FolderSync({ ...options, repo, store: options.store ?? dexieSyncStore(new SyncSettingsDB(EXTENSION_SETTINGS_DB_NAME)) });
}
