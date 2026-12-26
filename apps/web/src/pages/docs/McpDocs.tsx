import { DocsLayout } from '../../components/DocsLayout';
import { McpPlayer } from '../../components/flows/McpPlayer';
import { McpReference } from '../../components/McpReference';
import { McpSetup } from '../../components/McpSetup';

export default function McpDocs() {
  return (
    <DocsLayout
      lede={
        <p>
          Connect an AI client to your library. For what MCP is and why YapShelf’s server is local-only, read the{' '}
          <a href="/mcp/">MCP overview</a> first.
        </p>
      }
    >
      <McpPlayer />

      <h2 id="requirements">What you need</h2>
      <ul>
        <li>The YapShelf extension, with some conversations saved.</li>
        <li>An AI client that supports local MCP servers, such as Claude Desktop, Claude Code, Codex or Cursor.</li>
      </ul>

      <McpSetup />

      <McpReference />

      <h2 id="writes">Writes and the inbox</h2>
      <p>
        The server never edits <code>yapshelf-library.json</code>. Writes go to <code>yapshelf-inbox.json</code> next to it. The extension picks them up within a few seconds while your library is open. New knowledge and notes arrive as suggestions marked as coming from MCP. Links, tags, groups, stars, projects, prompts and diagrams are made right away and listed under Connections in YapShelf, each with an <strong>Undo</strong>. An AI client may only edit items that an AI client created and it can never delete or archive a chat.
      </p>

      <h2 id="build">Build it yourself</h2>
      <p>
        The connector is built from <code>apps/mcp</code> in the repository. Clone it, run <code>pnpm install</code>, then{' '}
        <code>pnpm --filter @yapshelf/mcp connector</code>. Both files are then in <code>apps/mcp/dist</code>.
      </p>

      <h2 id="troubleshooting">Troubleshooting</h2>
      <dl className="faq">
        <div>
          <dt>The client says the library file is missing</dt>
          <dd>
            Check that YapShelf shows a backup folder in Settings and that <code>--library</code> points at the same folder, which should
            contain <code>yapshelf-library.json</code>. Use an absolute path, in quotes if it has spaces.
          </dd>
        </div>
        <div>
          <dt>Answers are out of date</dt>
          <dd>
            The server reads the file the extension last wrote. After a browser restart, the browser forgets folder access until you
            click to grant it again in the extension; until then the file is not updated.
          </dd>
        </div>
        <div>
          <dt>Something an AI saved does not appear</dt>
          <dd>
            It appears when your library is open in the browser. A note or a decision is under suggestions, everything else is on the list on the Connections page. Entries that are invalid or that point at something deleted,
            are skipped.
          </dd>
        </div>
        <div>
          <dt>The client cannot start the server</dt>
          <dd>
            Check that <code>node --version</code> prints 20 or later in a terminal and that the path to <code>yapshelf-mcp.mjs</code> is
            absolute. Most clients show the server’s error output in their logs.
          </dd>
        </div>
      </dl>
    </DocsLayout>
  );
}
