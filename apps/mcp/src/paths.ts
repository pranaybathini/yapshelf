import { lstat, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { INBOX_FILE, LIBRARY_FILE } from '@yapshelf/core/inbox';

/** The audit log of MCP writes, next to the inbox. It holds times, tool names and ids, never content. */
export const AUDIT_FILE = 'yapshelf-mcp-audit.log';

export const SETUP_HINT = 'Open YapShelf → Settings → Folder sync for AI apps (MCP) and choose this folder.';

/** A problem the user can fix (wrong folder, missing file). Its message is safe to show as is. */
export class FolderError extends Error {
  override name = 'FolderError';
}

/**
 * The library folder, resolved once. The server only ever touches the files named here:
 * it reads the library file, and writes the inbox (through a temporary file and a lock file next to it)
 * and the audit log.
 */
export interface LibraryFolder {
  /** Real, absolute path of the folder. */
  dir: string;
  libraryPath: string;
  inboxPath: string;
  auditPath: string;
}

export async function resolveLibraryFolder(input: string | undefined): Promise<LibraryFolder> {
  const raw = input?.trim();
  if (!raw) {
    throw new FolderError(
      'No library folder was given. Pass --library <folder> (or set YAPSHELF_LIBRARY) to the folder YapShelf syncs to.',
    );
  }
  const absolute = path.resolve(raw);
  let dir: string;
  try {
    dir = await realpath(absolute);
  } catch {
    throw new FolderError(`The library folder ${absolute} does not exist. ${SETUP_HINT}`);
  }
  const info = await stat(dir);
  if (!info.isDirectory()) throw new FolderError(`${absolute} is not a folder. ${SETUP_HINT}`);
  return {
    dir,
    libraryPath: path.join(dir, LIBRARY_FILE),
    inboxPath: path.join(dir, INBOX_FILE),
    auditPath: path.join(dir, AUDIT_FILE),
  };
}

function isInside(dir: string, target: string): boolean {
  const rel = path.relative(dir, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Checks the library file before every read: it must exist, be a regular file, and if it is
 * a symbolic link, the link must stay inside the folder (so a planted link cannot make the
 * server read, and hand to an AI client, some other file on the machine).
 * Returns the path to open.
 */
export async function checkLibraryFile(folder: LibraryFolder): Promise<string> {
  let info;
  try {
    info = await lstat(folder.libraryPath);
  } catch {
    throw new FolderError(`There is no ${LIBRARY_FILE} in ${folder.dir} yet. ${SETUP_HINT}`);
  }
  let target = folder.libraryPath;
  if (info.isSymbolicLink()) {
    try {
      target = await realpath(folder.libraryPath);
    } catch {
      throw new FolderError(`${LIBRARY_FILE} in ${folder.dir} is a broken link. ${SETUP_HINT}`);
    }
    if (!isInside(folder.dir, target)) {
      throw new FolderError(`${LIBRARY_FILE} is a link to a file outside ${folder.dir}, so it was not read.`);
    }
  }
  const real = await stat(target);
  if (!real.isFile()) throw new FolderError(`${LIBRARY_FILE} in ${folder.dir} is not a file.`);
  return target;
}

/**
 * Files the server writes must be plain files or absent: never a link, so a planted link
 * cannot redirect a write elsewhere.
 */
export async function assertWritableTarget(filePath: string): Promise<void> {
  try {
    const info = await lstat(filePath);
    if (info.isSymbolicLink()) throw new FolderError(`${path.basename(filePath)} is a link, so the server will not write to it.`);
    if (!info.isFile()) throw new FolderError(`${path.basename(filePath)} is not a file, so the server will not write to it.`);
  } catch (error) {
    if (error instanceof FolderError) throw error;
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
}
