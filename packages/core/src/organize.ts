import type { Repository } from './db';
import type { Conversation } from './schema';
import type { Project } from './model';
import { LIMITS_V2 } from './model';
import { buildGraph, termsOf } from './graph';
import type { LibrarySnapshot } from './snapshot';

export interface Filing {
  name: string;
  projectId?: string;
  ids: string[];
}
export function matchProject(chat: Conversation, projects: Project[]) {
  const title = new Set(termsOf(chat.title));
  const words = new Set(termsOf(chat.title + ' ' + (chat.messages.find((m) => m.role === 'user')?.content ?? ''), 1800));
  const matches = projects
    .filter((p) => !p.archivedAt)
    .map((project) => {
      const keys = [...new Set(termsOf(project.name))];
      const found = keys.filter((w) => words.has(w));
      const strong =
        (found.length >= 2 && found.length >= keys.length * 0.67) ||
        (keys.length === 1 && keys[0]!.length >= 5 && title.has(keys[0]!));
      return { project, score: strong ? found.length + found.filter((w) => title.has(w)).length : 0 };
    })
    .sort((a, b) => b.score - a.score);
  return matches[0]?.score && matches[0].score !== (matches[1]?.score ?? 0) ? matches[0].project : undefined;
}
export function suggestProjects(snapshot: LibrarySnapshot): Filing[] {
  const skip = new Set(snapshot.projectConversations.map((l) => l.conversationId));
  for (const m of snapshot.meta ?? []) if (m.archivedAt) skip.add(m.conversationId);
  const existing = new Map<string, Filing>();
  const remaining = snapshot.conversations.filter((c) => {
    if (skip.has(c.id) || c.kind !== 'conversation') return false;
    const p = matchProject(c, snapshot.projects);
    if (!p) return true;
    const group = existing.get(p.id) ?? { name: p.name, projectId: p.id, ids: [] as string[] };
    group.ids.push(c.id);
    existing.set(p.id, group);
    return false;
  });
  const graph = buildGraph(
    { ...snapshot, conversations: remaining },
    { includeProjects: false, includeTags: false, minSimilarity: 0.27, maxChars: 6000 },
  );
  const groups = [...existing.values()];
  for (const cluster of graph.clusters) {
    if (cluster.conversations < 2 || !cluster.terms.length) continue;
    const name = cluster.terms
      .slice(0, 3)
      .map((w) => w[0]!.toUpperCase() + w.slice(1))
      .join(' · ')
      .slice(0, LIMITS_V2.nameLength);
    groups.push({ name, ids: graph.nodes.filter((n) => n.cluster === cluster.index).map((n) => n.ref) });
  }
  return groups.sort((a, b) => b.ids.length - a.ids.length);
}

/** Recheck membership at write time so a concurrent manual assignment wins. */
export async function fileProjects(repo: Repository, groups: Filing[]) {
  const db = repo.database;
  return db.transaction(
    'rw',
    [db.conversations, db.projects, db.projectConversations, db.conversationMeta, db.memoryRevisions, db.activity],
    async () => {
      let count = 0;
      const blocked = new Set((await db.projectConversations.toArray()).map((l) => l.conversationId));
      const projects = await repo.listProjects();
      for (const group of groups) {
        const ids = group.ids.filter((id) => !blocked.has(id));
        if (!ids.length) continue;
        const meta = await db.conversationMeta.bulkGet(ids);
        const chats = await db.conversations.bulkGet(ids);
        const valid = ids.filter((_, i) => chats[i] && !meta[i]?.archivedAt);
        if (!valid.length) continue;
        let target = projects.find((p) =>
          group.projectId ? p.id === group.projectId : p.name.toLowerCase() === group.name.trim().toLowerCase(),
        );
        if (!target && group.projectId) continue;
        if (!target) {
          target = await repo.createProject({ name: group.name });
          projects.push(target);
        }
        count += await repo.assign(target.id, valid);
        valid.forEach((id) => blocked.add(id));
      }
      return count;
    },
  );
}

/** Shared terms from titles and opening questions, never code blocks or private annotations. */
export function suggestTags(chats:Conversation[],existing:string[]=[]){
  const used=new Set(existing.map(t=>t.toLowerCase()));
  const scores=new Map<string,number>();
  const frequency=new Map<string,number>();
  for (const chat of chats) {
    const title=new Set(termsOf(chat.title));
    const question=chat.messages.find(m=>m.role==='user')?.content ?? '';
    for (const term of new Set([...title,...termsOf(question,1200)])){
      if(used.has(term) || term.length>LIMITS_V2.tagLength || /\d{4}/.test(term))continue;
      scores.set(term,(scores.get(term)??0)+(title.has(term)?3:1));
      frequency.set(term,(frequency.get(term)??0)+1);
    }
  }
  return [...scores.keys()].filter(t=>frequency.get(t)===chats.length)
    .sort((a,b)=>scores.get(b)!-scores.get(a)!).slice(0,5);
}
