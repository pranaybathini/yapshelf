import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@yapshelf/ui/fonts.css';
import { WorkspaceApp } from '@yapshelf/workspace';
import { translateLegacyHash } from '../../ui/library-routes';
import { createExtensionBackend } from '../../workspace-backend';

/*
 * The library page hosts the shared workspace on the extension's own database. It imports
 * nothing that reads or changes chat sites; capture happens in the content script and the
 * background worker.
 */

/** Rewrites an address from the old library (bookmarks, open tabs) to the workspace's. */
function upgradeLegacyHash(): void {
  const next = translateLegacyHash(location.hash);
  if (next) history.replaceState(null, '', `${location.pathname}${location.search}${next}`);
}

upgradeLegacyHash();
// Registered before the workspace's router, so it sees the upgraded address.
window.addEventListener('hashchange', upgradeLegacyHash);

const backend = createExtensionBackend();
// Keeps a connected MCP folder in step while the library is open. Never prompts.
backend.folderSync?.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WorkspaceApp backend={backend} />
  </StrictMode>,
);
