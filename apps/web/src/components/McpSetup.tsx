import { useState, useSyncExternalStore } from 'react';
import { Choice } from './flows/Choice';
import { CodeBlock } from './CodeBlock';
import { CONNECTOR, MCP_CONFIG } from '../site/mcp-data';

const CLIENTS = [
  { id: 'claude-desktop', name: 'Claude Desktop' },
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'codex', name: 'Codex' },
  { id: 'other', name: 'Cursor and others' },
] as const;
type Client = (typeof CLIENTS)[number]['id'];

const onHash = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
};

/** Client configuration snippets, shared by the MCP page and the MCP guide. */
export function McpSetup({ level = 2 }: { level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  const H2 = level === 2 ? 'h3' : 'h4';
  // Every client is in the page itself. Only one is shown once there is a way to pick another.
  const [picked, setPicked] = useState<Client>();
  const linked = useSyncExternalStore<Client | undefined>(
    onHash,
    () => (window.location.hash === '#connector' ? 'claude-code' : 'claude-desktop'),
    () => undefined,
  );
  const client = linked && (picked ?? linked);
  const without = (...ids: Client[]) => client !== undefined && !ids.includes(client);
  return (
    <>
      <H id="setup">Connect a client</H>
      <p>
        In YapShelf, open Settings, then <strong>Backup folder</strong> and choose a folder, for example <code>Documents/YapShelf</code>. YapShelf keeps{' '}
        <code>yapshelf-library.json</code> there and your AI client reads that file.
      </p>

      <Choice label="Which AI app" options={CLIENTS} value={client} onChange={setPicked} />

      <div className="client" hidden={without('claude-desktop')}>
        <H2 id="claude-desktop">Claude Desktop</H2>
        <p>
          Download the connector and open it. Claude Desktop shows what it can do and asks for your folder. You need nothing else.
        </p>
        <div className="cta-row">
          <a className="button button--primary" href={CONNECTOR.bundle} download>
            Download yapshelf.mcpb
          </a>
        </div>
      </div>

      <div className="client" hidden={without('claude-code', 'codex', 'other')}>
        <H2 id="connector">Claude Code, Codex, Cursor and others</H2>
        <p>
          Download the connector and keep it in your backup folder. It is one file and needs Node.js 20 or newer. The Connections page in YapShelf has the
          commands below with your own folder in them.
        </p>
        <div className="cta-row">
          <a className="button" href={CONNECTOR.script} download>
            Download yapshelf-mcp.mjs
          </a>
        </div>
        <div hidden={without('claude-code')}>
          <p>Claude Code, in a terminal:</p>
          <CodeBlock label="Terminal" code={MCP_CONFIG.claudeCode} />
        </div>
        <div hidden={without('codex')}>
          <p>Codex, in a terminal:</p>
          <CodeBlock label="Terminal" code={MCP_CONFIG.codex} />
        </div>
        <div hidden={without('other')}>
          <p>
            Cursor, in <code>~/.cursor/mcp.json</code> or in <code>.cursor/mcp.json</code> of one project. Other clients take the same command and arguments:
          </p>
          <CodeBlock label="mcp.json" code={MCP_CONFIG.json} />
        </div>
        <p>
          Add <code>--read-only</code> at the end for a connector that can only read. Restart the client. It starts the connector itself when
          it needs it.
        </p>
      </div>
    </>
  );
}
