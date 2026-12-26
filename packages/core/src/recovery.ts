import { manualConversation } from './hosts';
import type { Repository } from './db';
import { imageLinks, isImageType, IMAGE_LIMITS, type StoredImage } from './images';
import { validateConversation, type Conversation } from './schema';
import { addNewMessages, sameContent, shouldReplace } from './merge';
import { withSavedText } from './same-words';
import { reanchorItem } from './anchors';

export interface Receipt {
  id: string;
  at: number;
  count: number;
  links: number;
  code: number;
  local: number;
  total: number;
  bytes: number;
  warnings: string[];
  via: Conversation['capturedVia'];
}
export interface Recovery {
  id: string;
  at: number;
  reason: 'manual' | 'review';
  title: string;
  url?: string;
  projectId?: string;
  candidate?: Conversation;
  warnings: string[];
  pictures: StoredImage[];
  token: string;
}
export function difference(old: Conversation, next: Conversation) {
  const prior = new Map(old.messages.map((m) => [m.id, m]));
  const incoming = new Set(next.messages.map((m) => m.id));
  const added = next.messages.filter((m) => !prior.has(m.id));
  const removed = old.messages.filter((m) => !incoming.has(m.id));
  const edited = next.messages.filter((m) => {
    const p = prior.get(m.id);
    return p && (p.content !== m.content || p.role !== m.role);
  });
  const append = old.messages.every((m, i) => {
    const n = next.messages[i];
    return n?.id === m.id && n.content === m.content && n.role === m.role;
  });
  return { added, removed, edited, append };
}

function markup(c: Conversation) {
  let links = 0,
    code = 0;
  for (const m of c.messages) {
    let fence = '';
    for (const line of m.content.split('\n')) {
      if (fence) {
        if (line.trim().startsWith(fence)) fence = '';
        continue;
      }
      const start = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (start) {
        code++;
        fence = start[1]!;
        continue;
      }
      links += line.match(/(?<!!)\[[^\]]*\]\(https?:\/\//gi)?.length ?? 0;
    }
  }
  return { links, code };
}

async function record(repo: Repository, c: Conversation, warnings: string[], at: number) {
  const urls = imageLinks(c.messages);
  const images = await repo.database.images.bulkGet(urls.map((url) => [c.id, url] as [string, string]));
  const receipt: Receipt = {
    ...markup(c),
    id: c.id,
    at,
    count: c.messages.length,
    via: c.capturedVia,
    local: images.filter(Boolean).length,
    total: urls.length,
    bytes: images.reduce((sum, p) => sum + (p?.size ?? 0), 0),
    warnings,
  };
  await repo.database.receipts.put(receipt);
  return receipt;
}

/** Compare inside the same write transaction, including concurrent tab saves. */
export async function receive(
  repo: Repository,
  input: Conversation[],
  opts: { warnings?: string[]; pictures?: StoredImage[]; at?: number; importing?: boolean; replaceIncoming?: boolean; appendNew?: boolean } = {},
) {
  const db = repo.database;
  const at = opts.at ?? Date.now();
  const warnings = opts.warnings ?? [];
  const result = { added: 0, updated: 0, unchanged: 0, review: 0, receipt: undefined as Receipt | undefined };
  for (let i = 0; i < input.length; i += 150) {
    const batch = input.slice(i, i + 150).map(validateConversation);
    await db.transaction('rw', [db.conversations, db.images, db.receipts, db.recovery, db.items, db.activity], async () => {
      const existing = await db.conversations.bulkGet(batch.map((c) => c.id));
      const prior = new Map(existing.filter((c) => !!c).map((c) => [c.id, c]));
      const safe: Conversation[] = [];
      const receipts: Receipt[] = [];
      for (const received of batch) {
        const before = prior.get(received.id);
        const c = before ? withSavedText(before, received) : received;
        const pictures = (opts.pictures ?? []).filter((p) => p.conversationId === c.id);
        if (before && input.length === 1 && opts.replaceIncoming && !opts.importing) {
          await db.recovery.delete(c.id);
          if (!sameContent(before, c)) {
            result.receipt = await replaceCopy(repo, c, pictures, warnings, at);
            prior.set(c.id, c);
            result.updated++;
            continue;
          }
        }
        const review = async (candidate: Conversation) => {
          const queued = await db.recovery.get(c.id);
          if (!queued || !queued.candidate || !sameContent(queued.candidate, candidate) || pictures.length > queued.pictures.length) {
            await db.recovery.put({
              id: c.id,
              token: crypto.randomUUID(),
              reason: 'review',
              at,
              title: c.title,
              url: c.url,
              candidate,
              warnings,
              pictures,
            });
          }
          result.review++;
        };
        const joined = before && opts.appendNew ? addNewMessages(before, c) : null;
        if (joined?.changed) await review(joined.changed);
        if (
          before &&
          !joined &&
          (!difference(before, c).append || (c.messages.length > before.messages.length && !shouldReplace(before, c)))
        ) {
          await review(c);
          continue;
        }
        const incoming = joined?.copy ?? c;
        const current = before && !shouldReplace(before, incoming) ? before : incoming;
        safe.push(current);
        prior.set(c.id, current);
        if (pictures.length) await repo.saveImages(c.id, pictures);
        const urls = imageLinks(current.messages);
        if (urls.length || !opts.importing) {
          result.receipt = await record(repo, current, warnings, at);
        } else
          receipts.push({
            ...markup(current),
            id: c.id,
            at,
            count: current.messages.length,
            via: current.capturedVia,
            local: 0,
            total: 0,
            bytes: 0,
            warnings,
          });
      }
      if (receipts.length) await db.receipts.bulkPut(receipts);
      if (safe.length) {
        const saved = await repo.save(safe, opts.importing ? 'import' : 'user');
        result.added += saved.added;
        result.updated += saved.updated;
        result.unchanged += saved.unchanged;
      }
    });
  }
  return result;
}

export function sourceKey(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port)
    throw Error('Use a secure conversation link from a supported site.');
  const manual = manualConversation(url);
  if (manual) return manual.provider + ':' + manual.sourceId;
  const match = /^\/(c|chat|share)\/([\w-]+)\/?$/.exec(url.pathname);
  if (match) {
    if (url.hostname === 'claude.ai' && match[1] === 'chat') return 'claude:' + match[2]!.toLowerCase();
    if (['chatgpt.com', 'chat.openai.com'].includes(url.hostname) && match[1] !== 'chat') return 'chatgpt:' + match[2];
  }
  const project = /^\/g\/[^/]+\/c\/([\w-]+)\/?$/.exec(url.pathname);
  if (project && url.hostname === 'chatgpt.com') return 'chatgpt:' + project[1];
  throw Error('Paste a saved conversation URL from a supported site.');
}

export async function recover(
  repo: Repository,
  { text, url, projectId, files = [] }: { text: string; url: string; projectId?: string; files?: File[] },
) {
  const db = repo.database;
  const token = crypto.randomUUID(),
    at = Date.now();
  const id = 'other:' + token;
  const key = url ? sourceKey(url) : undefined;
  const pictures: StoredImage[] = [];
  let size = 0;
  for (const file of files) {
    size += file.size;
    if (!file.size || file.size > IMAGE_LIMITS.perImage || size > IMAGE_LIMITS.perChat || files.length > IMAGE_LIMITS.count)
      throw Error('Use up to 200 files, 10 MB each and 30 MB in total.');
    if (/\.(txt|md|markdown)$/i.test(file.name)) text += '\n\n' + (await file.text());
    else if (isImageType(file.type)) {
      const url = 'https://local.yapshelf.invalid/' + crypto.randomUUID();
      pictures.push({
        conversationId: id,
        url,
        type: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
        size: file.size,
        savedAt: at,
      });
      text += '\n\n![' + file.name.replace(/[^\w. -]/g, '_') + '](' + url + ')';
    } else throw Error('Choose Markdown, plain text or a raster image.');
  }
  if (!text.trim() && !key) throw Error('Add some text, a file or a source link.');
  const title =
    text
      .trim()
      .split('\n')[0]
      ?.replace(/^#+\s*/, '')
      .slice(0, 100) ||
    key ||
    'Saved excerpt';
  const row: Recovery = { id, token, at, title, url: url || undefined, projectId, reason: 'manual', pictures: [], warnings: [] };
  await db.transaction('rw', db.tables, async () => {
    if (text.trim()) {
      const clip = validateConversation({
        id,
        provider: 'other',
        sourceId: token,
        kind: 'clip',
        capturedVia: 'selection',
        savedAt: at,
        schemaVersion: 1,
        title,
        url: row.url,
        messages: [{ id: token, role: 'excerpt', content: text }],
      });
      await repo.save([clip]);
      await repo.saveImages(id, pictures);
      if (projectId) await repo.assign(projectId, [id]);
      await record(repo, clip, ['Manual excerpt. The full chat has not been verified.'], at);
    } else if (key) {
      const previous = await db.recovery.get('pending:' + key);
      row.id = 'pending:' + key;
      row.projectId ??= previous?.projectId;
    }
    await db.recovery.put(row);
  });
}

export async function resolveRecovery(repo: Repository, row: Recovery, decision: 'dismiss' | 'apply', seen?: Conversation) {
  const db = repo.database;
  await db.transaction('rw', db.tables, async () => {
    const entry = await db.recovery.get(row.id);
    if (!entry || entry.token !== row.token) throw Error('This review changed. Reopen it.');
    if (decision === 'apply') {
      const id = entry.candidate?.id ?? sourceKey(entry.url ?? '');
      const before = await repo.get(id);
      if (!before || !seen || !sameContent(seen, before)) throw Error('The library changed. Review the latest copy first.');
      if (entry.candidate) {
        const c = validateConversation(entry.candidate);
        await replaceCopy(repo, c, entry.pictures, entry.warnings, Date.now());
      } else if (entry.projectId) await repo.assign(entry.projectId, [id]);
    }
    await db.recovery.delete(entry.id);
  });
}

async function replaceCopy(repo: Repository, c: Conversation, pictures: StoredImage[], warnings: string[], at: number) {
  const db = repo.database;
  const items = await db.items.where('conversationId').equals(c.id).toArray();
  await db.conversations.put(c);
  for (const item of items) {
    const updated = reanchorItem(item, c, at);
    if (updated) await db.items.put(updated);
  }
  await repo.saveImages(c.id, pictures);
  return record(repo, c, warnings, at);
}
