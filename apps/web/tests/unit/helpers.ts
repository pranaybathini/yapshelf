import { Repository, YapShelfDB } from '@yapshelf/core/db';

let n = 0;
/** A fresh, isolated database in fake IndexedDB for each test. */
export function freshRepo(): Repository {
  n += 1;
  return new Repository(new YapShelfDB(`yapshelf-web-test-${n}-${Math.random().toString(36).slice(2)}`));
}
