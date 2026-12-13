import { PageHeader, Panel } from '@yapshelf/ui';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import { FolderSyncPanel } from '../components/SyncStatus';
import { useBackend } from '../context';

const SITES = SUPPORTED_MATCHES.map((m) => m.replace(/^https:\/\//, '').replace(/\/\*$/, ''));
const SITE_NAMES: Record<string, string> = { 'chatgpt.com': 'ChatGPT', 'chat.openai.com': 'ChatGPT (older address)', 'claude.ai': 'Claude' };

export function ConnectionsView() {
  const backend = useBackend();
  return (
    <div className="ys-page ys-page--narrow">
      <PageHeader
        eyebrow="Connections"
        title="Connect your AI tools"
        description="Let AI clients on this computer read your library through MCP, and save chats from the sites you use."
      />
      <div className="ys-stack-lg">
        <Panel title="MCP for local AI clients">
          <div className="ys-stack">
            <p>
              The YapShelf MCP server runs on your computer and reads the library file that folder sync writes. It opens no network port. AI clients
              that support MCP (desktop chat apps, code editors) can then search your conversations, read project memory and decisions, and suggest
              new items, which wait in your review queue.
            </p>
            <ol className="ys-steps">
              <li>Turn on folder sync below and choose a folder.</li>
              <li>
                Add the server to your AI client’s MCP settings as a local (stdio) command:
                <pre className="ys-code-line">
                  <code>npx @yapshelf/mcp --library &lt;folder&gt;</code>
                </pre>
                <span className="ys-small ys-muted">The MCP server is not released yet; this command works once it is published.</span>
              </li>
              <li>Restart the AI client. It will list YapShelf’s tools.</li>
            </ol>
            <p className="ys-small ys-muted">
              Conversation text reaches the client marked as quoted material. AI clients cannot approve their own suggestions or change what you wrote.
            </p>
          </div>
        </Panel>
        <Panel title="Folder sync">
          {backend.capabilities.folderSync ? (
            <FolderSyncPanel />
          ) : (
            <p className="ys-muted">Folder sync is part of the YapShelf browser extension. Open the workspace from the extension to turn it on.</p>
          )}
        </Panel>
        <Panel title="Supported AI sites">
          <p>
            {backend.capabilities.captureTabs
              ? 'The extension can save conversations from these sites:'
              : 'The YapShelf extension saves conversations from these sites. You can also import their export files in Settings.'}
          </p>
          <ul className="ys-prose-list">
            {SITES.map((s) => (
              <li key={s}>
                {SITE_NAMES[s] ?? s} <span className="ys-muted">({s})</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
