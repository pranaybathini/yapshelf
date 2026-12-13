import { ModelValidationError, type KnowledgeItem, type KnowledgeType } from '../model';
import type { LibraryView } from '../snapshot';
import { byNewest, currentDecisions } from './decisions';
import { inlineText, oneLine } from './text';

const MAX_ENTRY = 280;

/**
 * A deterministic Markdown draft of a project's memory, built only from items the user
 * approved: current decisions (with what they replaced), open questions and tasks, key
 * learnings and solutions, and references. Rejected and still-suggested items are never
 * used. It is a draft: the user edits and saves it (which records a memory revision).
 */
export function draftProjectMemory(view: LibraryView, projectId: string, now: Date = new Date()): string {
  const project = view.projectsById.get(projectId);
  if (!project) throw new ModelValidationError('That project is no longer in the library.');
  const approved = view.itemsFor(projectId).filter((i) => i.review === 'approved');
  const approvedIds = new Set(approved.map((i) => i.id));

  const decisions = currentDecisions(view, projectId).filter((d) => approvedIds.has(d.item.id));
  const open = approved.filter((i) => (i.type === 'question' || i.type === 'task') && i.status !== 'done').sort(byNewest);
  const learnings = approved.filter((i) => i.type === 'learning' || i.type === 'solution').sort(byNewest);
  const references = approved.filter((i) => i.type === 'reference').sort(byNewest);

  const lines: string[] = [`# ${inlineText(project.name)}`, ''];
  const used = decisions.length + open.length + learnings.length + references.length;
  lines.push(`_Draft from ${used} approved item${used === 1 ? '' : 's'}, ${now.toISOString().slice(0, 10)}. Edit before saving._`, '');
  if (project.description?.trim()) lines.push(inlineText(oneLine(project.description, MAX_ENTRY)), '');

  const section = (heading: string, entries: string[]): void => {
    if (entries.length === 0) return;
    lines.push(`## ${heading}`, '', ...entries, '');
  };

  section(
    'Current decisions',
    decisions.map(({ item, history }) => {
      const replaced = history.slice(0, -1).filter((h) => h.review !== 'rejected');
      const prev = replaced.length > 0 ? ` (replaces: ${replaced.map((h) => inlineText(oneLine(h.title, 80))).join('; ')})` : '';
      return `${entry(item)}${prev}`;
    }),
  );
  section(
    'Open questions and tasks',
    open.map((i) => `- [ ] ${label(i.type)}${body(i)}`),
  );
  section('Key learnings', learnings.map(entry));
  section('References', references.map(entry));
  if (used === 0) lines.push('No approved decisions, questions, learnings or references yet.', '');
  return `${lines.join('\n').trimEnd()}\n`;
}

function label(type: KnowledgeType): string {
  return type === 'task' ? 'Task: ' : type === 'question' ? 'Question: ' : '';
}

function body(i: KnowledgeItem): string {
  const title = inlineText(oneLine(i.title, 120));
  const content = oneLine(i.content, MAX_ENTRY);
  const showContent = content && content.toLowerCase() !== oneLine(i.title, MAX_ENTRY).toLowerCase();
  return showContent ? `**${title}**: ${inlineText(content)}` : `**${title}**`;
}

function entry(i: KnowledgeItem): string {
  return `- ${body(i)}`;
}
