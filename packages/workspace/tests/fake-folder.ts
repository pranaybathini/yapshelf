import { INBOX_FILE, LIBRARY_FILE, type LibraryFile } from '@yapshelf/core/inbox';
import type { SyncDirectoryHandle, SyncFileHandle, SyncPermission } from '../src/sync/folder';

export function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

/** An in-memory folder that behaves like a FileSystemDirectoryHandle. */
export class FakeDir implements SyncDirectoryHandle {
  readonly kind = 'directory' as const;
  files = new Map<string, string | Uint8Array>();
  folders = new Map<string, FakeDir>();
  writes: string[] = [];
  permission: SyncPermission = 'granted';
  grantOnRequest = true;
  supportsMove = true;
  failWrites = false;

  constructor(readonly name = 'yapshelf-folder') {}

  async queryPermission(): Promise<SyncPermission> {
    return this.permission;
  }

  async requestPermission(): Promise<SyncPermission> {
    if (this.grantOnRequest) this.permission = 'granted';
    return this.permission;
  }

  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FakeDir> {
    if (this.permission !== 'granted') throw domError('NotAllowedError');
    let folder = this.folders.get(name);
    if (!folder) {
      if (!options?.create) throw domError('NotFoundError');
      folder = new FakeDir(name);
      this.folders.set(name, folder);
    }
    return folder;
  }

  async *keys(): AsyncIterable<string> {
    yield* [...this.files.keys(), ...this.folders.keys()];
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<SyncFileHandle> {
    if (this.permission !== 'granted') throw domError('NotAllowedError');
    if (!this.files.has(name)) {
      if (!options?.create) throw domError('NotFoundError');
      this.files.set(name, '');
    }
    const files = this.files;
    const writes = this.writes;
    const failing = () => this.failWrites;
    let current = name;
    const handle: SyncFileHandle = {
      kind: 'file',
      get name() {
        return current;
      },
      async getFile() {
        const data = files.get(current);
        if (data === undefined) throw domError('NotFoundError');
        const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
        return { text: async () => new TextDecoder().decode(bytes), arrayBuffer: async () => new Uint8Array(bytes).buffer };
      },
      async createWritable() {
        let buffer: string | Uint8Array = '';
        return {
          write: async (data: string | Uint8Array<ArrayBuffer>) => {
            if (failing()) throw domError('QuotaExceededError');
            buffer = typeof data === 'string' ? `${buffer as string}${data}` : data;
          },
          close: async () => {
            files.set(current, buffer);
            writes.push(current);
          },
          abort: async () => {},
        };
      },
    };
    if (this.supportsMove) {
      handle.move = async (newName: string) => {
        files.set(newName, files.get(current) ?? '');
        files.delete(current);
        current = newName;
      };
    }
    return handle;
  }

  async removeEntry(name: string): Promise<void> {
    this.files.delete(name);
  }

  library(): LibraryFile {
    return JSON.parse(this.files.get(LIBRARY_FILE) as string) as LibraryFile;
  }

  inbox(entries: unknown[]): void {
    this.files.set(INBOX_FILE, JSON.stringify({ format: 'yapshelf-inbox', version: 1, entries }));
  }
}

/** What the browser hands over when someone picks a folder, with real `File`s in it. */
export function pickedFolder() {
  const files = new Map<string, File>();
  let version = 0;
  const dir = {
    async getFileHandle(name: string, options?: { create?: boolean }) {
      if (!files.has(name) && !options?.create) throw new DOMException('missing', 'NotFoundError');
      return {
        getFile: async () => files.get(name),
        createWritable: async () => ({
          async write(data: Uint8Array<ArrayBuffer>) {
            files.set(name, new File([data], name, { lastModified: ++version }));
          },
          async close() {},
          async abort() {},
        }),
      };
    },
  } as unknown as FileSystemDirectoryHandle;
  return { dir, files };
}
