import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderNotices } from '../../../../docs/licenses/notices.mjs';

describe('distribution notices', () => {
  it('includes transitive packages once, preserves NOTICE and excludes workspace paths', () => {
    const dep = { path: join(__dirname, '../../../../packages/core/node_modules/dexie') };
    const local = { path: __dirname, dependencies: { dexie: dep } };
    const text = renderNotices([{ path: 'root', dependencies: { local, dexie: dep } }, local]);
    expect(text.match(/^dexie@/gm)).toHaveLength(1);
    expect(text).toContain('Apache License');
    expect(text).toContain('David Fahlander');
    expect(text).not.toContain(__dirname);
  });

  it('finds the text of packages that publish it in another place', () => {
    const path = mkdtempSync(join(tmpdir(), 'ys-notice-'));
    const textOf = (name: string, file?: [string, string]) => {
      writeFileSync(join(path, 'package.json'), JSON.stringify({ name, version: '1' }));
      if (file) writeFileSync(join(path, file[0]), file[1]);
      const text = renderNotices([{ path: 'root', dependencies: { sample: { path } } }]);
      if (file) rmSync(join(path, file[0]));
      return text;
    };
    try {
      expect(textOf('@excalidraw/excalidraw')).toContain('Copyright (c) 2020 Excalidraw');
      expect(textOf('@radix-ui/react-slot')).toContain('WorkOS');
      expect(textOf('one', ['LICENSE-MIT', 'Copyright One'])).toContain('Copyright One');
      const readme = '# Two\n\n## License\n\nCopyright (c) Two\n\nPermission is hereby granted, free\n\n## More\n\nother';
      expect(textOf('two', ['README.md', readme])).toMatch(/Copyright \(c\) Two\n\nPermission is hereby granted, free\n$/);
      // A name of a license is not its text.
      expect(() => textOf('three', ['README.md', '## License\n\nMIT'])).toThrow('Missing license');
    } finally {
      rmSync(path, { recursive: true, force: true });
    }
  });

  it('leaves out an optional package made for another system and nothing else that is missing', () => {
    const path = mkdtempSync(join(tmpdir(), 'ys-notice-'));
    try {
      writeFileSync(join(path, 'package.json'), JSON.stringify({ name: 'sample', version: '1', optionalDependencies: { fsevents: '2' } }));
      writeFileSync(join(path, 'LICENSE'), 'Copyright Sample');
      const missing = { path: join(path, 'not-installed') };
      const withDep = (name: string) => [{ path: 'root', dependencies: { sample: { path, dependencies: { [name]: missing } } } }];
      const text = renderNotices(withDep('fsevents'));
      expect(text).toContain('Copyright Sample');
      expect(text).not.toContain('fsevents');
      expect(() => renderNotices(withDep('needed'))).toThrow('no such file');
    } finally {
      rmSync(path, { recursive: true, force: true });
    }
  });

  it('rejects an empty tree or missing license instead of silently skipping a dependency', () => {
    expect(() => renderNotices([])).toThrow('Empty production');
    const path = mkdtempSync(join(tmpdir(), 'ys-notice-'));
    try {
      writeFileSync(join(path, 'package.json'), JSON.stringify({ name: 'sample', version: '1' }));
      const projects = [{ path: 'root', dependencies: { sample: { path } } }];
      expect(() => renderNotices(projects)).toThrow('Missing license');
      writeFileSync(join(path, 'license.md'), ' ');
      expect(() => renderNotices(projects)).toThrow('Empty license');
    } finally {
      rmSync(path, { recursive: true, force: true });
    }
  });
});
