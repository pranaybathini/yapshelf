import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OWN_TEXTS = [
  [/^@excalidraw\/excalidraw$/, 'excalidraw.txt'],
  [/^@radix-ui\//, 'radix-ui.txt'],
];

function noticeFor(dir, name) {
  const files = readdirSync(dir).filter((file) => /^(licen[cs]e(-mit)?|copying|notice)(\.(md|txt))?$/i.test(file)).sort();
  if (files.some((file) => /^(licen[cs]e|copying)/i.test(file))) {
    return files.map((file) => readFileSync(join(dir, file), 'utf8').trim()).join('\n\n');
  }
  // Published without the license file of its repository, which is kept in `texts`.
  const own = OWN_TEXTS.find(([names]) => names.test(name));
  if (own) return readFileSync(join(fileURLToPath(new URL('texts', import.meta.url)), own[1]), 'utf8').trim();
  // Some packages only have the text in their README.
  const readme = files.length ? undefined : readdirSync(dir).find((file) => /^readme\.md$/i.test(file));
  const section = readme && readFileSync(join(dir, readme), 'utf8').match(/^#+ License\s*\n([\s\S]*?)(?=^#+ |(?![\s\S]))/m)?.[1].trim();
  if (section && /copyright \(c\)/i.test(section) && /permission is hereby granted/i.test(section)) return section;
  throw new Error('Missing license text for ' + name);
}

// pnpm lists optional packages for other systems too (fsevents is only for a Mac), but does not install them.
function madeForAnotherSystem(parent, name, dir) {
  if (existsSync(dir) || !parent.path || !existsSync(join(parent.path, 'package.json'))) return false;
  const { optionalDependencies = {} } = JSON.parse(readFileSync(join(parent.path, 'package.json'), 'utf8'));
  return name in optionalDependencies;
}

// A workspace-wide inventory may include packages that are external or tree-shaken.
export function renderNotices(projects) {
  const local = new Set(projects.map((project) => project.path));
  const seen = new Set();
  const notices = new Map();
  function visit(entry) {
    for (const [alias, dep] of Object.entries(entry.dependencies ?? {})) {
      if (madeForAnotherSystem(entry, alias, dep.path)) continue;
      if (!local.has(dep.path) && !seen.has(dep.path)) {
        seen.add(dep.path);
        const { name, version } = JSON.parse(readFileSync(join(dep.path, 'package.json'), 'utf8'));
        const text = noticeFor(dep.path, name);
        if (!text.trim()) throw new Error('Empty license for ' + name);
        const ids = notices.get(text) ?? new Set();
        ids.add(name + '@' + version);
        notices.set(text, ids);
      }
      // pnpm can expand the same dependency differently on different branches.
      visit(dep);
    }
  }
  projects.forEach(visit);
  if (!notices.size) throw new Error('Empty production dependency tree');
  const sections = [...notices].map(([text, ids]) => [...ids].sort().join('\n') + '\n\n' + text);
  return 'YapShelf workspace production dependencies\n\n' + sections.sort().join('\n\n' + '-'.repeat(72) + '\n\n') + '\n';
}

export function generateNotices(root) {
  const args = ['list', '-r', '--prod', '--depth', 'Infinity', '--json'];
  const cli = process.env.npm_execpath;
  const tree = execFileSync(cli ? process.execPath : 'pnpm', cli ? [cli, ...args] : args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
  const text = renderNotices(JSON.parse(tree));
  const dir = join(root, 'node_modules/.cache/yapshelf');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'THIRD-PARTY-NOTICES.txt');
  // Web and extension builds can run concurrently. Only expose a complete file.
  const temp = path + '.' + process.pid;
  writeFileSync(temp, text);
  renameSync(temp, path);
  return path;
}
