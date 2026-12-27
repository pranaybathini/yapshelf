import { SITE } from '../../site/config';
import { DocsLayout } from '../../components/DocsLayout';
import { LibraryFlow } from '../../components/flows/LibraryFlow';

export default function GettingStarted() {
  return (
    <DocsLayout lede={<p>From nothing to a searchable library of your AI conversations in about five minutes.</p>}>
      <LibraryFlow />

      <h2 id="install">1. Install the extension</h2>
      <p>
        Add YapShelf from the <a href={SITE.chromeWebStoreUrl}>Chrome Web Store</a> and pin it from the puzzle-piece menu so its button is
        always in reach. If you only want to look around first, open the <a href="/app/">web workspace</a> and choose <strong>Load demo data</strong>.
      </p>

      <h2 id="save">2. Save a conversation</h2>
      <ol>
        <li>Open a chat on ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek or Copilot.</li>
        <li>Wait until the last reply has finished.</li>
        <li>
          Click the YapShelf button in the toolbar and choose <strong>Save</strong> or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+
          <kbd>S</kbd> (<kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Y</kbd> on a Mac).
        </li>
      </ol>
      <p>
        The popup tells you how many messages were saved. If something is wrong, for example a reply is still being written, nothing
        is saved and the popup says why. Saving the same chat again later adds what is new. Turn on automatic saving in the popup, under Chat preferences and chats are saved while you use them.
      </p>

      <h2 id="import">3. Import your history</h2>
      <p>Saving one chat at a time is fine for new conversations. For everything you already have, use the official exports:</p>
      <ul>
        <li>
          <strong>ChatGPT:</strong> Settings, then Data controls, then Export data. You get an email with a download link to a .zip.
        </li>
        <li>
          <strong>Claude:</strong> Settings, then Privacy, then Export data. You get an email with a download link to a .zip.
        </li>
      </ul>
      <p>
        Open the YapShelf library from the popup, choose Import and pick the .zip (or the conversations.json inside it). Menu names
        on those sites change from time to time; look for “export” in their settings if these steps do not match.
      </p>

      <h2 id="find">4. Find things again</h2>
      <p>
        Type in the library’s search box. YapShelf searches titles and the text of every message and shows a snippet around each
        match. Filter by the site a chat came from or by clips. The <a href="/docs/graph-and-words/">graph</a> shows which chats belong
        together, also when you do not remember the words.
      </p>

      <h2 id="organise">5. Add your own part</h2>
      <p>
        Create a project for each piece of work, add the relevant conversations and highlight the decisions and ideas worth keeping.
        See <a href="/docs/projects-and-highlights/">Projects and highlights</a>. For your own words there are{' '}
        <a href="/docs/notes-and-diagrams/">notes and diagrams</a>, linked to a chat or not.
      </p>

      <h2 id="backup">6. Keep a copy</h2>
      <p>
        Your library lives only in your browser. Removing the extension deletes it. Choose a folder in Settings, under{' '}
        <strong>Backup folder</strong> and YapShelf keeps a copy there that you can bring back; see{' '}
        <a href="/docs/backup-and-sync/">Backup and sync</a>.
      </p>

      <h2 id="connect">7. Let your AI read it</h2>
      <p>
        Point Claude, Codex, Cursor or another AI app at the same folder and ask what you already know. The{' '}
        <a href="/docs/mcp/">MCP guide</a> has one short list of steps per app.
      </p>
    </DocsLayout>
  );
}
