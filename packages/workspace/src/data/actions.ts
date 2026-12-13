import type { ItemPatch, NewItem, NewProject, SaveSummary } from '@yapshelf/core/db';
import { planExtraction, rulesExtractor } from '@yapshelf/core/knowledge/extract';
import { exportAllZip, exportZipName } from '@yapshelf/core/export';
import { BACKUP_FILE_NAME, importFromBytes, makeBackup } from '@yapshelf/core/import/files';
import { conversationToMarkdown, markdownFileName } from '@yapshelf/core/markdown';
import type { HighlightType, KnowledgeItem, Project } from '@yapshelf/core/model';
import type { Conversation } from '@yapshelf/core/schema';
import type { ToastInput } from '@yapshelf/ui';
import type { WorkspaceBackend } from '../backend';

export interface ImportSummary {
  fileName: string;
  kind: string;
  conversations: SaveSummary;
  /** Rows the file had that failed validation and were left out. */
  skipped: number;
  projects: number;
  items: number;
}

export const LAST_BACKUP_KEY = 'yapshelf.lastBackupAt';

/** Turns any thrown value into a sentence for a notice. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Nothing was changed.';
}

/**
 * Every write the workspace makes, as Repository calls. Each action reports failures in the
 * notice region and rethrows, so callers can keep a dialog open when a save fails.
 */
export function createActions(backend: WorkspaceBackend, notify: (t: ToastInput) => void) {
  const repo = backend.repo;

  async function run<T>(what: string, fn: () => Promise<T>, success?: string | ((r: T) => string)): Promise<T> {
    try {
      const result = await fn();
      if (success) notify({ tone: 'success', title: typeof success === 'string' ? success : success(result) });
      return result;
    } catch (error) {
      notify({ tone: 'error', title: `Could not ${what}`, description: errorMessage(error) });
      throw error;
    }
  }

  return {
    // ------------------------------------------------------------ projects
    createProject: (input: NewProject) => run('create the project', () => repo.createProject(input), (p) => `Created “${p.name}”`),
    updateProject: (id: string, patch: Partial<Pick<Project, 'name' | 'description' | 'color'>>) =>
      run('save the project', () => repo.updateProject(id, patch), 'Project saved'),
    setArchived: (id: string, archived: boolean) =>
      run(archived ? 'archive the project' : 'restore the project', () => repo.setArchived(id, archived), archived ? 'Project archived' : 'Project restored'),
    deleteProject: (id: string, keepKnowledge: boolean) =>
      run('delete the project', () => repo.deleteProject(id, { deleteItems: !keepKnowledge }), 'Project deleted'),
    assign: (projectId: string, conversationIds: string[]) =>
      run('add to the project', () => repo.assign(projectId, conversationIds), (n) => (n === 1 ? 'Added to project' : `Added ${n} conversations`)),
    unassign: (projectId: string, conversationIds: string[]) =>
      run('remove from the project', () => repo.unassign(projectId, conversationIds), 'Removed from project'),
    saveMemory: (projectId: string, content: string, note?: string) =>
      run('save the memory', () => repo.setProjectMemory(projectId, content, 'user', note), 'Memory saved'),

    // ------------------------------------------------------------ conversations
    deleteConversations: (ids: string[]) =>
      run('delete', () => repo.delete(ids), ids.length === 1 ? 'Conversation deleted' : `Deleted ${ids.length} conversations`),
    exportMarkdown: (c: Conversation) =>
      run('export', async () => backend.download(conversationToMarkdown(c), markdownFileName(c), 'text/markdown'), 'Markdown file saved'),
    copyMarkdown: (c: Conversation) => run('copy', () => backend.copy(conversationToMarkdown(c)), 'Copied as Markdown'),
    copyText: (text: string, success = 'Copied') => run('copy', () => backend.copy(text), success),

    // ------------------------------------------------------------ knowledge
    highlight: (input: { conversationId: string; messageId: string; type: HighlightType; passage?: string; comment?: string; projectId?: string }) =>
      run('save the highlight', () => repo.highlight(input), (r) => (r.duplicate ? 'Already highlighted' : 'Highlight saved')),
    createItem: (input: NewItem) => run('save', () => repo.createItem(input), (r) => (r.duplicate ? 'That item already exists' : 'Saved')),
    updateItem: (id: string, patch: ItemPatch, success = 'Saved') => run('save', () => repo.updateItem(id, patch), success),
    review: (ids: string[], review: 'approved' | 'rejected') =>
      run(
        review === 'approved' ? 'approve' : 'reject',
        async () => {
          for (const id of ids) await repo.updateItem(id, { review });
          return ids.length;
        },
        (n) => `${review === 'approved' ? 'Approved' : 'Rejected'} ${n === 1 ? 'one item' : `${n} items`}`,
      ),
    /**
     * Runs the offline rules extractor over conversations and saves what it finds as
     * suggestions for review. Nothing leaves the device.
     */
    findKnowledge: (conversations: Conversation[], projectId?: string) =>
      run(
        'look for knowledge',
        async () => {
          const plan = await planExtraction(conversations, await repo.listItems({ includeSuperseded: true }), rulesExtractor, { projectId });
          let created = 0;
          for (const input of plan.toCreate) {
            const r = await repo.createItem(input, 'extractor');
            if (!r.duplicate) created += 1;
          }
          return { created, duplicates: plan.duplicates + plan.toCreate.length - created, failed: plan.failed.length };
        },
        (r) =>
          r.created === 0
            ? 'No new knowledge found'
            : `Found ${r.created === 1 ? 'one suggestion' : `${r.created} suggestions`} to review in Knowledge`,
      ),
    setStatus: (item: KnowledgeItem, status: 'open' | 'done') =>
      run('update', () => repo.updateItem(item.id, { status }), status === 'done' ? 'Marked done' : 'Reopened'),
    deleteItem: (id: string) => run('delete', () => repo.deleteItem(id), 'Deleted'),
    supersede: (oldId: string, replacementId: string) =>
      run('record the replacement', () => repo.supersede(oldId, replacementId), 'Decision history updated'),

    // ------------------------------------------------------------ backup
    exportBackup: () =>
      run('export the backup', async () => {
        const now = new Date();
        const backup = makeBackup(await repo.snapshot(), now);
        backend.download(JSON.stringify(backup, null, 2), BACKUP_FILE_NAME.replace('.json', `-${now.toISOString().slice(0, 10)}.json`), 'application/json');
        noteBackup(now.getTime(), backend);
      }, 'Backup saved'),
    exportZip: () =>
      run('export the library', async () => {
        const now = new Date();
        backend.download(exportAllZip(await repo.snapshot(), now), exportZipName(now), 'application/zip');
        noteBackup(now.getTime(), backend);
      }, 'Export saved'),
    importFile: (bytes: Uint8Array, fileName: string): Promise<ImportSummary> =>
      run('import that file', async () => {
        const result = backend.parseImport ? await backend.parseImport(bytes, fileName) : importFromBytes(bytes, fileName);
        if (result.conversations.length === 0 && !result.extras) {
          throw new Error(
            result.skipped > 0 ? `None of the ${result.skipped} conversations in that file could be read.` : 'That file has no conversations in it.',
          );
        }
        const conversations = await repo.save(result.conversations, 'import');
        const merged = result.extras ? await repo.mergeExtras(result.extras) : { projects: 0, items: 0 };
        return { fileName, kind: result.kind, conversations, skipped: result.skipped, ...merged };
      }),
    clearLibrary: () => run('clear the library', () => repo.clear(), 'Library cleared'),
  };
}

export type Actions = ReturnType<typeof createActions>;

/**
 * Remembers when the library was last backed up from this workspace (an export, or a
 * write to the sync folder), and tells the host.
 */
export function noteBackup(at: number, backend?: Pick<WorkspaceBackend, 'onBackup'>): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(at));
  } catch {
    // Storage can be unavailable (private mode); the backup itself still happened.
  }
  try {
    backend?.onBackup?.(at);
  } catch {
    // The host's bookkeeping must never turn a finished backup into an error.
  }
}

export function lastBackupAt(): number | undefined {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
}
