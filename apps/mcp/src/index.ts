import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { parseCli, USAGE, UsageError } from './cli';
import { FolderError, resolveLibraryFolder } from './paths';
import { createServer } from './server';
import { VERSION } from './version';

// stdout carries the protocol; everything for people goes to stderr.
const log = (message: string): void => console.error(`[yapshelf-mcp] ${message}`);

async function main(): Promise<number> {
  let command;
  try {
    command = parseCli(process.argv.slice(2), process.env);
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${USAGE}`);
      return 2;
    }
    throw error;
  }
  if (command.kind === 'help') {
    console.error(USAGE);
    return 0;
  }
  if (command.kind === 'version') {
    console.error(VERSION);
    return 0;
  }
  const folder = await resolveLibraryFolder(command.options.library);
  const { server, context } = createServer({ folder, readOnly: command.options.readOnly, maxLibraryBytes: command.options.maxLibraryBytes, log });
  // Load now so a missing or broken library is reported at start; the server still runs and says the same through its tools.
  try {
    await context.store.get();
  } catch (error) {
    if (!(error instanceof FolderError)) throw error;
    log(error.message);
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log(`Serving ${folder.dir}${command.options.readOnly ? ' (read-only)' : ''} over stdio.`);
  await new Promise<void>((resolve) => {
    server.server.onclose = () => resolve();
    process.stdin.on('end', () => resolve());
  });
  await server.close().catch(() => {});
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    log(error instanceof FolderError ? error.message : `Failed to start: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    process.exit(1);
  },
);
