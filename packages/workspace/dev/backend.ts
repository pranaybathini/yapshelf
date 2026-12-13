import { Repository, YapShelfDB } from '@yapshelf/core/db';
import type { WorkspaceBackend } from '../src/backend';

/** Browser backend for the playground. The library lives in the in-memory IndexedDB set up in main.tsx. */
export function playgroundBackend(): WorkspaceBackend {
  const repo = new Repository(new YapShelfDB('yapshelf-playground'));
  return {
    repo,
    platform: 'web',
    capabilities: { captureTabs: false, folderSync: false },
    openExternal: (url) => {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    download: (data, fileName, mime) => {
      const part: BlobPart = typeof data === 'string' ? data : new Uint8Array(data);
      const url = URL.createObjectURL(new Blob([part], { type: mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    copy: (text) => navigator.clipboard.writeText(text),
  };
}
