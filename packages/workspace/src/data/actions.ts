import {receive} from '@yapshelf/core/recovery';
import {fileProjects,type Filing} from '@yapshelf/core/organize';
import {readStudio,mergeStudio} from '@yapshelf/core/studio';
import type { ItemPatch, NewItem, NewProject, SaveSummary } from '@yapshelf/core/db';
import { planExtraction, rulesExtractor } from '@yapshelf/core/knowledge/extract';
import { exportConversationWithImages, imageUrls } from '@yapshelf/core/export-images';
import { exportStudioZip, exportZipName } from '@yapshelf/core/export';
import { announceBackup } from './backup-reminder';
import { BACKUP_FILE_NAME, importFromBytes, makeBackup } from '@yapshelf/core/import/files';
import { conversationToMarkdown, markdownFileName } from '@yapshelf/core/markdown';
import type { FolderFilter, HighlightType, KnowledgeItem, Project, Prompt } from '@yapshelf/core/model';
import type { Conversation } from '@yapshelf/core/schema';
import type { ToastInput } from '@yapshelf/ui';
import type { WorkspaceBackend } from '../backend';

export interface ImportSummary {
  fileName: string;
  kind: string;
  conversations: SaveSummary & {review?:number};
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
    organize: (groups:Filing[])=>run('organize chats',()=>fileProjects(repo,groups),n=>n===1?'Filed one chat':`Filed ${n} chats`),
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

    // ------------------------------------------------------------ what you keep about a conversation
    setFavorite: (ids: string[], favorite: boolean) =>
      run(favorite ? 'add to favourites' : 'remove from favourites', () => repo.setFavorite(ids, favorite)),
    archiveConversations: (ids: string[], archived: boolean) =>
      run(archived ? 'archive' : 'restore', () => repo.archiveConversations(ids, archived), archived ? (ids.length === 1 ? 'Archived' : `Archived ${ids.length} conversations`) : 'Restored'),
    addTags: (ids: string[], tags: string[]) => run('add the tag', () => repo.addTags(ids, tags)),
    removeTag: (ids: string[], tag: string) => run('remove the tag', () => repo.removeTag(ids, tag)),
    setNote: (id: string, note: string) => run('save the note', () => repo.setNote(id, note)),
    toggleBookmark: (conversationId: string, messageId: string, label?: string) =>
      run('change the bookmark', () => repo.toggleBookmark(conversationId, messageId, label)),
    // ------------------------------------------------------------ prompt library
    createPrompt: (input: { title: string; body: string; tags?: string[]; source?: Prompt['source'] }) =>
      run('save the prompt', () => repo.createPrompt(input), 'Saved to Prompts'),
    updatePrompt: (id: string, patch: { title?: string; body?: string; tags?: string[] }) => run('save the prompt', () => repo.updatePrompt(id, patch), 'Prompt saved'),
    setPromptFavorite: (id: string, favorite: boolean) => run('change the star', () => repo.setPromptFavorite(id, favorite)),
    deletePrompt: (id: string) => run('delete the prompt', () => repo.deletePrompt(id), 'Prompt deleted'),
    /** Copies the finished prompt and counts the use. */
    usePrompt: (id: string, text: string) =>
      run(
        'copy the prompt',
        async () => {
          await backend.copy(text);
          await repo.markPromptUsed(id);
        },
        'Prompt copied',
      ),

    createFolder: (name: string, filter: FolderFilter) => run('save the folder', () => repo.createFolder({ name, filter }), (f) => `Saved folder “${f.name}”`),
    renameFolder: (id: string, name: string) => run('rename the folder', () => repo.updateFolder(id, { name }), 'Folder renamed'),
    updateFolder: (id: string, filter: FolderFilter) => run('update the folder', () => repo.updateFolder(id, { filter }), 'Folder updated'),
    deleteFolder: (id: string) => run('delete the folder', () => repo.deleteFolder(id), 'Folder deleted'),
    moveProject: (id: string, parentId: string | undefined) => run('move the project', () => repo.moveProject(id, parentId), 'Project moved'),

    // ------------------------------------------------------------ conversations
    deleteConversations: (ids: string[]) =>
      run('delete', () => repo.delete(ids), ids.length === 1 ? 'Conversation deleted' : `Deleted ${ids.length} conversations`),
    exportMarkdown: (c: Conversation) =>
      run('export', async () => backend.download(conversationToMarkdown(c), markdownFileName(c), 'text/markdown'), 'Markdown file saved'),
    /** Markdown plus the pictures, as a zip. Needs the host's permission to fetch images. */
    exportWithImages: async (c: Conversation) => {
      const fetchImage = backend.fetchImage;
      if (!fetchImage) throw new Error('This app cannot download images.');
      if (imageUrls(c).length === 0) {
        notify({ tone: 'info', title: 'This chat has no images', description: 'Use Export Markdown file instead.' });
        return;
      }
      return run('export with images', async () => {
        let allowed: boolean | undefined;
        const r = await exportConversationWithImages(c, async url => {
          const local = await backend.getImage?.(c.id,url);
          if (local) return local;
          if (new URL(url).hostname === 'local.yapshelf.invalid') return null;
          allowed ??= (await backend.requestImageAccess?.()) ?? true;
          return allowed ? fetchImage(url) : null;
        });
        backend.download(r.zip, r.fileName, 'application/zip');
        return r;
      }, (r) => (r.failed ? `Saved ${r.saved} images. ${r.failed} could not be downloaded and stay as links.` : `Saved with ${r.saved} ${r.saved === 1 ? 'image' : 'images'}`));
    },
    copyMarkdown: (c: Conversation) => run('copy', () => backend.copy(conversationToMarkdown(c)), 'Copied as Markdown'),
    copyText: (text: string, success = 'Copied') => run('copy', () => backend.copy(text), success),

    // ------------------------------------------------------------ knowledge
    highlight: (input: { conversationId: string; messageId: string; type: HighlightType; passage?: string; comment?: string; projectId?: string }) =>
      run('save the highlight', () => repo.highlight(input), (r) => (r.duplicate ? 'Already highlighted' : 'Highlight saved')),
    createItem: (input: NewItem) => run('save', () => repo.createItem(input), (r) => (r.duplicate ? 'That item already exists' : 'Saved')),
    updateItem: (id: string, patch: ItemPatch, success = 'Saved') => run('save', () => repo.updateItem(id, patch), success),
    review: (ids: string[], review: 'approved' | 'rejected' | 'suggested') =>
      run(
        review === 'approved' ? 'approve' : review === 'rejected' ? 'reject' : 'put back',
        async () => {
          for (const id of ids) await repo.updateItem(id, { review });
          return ids.length;
        },
        (n) => `${review === 'approved' ? 'Approved' : review === 'rejected' ? 'Rejected' : 'Put back in the queue:'} ${n === 1 ? 'one item' : `${n} items`}`,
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
        backup.studio=await readStudio(repo.database);
        backend.download(JSON.stringify(backup, null, 2), BACKUP_FILE_NAME.replace('.json', `-${now.toISOString().slice(0, 10)}.json`), 'application/json');
        noteBackup(now.getTime(), backend);
      }, 'Backup saved'),
    exportZip: () =>
      run('export the library', async () => {
        const now = new Date();
        backend.download(exportStudioZip(await repo.snapshot(), now, await readStudio(repo.database)), exportZipName(now), 'application/zip');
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
        const conversations = await receive(repo,result.conversations,{importing:true});
        const merged = result.extras ? await repo.mergeExtras(result.extras) : { projects: 0, items: 0 };
        if(result.studio)await mergeStudio(repo.database,result.studio);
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
  announceBackup();
}

export function lastBackupAt(): number | undefined {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
}
