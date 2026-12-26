import { Callout } from '../components/Callout';
import { CodeBlock } from '../components/CodeBlock';
import { TextPage, type Heading } from '../components/Layout';
import { GITHUB, SITE } from '../site/config';

const HEADINGS: Heading[] = [
  { id: 'source', title: 'Install from source' },
  { id: 'first-save', title: 'Your first save' },
  { id: 'web', title: 'Or try it without installing' },
  { id: 'mcp', title: 'Connect your AI client' },
];

export default function Install() {
  return (
    <TextPage
      title="Install YapShelf"
      intro={
        <p>
          The extension is built for Chrome. Other Chromium-based browsers that can load unpacked extensions may work but are not
          tested. For now you install it from source; it takes a few minutes.
        </p>
      }
      headings={HEADINGS}
    >
      {SITE.chromeWebStoreUrl ? (
        <p>
          <a className="button button--primary" href={SITE.chromeWebStoreUrl}>
            Add to Chrome from the Chrome Web Store
          </a>
        </p>
      ) : (
        <Callout title="Chrome Web Store listing coming soon">
          <p>YapShelf is not on the Chrome Web Store yet. Until it is, build and load it yourself as described below.</p>
        </Callout>
      )}

      <h2 id="source">Install from source</h2>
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
        <li>Pin YapShelf from the puzzle-piece menu so its button is always in reach.</li>
      </ol>
      <p>
        To update, pull the latest code, build again and click the reload arrow on YapShelf’s card in{' '}
        <code>chrome://extensions</code>. Your library is kept.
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
    </TextPage>
  );
}
