import { CodeBlock } from '../components/CodeBlock';
import { TextPage, type Heading } from '../components/Layout';
import { GITHUB, SITE } from '../site/config';

const HEADINGS: Heading[] = [
  { id: 'store', title: 'Add it to Chrome' },
  { id: 'first-save', title: 'Your first save' },
  { id: 'web', title: 'Or try it without installing' },
  { id: 'mcp', title: 'Connect your AI client' },
  { id: 'source', title: 'Install from source' },
];

export default function Install() {
  return (
    <TextPage
      title="Install YapShelf"
      intro={
        <p>
          YapShelf is a free extension for Chrome 120 or newer. Other browsers based on Chromium may work but are not tested.
        </p>
      }
      headings={HEADINGS}
    >
      <h2 id="store">Add it to Chrome</h2>
      <ol>
        <li>
          Open YapShelf in the <a href={SITE.chromeWebStoreUrl}>Chrome Web Store</a> and choose <strong>Add to Chrome</strong>.
        </li>
        <li>Pin YapShelf from the puzzle-piece menu so its button is always in reach.</li>
        <li>Reload the chat tabs you already have open.</li>
      </ol>
      <p>
        <a className="button button--primary button--large" href={SITE.chromeWebStoreUrl}>
          Add to Chrome
        </a>
      </p>

      <h2 id="first-save">Your first save</h2>
      <p>
        Open a chat on ChatGPT, Claude or another supported site, then click the YapShelf button and choose Save or press{' '}
        <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> (<kbd>⌘</kbd>
        <kbd>⇧</kbd>
        <kbd>Y</kbd> on a Mac). The <a href="/docs/getting-started/">getting started guide</a> covers importing
        your full history next.
      </p>

      <h2 id="web">Or try it without installing</h2>
      <p>
        The <a href="/app/">web workspace</a> runs in this browser with its own storage. Load sample chats to look around or open a
        ChatGPT or Claude export file. It is separate from the extension: it cannot save open chats and it cannot see the
        extension’s library.
      </p>

      <h2 id="mcp">Connect your AI client</h2>
      <p>
        To let Claude, Codex, Cursor or another AI app read your library, set up the <a href="/docs/mcp/">MCP server</a> after
        installing the extension.
      </p>

      <h2 id="source">Install from source</h2>
      <p>
        You only need this to change the code or to run a version that is not in the store yet. A copy you build has a library of its own,
        separate from the one of the store version.
      </p>
      <ol>
        <li>
          Install <strong>Node 22</strong> and <strong>pnpm 10</strong>.
        </li>
        <li>
          Get the code and build the extension:
          <CodeBlock
            label="Terminal"
            code={['git clone ' + GITHUB.repo + '.git', 'cd yapshelf', 'pnpm install', 'pnpm --filter @yapshelf/extension build'].join('\n')}
          />
        </li>
        <li>
          Open <code>chrome://extensions</code> in Chrome and turn on <strong>Developer mode</strong> (top right).
        </li>
        <li>
          Click <strong>Load unpacked</strong> and choose the folder <code>apps/extension/.output/chrome-mv3</code>.
        </li>
      </ol>
      <p>
        To update, pull the latest code, build again and click the reload arrow on YapShelf’s card in{' '}
        <code>chrome://extensions</code>. Your library is kept.
      </p>
    </TextPage>
  );
}
