import { DocsLayout } from '../../components/DocsLayout';

export default function GettingStarted() {
  return (
    <DocsLayout lede={<p>From nothing to a searchable library of your AI conversations in about five minutes.</p>}>
      <h2 id="install">1. Install the extension</h2>
      <p>
        YapShelf is not on the Chrome Web Store yet. Follow the <a href="/install/">install guide</a> to build it and load it into
        Chrome. If you only want to look around first, open the <a href="/app/">web workspace</a> and choose “Try with demo data”.
      </p>

      <h2 id="save">2. Save a conversation</h2>
      <ol>
        <li>Open a conversation on chatgpt.com, chat.openai.com or claude.ai.</li>
        <li>Wait until the last reply has finished.</li>
        <li>
          Click the YapShelf button in the toolbar and choose <strong>Save</strong>, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+
          <kbd>S</kbd>.
        </li>
      </ol>
      <p>
        The popup tells you how many messages were saved. If something is wrong, for example a reply is still being written, nothing
        is saved and the popup says why. Saving the same chat again later updates it.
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
        Open the YapShelf library from the popup, choose Import, and pick the .zip (or the conversations.json inside it). Menu names
        on those sites change from time to time; look for “export” in their settings if these steps do not match.
      </p>

      <h2 id="find">4. Find things again</h2>
      <p>
        Type in the library’s search box. YapShelf searches titles and the text of every message and shows a snippet around each
        match. Filter by ChatGPT, Claude or clips.
      </p>

      <h2 id="organise">5. Organise (version 0.1.0)</h2>
      <p>
        Create a project for each piece of work, add the relevant conversations, and highlight the decisions and ideas worth keeping.
        See <a href="/docs/projects-and-highlights/">Projects and highlights</a>.
      </p>

      <h2 id="backup">6. Make a backup</h2>
      <p>
        Your library lives only in your browser. Removing the extension deletes it. Export a backup now and then; see{' '}
        <a href="/docs/backup-and-sync/">Backup and sync</a>.
      </p>
    </DocsLayout>
  );
}
