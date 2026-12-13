import { appendFile, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { assertWritableTarget } from './paths';

/** Past this size the oldest lines are dropped, keeping about the newest quarter. */
export const MAX_AUDIT_BYTES = 2 * 1024 * 1024;

export interface AuditRecord {
  tool: string;
  outcome: 'queued' | 'duplicate' | 'refused';
  entryId?: string;
  itemId?: string;
  projectId?: string;
  conversationId?: string;
  messageId?: string;
  /** The AI app's name, as it introduced itself. */
  client?: string;
}

/**
 * One JSON line per write attempt: time, tool, outcome and ids. Never the content, so the
 * log can be shared when reporting a problem.
 */
export class AuditLog {
  constructor(
    private readonly file: string,
    private readonly now: () => Date = () => new Date(),
    private readonly log: (message: string) => void = () => {},
  ) {}

  async record(entry: AuditRecord): Promise<void> {
    try {
      await assertWritableTarget(this.file);
      await this.trim();
      await appendFile(this.file, `${JSON.stringify({ at: this.now().toISOString(), ...entry })}\n`, { encoding: 'utf8', mode: 0o600 });
    } catch (error) {
      // The audit log must never block a write the user can still review in YapShelf.
      this.log(`Could not write the audit log: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async trim(): Promise<void> {
    let size: number;
    try {
      size = (await stat(this.file)).size;
    } catch {
      return;
    }
    if (size <= MAX_AUDIT_BYTES) return;
    const text = await readFile(this.file, 'utf8');
    const keepFrom = text.indexOf('\n', text.length - Math.floor(MAX_AUDIT_BYTES / 4));
    const kept = keepFrom === -1 ? '' : text.slice(keepFrom + 1);
    const temp = `${this.file}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`;
    const handle = await open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(kept, 'utf8');
    } finally {
      await handle.close();
    }
    try {
      await rename(temp, this.file);
    } finally {
      await rm(temp, { force: true });
    }
  }
}
