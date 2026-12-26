import { generateNotices } from './notices.mjs';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

export function licenseAssets(root) {
  const fonts = resolve(root, 'packages/ui/node_modules/@fontsource-variable');
  const ui = JSON.parse(readFileSync(resolve(root, 'packages/ui/package.json'), 'utf8'));
  const names = Object.keys(ui.dependencies)
    .filter((name) => name.startsWith('@fontsource-variable/'))
    .map((name) => name.split('/')[1]);
  return [
    ['THIRD-PARTY-NOTICES.txt', generateNotices(root)],
    ['COPYING.txt', 'LICENSE'],
    ['third-party.md', 'docs/licenses/third-party.md'],
    ['drawing-fonts.txt', 'docs/licenses/drawing-fonts.txt'],
    ['dexie-NOTICE.txt', 'packages/core/node_modules/dexie/NOTICE'],
    ['dexie-LICENSE.txt', 'packages/core/node_modules/dexie/LICENSE'],
    ...names.map((name) => [name + '-OFL.txt', resolve(fonts, name, 'LICENSE')]),
  ].map(([name, path]) => ({ relativeDest: 'licenses/' + name, absoluteSrc: resolve(root, path) }));
}
