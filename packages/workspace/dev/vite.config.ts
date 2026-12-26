import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { offlineExcalidraw } from '../vite/offline-excalidraw.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  plugins: [react(), offlineExcalidraw()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5174 },
});
