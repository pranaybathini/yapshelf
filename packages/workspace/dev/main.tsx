// Must come first: replaces IndexedDB with an in-memory copy before Dexie loads, so the
// playground never touches a real library and starts fresh on every reload.
import 'fake-indexeddb/auto';
import '@yapshelf/ui/fonts.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WorkspaceApp } from '../src/index';
import { playgroundBackend } from './backend';
import { seedDemo } from './demo-data';

const backend = playgroundBackend();
const root = createRoot(document.getElementById('root')!);

seedDemo(backend.repo)
  .catch((error: unknown) => console.error('Could not seed the demo library', error))
  .finally(() =>
    root.render(
      <StrictMode>
        <WorkspaceApp backend={backend} />
      </StrictMode>,
    ),
  );
