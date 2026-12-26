/** Writes `yapshelf-mcp.mjs`, one file that needs only Node, and `yapshelf.mcpb`, which AI apps install with a click. */
export function buildConnector(folder: string): Promise<{ name: string; bytes: number }[]>;
