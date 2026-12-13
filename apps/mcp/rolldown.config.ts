import { defineConfig } from 'rolldown';

/**
 * One ESM file for Node. @yapshelf/core ships TypeScript source inside the workspace, so it
 * is bundled in; published npm dependencies stay external and are installed with the package.
 */
export default defineConfig({
  input: 'src/index.ts',
  platform: 'node',
  external: (id) => /^node:/.test(id) || (!id.startsWith('.') && !id.startsWith('/') && !id.startsWith('@yapshelf/') && !/^[A-Za-z]:[\\/]/.test(id)),
  output: {
    file: 'dist/index.js',
    format: 'esm',
    sourcemap: true,
    banner: '#!/usr/bin/env node',
  },
});
