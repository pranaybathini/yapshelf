import { meaningIndex } from '@yapshelf/core/discovery';
import type { LibrarySnapshot } from '@yapshelf/core/snapshot';

type Message = { snapshot: LibrarySnapshot } | { query: string; provider: string; project: string; limit: number };
let search: ReturnType<typeof meaningIndex> | undefined;
self.onmessage = ({ data }: MessageEvent<Message>) => {
  if ('snapshot' in data) {
    search = meaningIndex(data.snapshot);
  } else if (search) {
    self.postMessage(search(data.query, data.provider, data.project, data.limit));
  }
};
