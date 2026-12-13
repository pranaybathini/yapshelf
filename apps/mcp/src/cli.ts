import { parseArgs } from 'node:util';
import { DEFAULT_MAX_LIBRARY_BYTES } from './library';
import { VERSION } from './version';

export interface CliOptions {
  library?: string;
  readOnly: boolean;
  maxLibraryBytes: number;
}

export type CliCommand = { kind: 'run'; options: CliOptions } | { kind: 'help' } | { kind: 'version' };

export const USAGE = `yapshelf-mcp ${VERSION}: the YapShelf MCP server (stdio)

Usage:
  yapshelf-mcp --library <folder> [--read-only] [--max-library-mb <n>]

Options:
  --library <folder>      The folder YapShelf syncs your library to
                          (YapShelf → Settings → Folder sync for AI apps (MCP)). Or set YAPSHELF_LIBRARY.
  --read-only             Only read; the save tools are not offered.
  --max-library-mb <n>    Refuse library files larger than this (default ${DEFAULT_MAX_LIBRARY_BYTES / (1024 * 1024)}).
  -h, --help              Show this help.
  -v, --version           Show the version.

The server speaks MCP over stdin/stdout and never opens a network port.`;

export class UsageError extends Error {
  override name = 'UsageError';
}

export function parseCli(argv: string[], env: NodeJS.ProcessEnv): CliCommand {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        library: { type: 'string', short: 'l' },
        'read-only': { type: 'boolean', default: false },
        'max-library-mb': { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  if (values.help) return { kind: 'help' };
  if (values.version) return { kind: 'version' };
  let maxLibraryBytes = DEFAULT_MAX_LIBRARY_BYTES;
  if (values['max-library-mb'] !== undefined) {
    const n = Number(values['max-library-mb']);
    if (!Number.isFinite(n) || n <= 0 || n > 4096) throw new UsageError('--max-library-mb must be a number of megabytes between 1 and 4096.');
    maxLibraryBytes = Math.round(n * 1024 * 1024);
  }
  const readOnlyEnv = env.YAPSHELF_READ_ONLY === '1' || env.YAPSHELF_READ_ONLY === 'true';
  return {
    kind: 'run',
    options: { library: values.library ?? env.YAPSHELF_LIBRARY, readOnly: Boolean(values['read-only']) || readOnlyEnv, maxLibraryBytes },
  };
}
