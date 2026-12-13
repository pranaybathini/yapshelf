import { randomBytes } from 'node:crypto';
import { lstat, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { INBOX_FILE, INBOX_FORMAT, inboxEntrySchema, inboxFileSchema, type InboxEntry, type InboxFile } from '@yapshelf/core/inbox';
import { assertWritableTarget, FolderError, type LibraryFolder } from './paths';

/** Entries waiting for the extension. Past this the server asks the user to open YapShelf first. */
export const MAX_PENDING_ENTRIES = 500;
/** The inbox file is never allowed to grow past this. */
export const MAX_INBOX_BYTES = 8 * 1024 * 1024;

const LOCK_WAIT_MS = 5_000;
const LOCK_STALE_MS = 30_000;

export class InboxError extends FolderError {
  override name = 'InboxError';
}

interface Fingerprint {
  mtimeMs: number;
  size: number;
  ino: number;
}

interface InboxRead {
  /** Entries that are valid and still waiting (not yet applied by the extension). */
  pending: InboxEntry[];
  /** How many entries were dropped as applied or invalid. */
  dropped: number;
  fp?: Fingerprint;
}

/** `queued`: the entry was added. `duplicate`: an equivalent entry was already waiting (its id is returned). */
export interface AppendResult {
  status: 'queued' | 'duplicate';
  id: string;
}

/**
 * Appends entries to `yapshelf-inbox.json` with a read-modify-write that never loses or
 * corrupts what is there: entries are validated with core's schema, the new file is written
 * to a temporary file and renamed over the old one, and if the inbox changed in between the
 * write is retried. An inbox the server cannot read is never overwritten.
 */
export class InboxWriter {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly folder: LibraryFolder,
    private readonly log: (message: string) => void = () => {},
  ) {}

  /** Valid entries still waiting for the extension. A missing inbox is empty. */
  async pending(applied: ReadonlySet<string>): Promise<InboxEntry[]> {
    return (await this.read(applied)).pending;
  }

  /**
   * Appends `entry` unless a pending entry is its twin. Calls are serialised inside this
   * process; another process writing at the same time is detected and the step is retried.
   */
  append(applied: ReadonlySet<string>, entry: InboxEntry, isTwin: (pending: InboxEntry) => boolean): Promise<AppendResult> {
    const run = this.queue.then(() => this.appendNow(applied, entry, isTwin));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async appendNow(applied: ReadonlySet<string>, entry: InboxEntry, isTwin: (pending: InboxEntry) => boolean): Promise<AppendResult> {
    return this.withLock(() => this.appendLocked(applied, entry, isTwin));
  }

  /**
   * Several AI apps can each run their own server on the same folder. A lock file created
   * with O_EXCL keeps their read-modify-write cycles apart; a lock left by a crashed
   * process is taken over after LOCK_STALE_MS.
   */
  private async withLock<T>(run: () => Promise<T>): Promise<T> {
    const lock = `${this.folder.inboxPath}.lock`;
    const deadline = Date.now() + LOCK_WAIT_MS;
    for (;;) {
      try {
        const handle = await open(lock, 'wx', 0o600);
        await handle.writeFile(String(process.pid));
        await handle.close();
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        const age = await lstat(lock).then((i) => Date.now() - i.mtimeMs, () => 0);
        if (age > LOCK_STALE_MS) {
          await rm(lock, { force: true });
          continue;
        }
        if (Date.now() > deadline) throw new InboxError(`${INBOX_FILE} is being written by another YapShelf server. Try again in a moment.`);
        await new Promise((r) => setTimeout(r, 10 + Math.random() * 40));
      }
    }
    try {
      return await run();
    } finally {
      await rm(lock, { force: true });
    }
  }

  private async appendLocked(applied: ReadonlySet<string>, entry: InboxEntry, isTwin: (pending: InboxEntry) => boolean): Promise<AppendResult> {
    for (let attempt = 0; attempt < 5; attempt++) {
      await assertWritableTarget(this.folder.inboxPath);
      const current = await this.read(applied);
      const twin = current.pending.find(isTwin);
      if (twin) return { status: 'duplicate', id: twin.id };
      const checked = inboxEntrySchema.safeParse(entry);
      if (!checked.success) throw new InboxError(`The entry is not valid: ${checked.error.issues[0]?.message ?? 'unknown problem'}.`);
      if (current.pending.length >= MAX_PENDING_ENTRIES) {
        throw new InboxError(
          `${current.pending.length} saved items are already waiting for review. Ask the user to open YapShelf so they are applied, then try again.`,
        );
      }
      const next: InboxFile = { format: INBOX_FORMAT, version: 1, entries: [...current.pending, checked.data] };
      const body = `${JSON.stringify(next, null, 1)}\n`;
      if (Buffer.byteLength(body) > MAX_INBOX_BYTES) {
        throw new InboxError('The inbox is full. Ask the user to open YapShelf so the waiting items are applied, then try again.');
      }
      if (await this.writeIfUnchanged(body, current.fp)) {
        if (current.dropped > 0) this.log(`Removed ${current.dropped} applied or invalid entries from ${INBOX_FILE}.`);
        return { status: 'queued', id: checked.data.id };
      }
      this.log(`${INBOX_FILE} changed while writing; retrying.`);
    }
    throw new InboxError(`${INBOX_FILE} kept changing while the server tried to write it. Try again in a moment.`);
  }

  private async read(applied: ReadonlySet<string>): Promise<InboxRead> {
    let text: string;
    let fp: Fingerprint;
    // Never read through a link either: its target could be any file on the machine.
    await assertWritableTarget(this.folder.inboxPath);
    try {
      const info = await stat(this.folder.inboxPath);
      if (info.size > MAX_INBOX_BYTES * 2) throw new InboxError(`${INBOX_FILE} is unexpectedly large, so the server will not touch it. Move it out of the folder and try again.`);
      fp = { mtimeMs: info.mtimeMs, size: info.size, ino: info.ino };
      text = await readFile(this.folder.inboxPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { pending: [], dropped: 0 };
      throw error;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw corrupt();
    }
    const file = inboxFileSchema.safeParse(raw);
    if (!file.success) throw corrupt();
    const pending: InboxEntry[] = [];
    let dropped = 0;
    for (const e of file.data.entries) {
      const entry = inboxEntrySchema.safeParse(e);
      // Applied entries are done; invalid ones can never be applied. Both are dropped on the next write.
      if (!entry.success || applied.has(entry.data.id)) dropped++;
      else pending.push(entry.data);
    }
    return { pending, dropped, fp };
  }

  private async writeIfUnchanged(body: string, before: Fingerprint | undefined): Promise<boolean> {
    const temp = `${this.folder.inboxPath}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`;
    // 'wx' refuses to open an existing path, links included.
    const handle = await open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(body, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      if (!(await unchanged(this.folder.inboxPath, before))) return false;
      await assertWritableTarget(this.folder.inboxPath);
      await rename(temp, this.folder.inboxPath);
      return true;
    } finally {
      await rm(temp, { force: true });
    }
  }
}

async function unchanged(file: string, before: Fingerprint | undefined): Promise<boolean> {
  try {
    const info = await stat(file);
    return before !== undefined && info.mtimeMs === before.mtimeMs && info.size === before.size && info.ino === before.ino;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return before === undefined;
    throw error;
  }
}

function corrupt(): InboxError {
  return new InboxError(
    `${INBOX_FILE} is damaged or not in a format this server understands, so nothing was saved and the file was left as it is. ` +
      'Ask the user to open YapShelf (which applies what it can), then move the file out of the folder.',
  );
}
