import type { AiChange } from '@yapshelf/core/ai-changes';
import type { Repository } from '@yapshelf/core/db';
import type { ImportResult } from '@yapshelf/core/import/files';
import type { Conversation } from '@yapshelf/core/schema';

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
    /** The host can mirror the library to a local folder for the MCP server (needs the File System Access API). */
    folderSync: boolean;
  };
  folderSync?: FolderSyncController;
  /** Opens a provider link (chatgpt.com, claude.ai) safely in a new tab. */
  openExternal(url: string): void;
  /** Saves a file the user asked to download. */
  download(bytes: Uint8Array | string, fileName: string, mime: string): void;
  /** Copies text to the clipboard. */
  copy(text: string): Promise<void>;

  // Optional members, added at integration. A host that leaves one out gets the default.

  /**
   * Parses an import file (an export or a backup), e.g. in a Web Worker so a large file
   * does not freeze the page. Default: `importFromBytes` on the main thread.
   */
  parseImport?(bytes: Uint8Array, fileName: string): Promise<ImportResult>;
  /**
   * Asks the browser for permission to download images, if it needs any. Must be called
   * straight from a click. Resolves true when images can be fetched. Hosts that leave
   * `fetchImage` out do not offer exporting with images.
   */
  requestImageAccess?(): Promise<boolean>;
  /**
   * The picture kept with a saved chat for one of its image links, or null when none was kept.
   * The reader shows it from the device; it never loads the remote link. Hosts without
   * captured pictures leave this out.
   */
  getImage?(conversationId: string, url: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /**
   * Downloads the web pictures of a saved chat that are not stored yet and keeps them with it. Must be
   * called straight from a click, because the browser may ask for access first; null when it was refused.
   */
  loadPictures?(conversation: Conversation): Promise<{ loaded: number; failed: number } | null>;
  /**
   * A copy of the library saved just before its storage was upgraded (the upgrade cannot be undone,
   * so an older build could not open it), as the text of a YapShelf backup file; null when there is none.
   */
  getSafetyCopy?(): Promise<{ createdAt: number; fromVersion: number; conversations: number; json: string } | null>;
  /** Deletes that copy once it was downloaded or dismissed. */
  discardSafetyCopy?(): Promise<void>;
  /** Fetches one image for an export, or null when it cannot be read. */
  fetchImage?(url: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /**
   * Called after the user saved a backup or export from the workspace, with its time, so
   * the host can remember it (the extension's popup shows a backup reminder).
   */
  onBackup?(at: number): void;
  /**
   * A link that opens the conversation on its provider's site, scrolled to one message,
   * or undefined when the host cannot do that (only the extension, whose content script
   * reads the link, can). Opened with `openExternal`.
   */
  liveMessageUrl?(conversation: Conversation, messageId: string): string | undefined;
}

/**
 * Mirrors the library to a folder the user picks, as `yapshelf-library.json`, and reads
 * `yapshelf-inbox.json` that the local MCP server writes. No network, no server.
 */
/** What came back from the library that was already in a folder. */
export interface RestoredFromFolder {
  conversations: number;
  pictures: number;
  /** Chats that differ from the ones here. Both are kept; the other copy waits in Recovery. */
  review: number;
}

export interface FolderSyncController {
  status(): Promise<FolderSyncStatus>;
  /** Must be called from a click: asks the user to pick a folder. A library in it is merged into this one first. */
  choose(): Promise<FolderSyncStatus>;
  /** The same, for a folder that must have a library in it. Any other folder is left alone. */
  restore(): Promise<FolderSyncStatus>;
  /** Must be called from a click when status says needsPermission. */
  syncNow(): Promise<FolderSyncStatus>;
  /** Must be called from a click: opens a window of the system in the folder, so you see where it is. */
  show?(): Promise<void>;
  /** Takes back something an AI app arranged. Throws, in words for the person, when it no longer can. */
  undo(changeId: string): Promise<FolderSyncStatus>;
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
  /** What AI apps arranged without waiting for you: links, tags, groups, projects, prompts and diagrams. Newest first. */
  changes?: AiChange[];
  /** Only in the answer to `choose` and `restore`, when there was something to bring back. */
  restored?: RestoredFromFolder;
  error?: string;
}
