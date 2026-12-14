import { strToU8, zipSync, type Zippable } from 'fflate';
import { similarConversations } from '../graph';
import { safeFileName, uniqueNames } from '../markdown';
import type { ConversationMeta, Project, ProjectConversation } from '../model';
import { PROVIDER_LABELS } from '../schema';
import { conversationStats } from '../stats';
import { exportableHighlights, highlightLine, iso } from './common';
import { renderMarkdown } from './markdown';
import type { ExportEntry, ExportFile, ExportOptions } from './types';

/**
 * A folder of Markdown notes for Obsidian, Logseq, Notion's Markdown import or any notes app.
 * Each conversation is one note with YAML properties (tags, projects, dates, source), your private
 * note, and `[[links]]` to the conversations most like it. Each project is a note that links to its
 * conversations. Everything is built from the saved data, on this device.
 */

export interface VaultInput {
  entries: readonly ExportEntry[];
  meta?: readonly ConversationMeta[];
  projects?: readonly Project[];
  projectConversations?: readonly ProjectConversation[];
  /** Related links per note. 0 turns them off. Default 5. */
  related?: number;
  options?: Partial<ExportOptions>;
  baseName?: string;
  now?: Date;
}

const q = (v: string) => JSON.stringify(v);
/** Obsidian forbids these in a link target. */
const linkSafe = (name: string) => safeFileName(name.replace(/[[\]#^]+/g, ' '), 'Untitled');
/** Properties accept tags without spaces; keep the words readable. */
const tagSlug = (t: string) => t.trim().replace(/^#/, '').replace(/[\s/]+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '');
const link = (name: string) => `[[${name}]]`;

export function buildVault(input: VaultInput): ExportFile {
  const { entries } = input;
  if (!entries.length) throw new Error('Choose at least one conversation to export.');
  const now = input.now ?? new Date();
  const options: ExportOptions = { metadata: false, timestamps: false, highlights: true, codeBlocks: true, toc: false, ...input.options };
  const metaById = new Map((input.meta ?? []).map((m) => [m.conversationId, m]));
  const projectsById = new Map((input.projects ?? []).map((p) => [p.id, p]));

  const noteNames = uniqueNames(
    entries.map((e) => {
      const date = new Date(e.conversation.updatedAt ?? e.conversation.createdAt ?? e.conversation.savedAt).toISOString().slice(0, 10);
      return `${linkSafe(`${date} ${e.conversation.title}`)}.md`;
    }),
  ).map((n) => n.replace(/\.md$/, ''));
  const nameOf = new Map(entries.map((e, i) => [e.conversation.id, noteNames[i]!]));

  const projectsOf = new Map<string, string[]>();
  for (const pc of input.projectConversations ?? []) {
    const p = projectsById.get(pc.projectId);
    if (!p || !nameOf.has(pc.conversationId)) continue;
    const list = projectsOf.get(pc.conversationId) ?? [];
    list.push(p.name);
    projectsOf.set(pc.conversationId, list);
  }

  const relatedLimit = input.related ?? 5;
  const all = entries.map((e) => e.conversation);

  const files: Zippable = {};
  const root = input.baseName?.trim() ? safeFileName(input.baseName.trim(), 'yapshelf-vault') : `yapshelf-vault-${now.toISOString().slice(0, 10)}`;

  entries.forEach((entry) => {
    const c = entry.conversation;
    const meta = metaById.get(c.id);
    const projectNames = projectsOf.get(c.id) ?? [];
    const tags = ['yapshelf', c.provider, ...(meta?.tags ?? []).map(tagSlug)].filter(Boolean);
    const stats = conversationStats(c);
    const fm = ['---', `title: ${q(c.title)}`, `source: ${q(PROVIDER_LABELS[c.provider])}`];
    if (c.url) fm.push(`url: ${q(c.url)}`);
    if (c.createdAt) fm.push(`created: ${iso(c.createdAt)}`);
    if (c.updatedAt) fm.push(`updated: ${iso(c.updatedAt)}`);
    fm.push(`saved: ${iso(c.savedAt)}`, `messages: ${c.messages.length}`, `words: ${stats.words}`);
    fm.push(`tags: [${[...new Set(tags)].map(q).join(', ')}]`);
    if (projectNames.length) fm.push(`projects: [${projectNames.map((n) => q(link(linkSafe(n)))).join(', ')}]`);
    if (meta?.favoritedAt !== undefined) fm.push('favorite: true');
    fm.push('---', '');

    let body = renderMarkdown(entry, options);
    const parts = [fm.join('\n'), body.trimEnd(), ''];
    if (meta?.note?.trim()) parts.push('## My notes', '', meta.note.trim(), '');
    if (meta?.bookmarks?.length) {
      parts.push('## Bookmarks', '');
      for (const b of meta.bookmarks) parts.push(`- Message ${c.messages.findIndex((m) => m.id === b.messageId) + 1}${b.label ? `: ${b.label}` : ''}`);
      parts.push('');
    }
    if (relatedLimit > 0 && all.length > 1) {
      const similar = similarConversations(all, c.id, { limit: relatedLimit, minSimilarity: 0.15 });
      if (similar.length) {
        parts.push('## Related', '');
        for (const s of similar) parts.push(`- ${link(nameOf.get(s.id)!)}`);
        parts.push('');
      }
    }
    body = parts.join('\n');
    files[`${root}/Conversations/${nameOf.get(c.id)}.md`] = strToU8(`${body.trimEnd()}\n`);
  });

  // One note per project, linking to the conversations that are in this export.
  const projectNotes = new Map<string, string[]>();
  for (const [convId, names] of projectsOf) for (const n of names) projectNotes.set(n, [...(projectNotes.get(n) ?? []), convId]);
  const projectFiles = uniqueNames([...projectNotes.keys()].map((n) => `${linkSafe(n)}.md`));
  [...projectNotes.entries()].forEach(([name, ids], i) => {
    const p = [...projectsById.values()].find((x) => x.name === name);
    const lines = ['---', `title: ${q(name)}`, 'tags: ["yapshelf", "project"]', '---', '', `# ${name}`, ''];
    if (p?.description) lines.push(p.description, '');
    lines.push('## Conversations', '', ...ids.map((id) => `- ${link(nameOf.get(id)!)}`), '');
    files[`${root}/Projects/${projectFiles[i]}`] = strToU8(lines.join('\n'));
  });

  const decisions = entries.flatMap((e) => exportableHighlights(e).map((h) => ({ e, line: highlightLine(h) })));
  files[`${root}/README.md`] = strToU8(
    [
      '# YapShelf vault',
      '',
      `Exported ${iso(now.getTime())}: ${entries.length} conversation${entries.length === 1 ? '' : 's'}${projectNotes.size ? `, ${projectNotes.size} project${projectNotes.size === 1 ? '' : 's'}` : ''}${decisions.length ? `, ${decisions.length} highlight${decisions.length === 1 ? '' : 's'}` : ''}.`,
      '',
      'Open this folder as a vault in Obsidian or Logseq, or import the Markdown files into Notion.',
      'Tags, projects and dates are in each note\'s properties. `[[Links]]` under "Related" point to conversations that talk about similar things.',
      '',
    ].join('\n'),
  );

  return { name: `${root}.zip`, mime: 'application/zip', data: zipSync(files, { level: 6, mtime: now }) };
}
