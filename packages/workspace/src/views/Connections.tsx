import { Button, PageHeader, Panel } from '@yapshelf/ui';
import { SUPPORTED_MATCHES } from '@yapshelf/core/hosts';
import { AiChanges } from '../components/AiChanges';
import { FolderSyncPanel, useFolderSync } from '../components/SyncStatus';
import { cleanPath, quoted, useFolderPath } from '../data/folder-path';
import { Copy } from 'lucide-react';
import { useActions, useBackend } from '../context';

const SITES = SUPPORTED_MATCHES.map((m) => m.replace(/^https:\/\//, '').replace(/\/\*$/, ''));
const SITE_NAMES: Record<string, string> = { 'chatgpt.com': 'ChatGPT', 'chat.openai.com': 'ChatGPT (older address)', 'claude.ai': 'Claude', 'gemini.google.com': 'Gemini',
  'grok.com': 'Grok', 'chat.deepseek.com': 'DeepSeek',
  'www.perplexity.ai': 'Perplexity', 'copilot.microsoft.com': 'Copilot', 'copilot.com': 'Copilot (newer address)' };

function Command({ name, children }: { name: string; children: string }) {
  const actions = useActions();
  return (
    <div className="ys-command">
      <pre className="ys-code-line">
        <code>{children}</code>
      </pre>
      <Button size="sm" icon={<Copy />} aria-label={`Copy the ${name} command`} onClick={() => void actions.copyText(children, 'Command copied').catch(() => undefined)}>
        Copy
      </Button>
    </div>
  );
}

/** Where the connector is, with the steps for every AI app. */
const CONNECTOR_PAGE = 'https://yapshelf.pranaybathini.com/docs/mcp/';

/** Claude Code and Codex take the same command. */
function addTo(client: 'claude' | 'codex', folder = '/full/path/to/your folder'): string {
  const between = folder.includes('\\') ? '\\' : '/';
  return `${client} mcp add yapshelf -- node ${quoted(`${folder}${between}yapshelf-mcp.mjs`)} --library ${quoted(folder)}`;
}

export function ConnectionsView() {
  const backend = useBackend();
  const { status } = useFolderSync();
  const folder = cleanPath(useFolderPath(status?.folderName));
  return (
    <div className="ys-page ys-page--narrow">
      <PageHeader
        eyebrow="Connections"
        title="Connect your AI tools"
        description="Let AI apps on this computer read your library and see which sites chats are saved from."
      />
      <div className="ys-stack-lg">
        <Panel title="Your library in your AI apps (MCP)">
          <div className="ys-stack">
            <p>
              Ask Claude, Codex or another AI app on this computer about your own chats: “What did I talk about last week?”, “What did we decide about
              the database?”. It can search your chats, notes, decisions and projects and tidy up for you: “Link these two”, “Tag everything about the
              kitchen”, “Draw how this works”.
            </p>
            <ol className="ys-steps">
              <li>Choose a backup folder below. That is what the app reads. Paste its full path to have it in the commands.</li>
              <li>
                Download the connector and keep it in that folder.
                <div className="ys-button-row">
                  <a className="ys-button ys-button--secondary ys-button--sm" href={CONNECTOR_PAGE} target="_blank" rel="noreferrer">
                    Get the connector
                  </a>
                </div>
              </li>
              <li>
                In Claude Desktop, open <code>yapshelf.mcpb</code> and choose your folder. In Claude Code, run:
                <Command name="Claude Code">{addTo('claude', folder)}</Command>
                In Codex:
                <Command name="Codex">{addTo('codex', folder)}</Command>
                In Cursor and others, add a local (stdio) server with <code>node</code> as the command and the rest as its arguments. These need Node.js 20
                or newer.
              </li>
              <li>Restart the app. It will list YapShelf’s tools.</li>
            </ol>
            <p className="ys-small ys-muted">
              The connector opens no network port. What it finds goes to the AI app you ask, marked as quoted material. AI apps cannot delete or archive anything, approve their own suggestions or change your words.
            </p>
          </div>
        </Panel>
        <Panel title="Backup folder">
          <FolderSyncPanel />
        </Panel>
        <AiChanges />
        <Panel title="Supported AI sites">
          <p>
            {backend.capabilities.captureTabs
              ? 'The extension saves chats from these sites, also by itself if you turn that on. ChatGPT and Claude are saved whole. On the others it saves the messages the page has loaded so check long chats.'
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
