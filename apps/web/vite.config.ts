import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { offlineExcalidraw } from '@yapshelf/workspace/vite';

// The client build. scripts/build.mjs also runs an SSR build of src/entry-server.tsx and
// prerenders every page to static HTML; see that file.
export default defineConfig({
  plugins: [react(), offlineExcalidraw()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Fonts must be files, never inlined data: URLs, so the CSP can stay strict.
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  worker: { format: 'es' },
});
