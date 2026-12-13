import { Callout } from './Callout';
import { CodeBlock } from './CodeBlock';
import { MCP_CONFIG } from '../site/mcp-data';

/** Client configuration snippets, shared by the MCP page and the MCP guide. */
export function McpSetup({ level = 2 }: { level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  const H2 = level === 2 ? 'h3' : 'h4';
  return (
    <>
      <H id="setup">Connect a client</H>
      <ol>
        <li>
          In the YapShelf extension, turn on folder sync and choose a folder, for example <code>Documents/YapShelf</code>. The
          extension writes <code>yapshelf-library.json</code> there.
        </li>
        <li>Add the server to your AI client using one of the snippets below, with the path to that folder.</li>
        <li>Restart the client. It starts the server itself when it needs it.</li>
      </ol>

      <Callout tone="warn" title="Before the package is published">
        <p>
          The <code>npx -y @yapshelf/mcp</code> commands below work once the package is published to npm. Until then, build the
          server from source and run it with Node instead:
        </p>
        <CodeBlock label="From source" code={MCP_CONFIG.fromSource} />
        <p>
          In a JSON configuration, use <code>"command": "node"</code> with the script path as the first argument:
        </p>
        <CodeBlock label="claude_desktop_config.json (from source)" code={MCP_CONFIG.fromSourceDesktop} />
      </Callout>

      <H2 id="claude-desktop">Claude Desktop</H2>
      <p>
        Open Settings, then Developer, then Edit Config, and add YapShelf to <code>claude_desktop_config.json</code>:
      </p>
      <CodeBlock label="claude_desktop_config.json (after the package is published)" code={MCP_CONFIG.claudeDesktop} />

      <H2 id="claude-code">Claude Code</H2>
      <p>Run this in a terminal:</p>
      <CodeBlock label="Terminal (after the package is published)" code={MCP_CONFIG.claudeCode} />

      <H2 id="cursor">Cursor</H2>
      <p>
        Add YapShelf to <code>~/.cursor/mcp.json</code>, or to <code>.cursor/mcp.json</code> in a single project:
      </p>
      <CodeBlock label="mcp.json (after the package is published)" code={MCP_CONFIG.cursor} />

      <p>
        Other clients that support MCP over stdio work the same way: the command is <code>npx</code> (or <code>node</code> from
        source) and the arguments end with <code>--library</code> and your folder.
      </p>
    </>
  );
}
