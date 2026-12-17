import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { safeFileName, conversationToMarkdown } from './markdown';
import { imageLinks, isImageType } from './images';
import type { Repository } from './db';
import type { LibraryView } from './snapshot';
import { currentDecisions } from './knowledge/decisions';

const MAX = 128 * 1024 * 1024;
const limit = 'This handoff exceeds 128 MB. Export a smaller project.';
async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function handoff(repo: Repository, view: LibraryView, projectId: string) {
  const project = view.snapshot.projects.find((p) => p.id === projectId);
  if (!project) throw Error('Project no longer exists.');
  const items = view.itemsFor(projectId).filter((i) => i.review === 'approved' && !i.supersededBy);
  const chats = new Map(view.snapshot.conversations.map((c) => [c.id, c]));
  const files: Record<string, Uint8Array> = {};
  const paths = new Map<string, string>();
  const inventory: string[] = [];
  let stored = 0,
    missing = 0,
    total = 0;
  function add(path: string, data: string | Uint8Array) {
    const bytes = typeof data === 'string' ? strToU8(data) : data;
    total += bytes.length;
    if (total > MAX) throw Error(limit);
    files[path] = bytes;
  }
  for (const id of view.conversationIdsFor(projectId)) {
    const chat = chats.get(id);
    if (!chat) continue;
    const index = paths.size + 1;
    const path = 'chats/' + index + '.md';
    paths.set(id, path);
    let markdown = conversationToMarkdown(chat);
    for (const url of imageLinks(chat.messages)) {
      const image = await repo.getImage(id, url);
      if (image && image.bytes.length && isImageType(image.type)) {
        const name = 'media/' + ++stored + '.' + image.type.split(';')[0]!.split('/')[1]!.toLowerCase();
        add(name, image.bytes);
        markdown = markdown.replaceAll('](' + url + ')', '](../' + name + ')');
        inventory.push(`- [Chat ${index}](${path}) · [Image ${stored}](${name}) · ${image.bytes.length} bytes`);
      } else {
        missing++;
        inventory.push(`- [Chat ${index}](${path}) · Image unavailable offline`);
        markdown = markdown.replaceAll('](' + url + ')', '](unavailable)');
      }
    }
    add(path, markdown);
  }
  const lines = ['# ' + project.name, project.memory || ''];
  function section(title: string, rows: typeof items) {
    lines.push('## ' + title);
    if (!rows.length) lines.push('None recorded.');
    for (const item of rows) {
      const source = paths.get(item.conversationId ?? '');
      lines.push('- ' + item.content + (source ? ' · [Source](' + source + ')' : ''));
      if (item.anchor?.quote && item.anchor.quote !== item.content) lines.push('> ' + item.anchor.quote.replaceAll('\n', '\n> '));
    }
  }
  section(
    'Current decisions',
    currentDecisions(view, projectId)
      .filter((d) => d.item.review === 'approved')
      .map((d) => d.item),
  );
  section(
    'Open questions and tasks',
    items.filter((i) => ['question', 'task'].includes(i.type) && i.status === 'open'),
  );
  section(
    'Supporting notes and quotes',
    items.filter((i) => !['question', 'task', 'decision'].includes(i.type)),
  );
  lines.push('## Local transcripts');
  for (const [id, path] of paths) lines.push('- [' + chats.get(id)!.title.replace(/[[\]\n]/g, ' ') + '](' + path + ')');
  lines.push('## Media', `${stored} saved · ${missing} unavailable`, ...inventory);
  add('Handoff.md', lines.join('\n\n'));
  const hashes: Record<string, string> = {};
  for (const [path, bytes] of Object.entries(files)) hashes[path] = await digest(bytes);
  add('checksums.json', JSON.stringify(hashes));
  return { bytes: zipSync(files, { level: 0 }), name: safeFileName(project.name) + '-handoff.zip', stored, missing };
}

/** Verify locally, without extracting paths or rendering supplied Markdown. */
export async function verifyHandoff(bytes: Uint8Array) {
  let size = 0;
  const names = new Set<string>();
  const files = unzipSync(bytes, {
    filter: (f) => {
      size += f.originalSize;
      if (
        size > MAX ||
        f.compression !== 0 ||
        names.has(f.name) ||
        !/^(Handoff\.md|checksums\.json|chats\/\d+\.md|media\/\d+\.(png|jpeg|webp|gif|avif))$/.test(f.name)
      )
        throw Error('Invalid handoff contents.');
      names.add(f.name);
      return true;
    },
  });
  if (!files['checksums.json'] || !files['Handoff.md']) throw Error('Choose a YapShelf handoff ZIP.');
  const hashes = JSON.parse(strFromU8(files['checksums.json'])) as Record<string, string>;
  if (!hashes || Object.keys(hashes).length !== names.size - 1) throw Error('Missing or extra files.');
  for (const path of names)
    if (path !== 'checksums.json' && hashes[path] !== (await digest(files[path]!)))
      throw Error('File changed or damaged: ' + path);
  return names.size - 1;
}
