import { Callout } from '../../components/Callout';
import { DocsLayout } from '../../components/DocsLayout';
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
      <Callout title="In development">
        <p>The MCP server is part of version 0.1.0. Today it runs from source.</p>
      </Callout>

      <h2 id="requirements">What you need</h2>
      <ul>
        <li>The YapShelf extension, with some conversations saved.</li>
        <li>Node 22 on the computer where your AI client runs.</li>
        <li>An MCP client that supports stdio servers, such as Claude Desktop, Claude Code or Cursor.</li>
      </ul>

      <h2 id="build">Build the server from source</h2>
      <p>
        Clone the repository, run <code>pnpm install</code>, then build the server package. The script to run is{' '}
        <code>apps/mcp/dist/index.js</code>. Use its absolute path in the commands below.
      </p>

      <McpSetup />

      <McpReference />

      <h2 id="writes">Writes and the inbox</h2>
      <p>
        The server never edits <code>yapshelf-library.json</code>. Writes go to <code>yapshelf-inbox.json</code> next to it. The
        extension picks them up on its next sync: new knowledge and notes arrive as suggestions marked as coming from MCP, and an AI
        client may only edit items that an AI client created.
      </p>

      <h2 id="troubleshooting">Troubleshooting</h2>
      <dl className="faq">
        <div>
          <dt>The client says the library file is missing</dt>
          <dd>
            Check that folder sync is on in the extension and that <code>--library</code> points at the same folder, which should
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
            It appears after the extension’s next sync, as a suggestion. Entries that are invalid, or that point at something deleted,
            are skipped.
          </dd>
        </div>
        <div>
          <dt>The client cannot start the server</dt>
          <dd>
            Check that <code>node --version</code> prints 22 or later in a terminal, and that the path to <code>index.js</code> is
            absolute. Most clients show the server’s error output in their logs.
          </dd>
        </div>
      </dl>
    </DocsLayout>
  );
}
