import type { Repository } from '@yapshelf/core/db';

/**
 * What a host (the browser extension or the web app) gives the workspace UI.
 * The workspace never imports extension or browser-specific APIs directly; anything
 * platform-specific comes through here, so the same UI runs in both places.
 *
 * Contract owned by the engineering lead. Change it only through the lead.
 */
export interface WorkspaceBackend {
  /** Dexie-backed repository. In the extension it is the extension's own IndexedDB; on the web, the site's. */
  repo: Repository;
  platform: 'extension' | 'web';
  capabilities: {
    /** The host can save the conversation open in a browser tab (extension only). */
    captureTabs: boolean;
    /** The host can mirror the library to a local folder for the MCP server (extension only). */
    folderSync: boolean;
  };
  folderSync?: FolderSyncController;
  /** Opens a provider link (chatgpt.com, claude.ai) safely in a new tab. */
  openExternal(url: string): void;
  /** Saves a file the user asked to download. */
  download(bytes: Uint8Array | string, fileName: string, mime: string): void;
  /** Copies text to the clipboard. */
  copy(text: string): Promise<void>;
}

/**
 * Mirrors the library to a folder the user picks, as `yapshelf-library.json`, and reads
 * `yapshelf-inbox.json` that the local MCP server writes. No network, no server.
 */
export interface FolderSyncController {
  status(): Promise<FolderSyncStatus>;
  /** Must be called from a click: asks the user to pick a folder. */
  choose(): Promise<FolderSyncStatus>;
  /** Must be called from a click when status says needsPermission. */
  syncNow(): Promise<FolderSyncStatus>;
  disconnect(): Promise<void>;
}

export interface FolderSyncStatus {
  connected: boolean;
  folderName?: string;
  lastSyncedAt?: number;
  /** The browser forgot the permission (after a restart); the user must click to grant again. */
  needsPermission?: boolean;
  /** Items that AI clients wrote through MCP and that were merged on the last sync. */
  inboxApplied?: number;
  error?: string;
}
