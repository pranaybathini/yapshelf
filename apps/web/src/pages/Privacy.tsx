import { Layout, PageIntro } from '../components/Layout';
import { FlowRow } from '../components/FlowRow';
import { GITHUB } from '../site/config';

export const PRIVACY_UPDATED = 'December 15, 2026';

export default function Privacy() {
  return (
    <Layout>
      <PageIntro eyebrow="Privacy policy" title="Privacy policy">
        <p>Last updated: {PRIVACY_UPDATED}</p>
      </PageIntro>

      <div className="container narrow prose">
        <FlowRow
          label="Where your data lives"
          nodes={[
            { icon: 'lock', kicker: 'Your device', name: 'Your library', desc: 'Kept in your browser. Nothing is uploaded.' },
            { icon: 'folder', kicker: 'Only if you choose', name: 'A folder you pick', desc: 'Folder sync writes a plain file there.' },
            { icon: 'server', kicker: 'Not part of YapShelf', name: 'A YapShelf server', desc: 'There is none: no account, no telemetry.', none: true },
          ]}
          links={['optional', '']}
        />
        <h2 id="short">The short version</h2>
        <p>
          YapShelf keeps your conversations on your own device. It does not send them, or anything else about you, to the developer or
          to anyone else. There is no account, no YapShelf server, no analytics, no telemetry and no advertising. Data leaves your
          device only when you take an action that sends it somewhere you chose: exporting a file, connecting an AI client through
          MCP, or choosing a folder for folder sync.
        </p>

        <h2 id="scope">What this policy covers</h2>
        <ul>
          <li>the YapShelf browser extension (formerly Threadkeep),</li>
          <li>the web workspace at /app on this site,</li>
          <li>the YapShelf MCP server that runs on your computer,</li>
          <li>and this website.</li>
        </ul>

        <h2 id="handles">What YapShelf handles</h2>
        <ul>
          <li>
            <strong>Conversations you choose to save.</strong> When you click Save, press the shortcut, or right-click “Save
            selection”, the extension reads that one conversation or selection from the page you have open on chatgpt.com,
            chat.openai.com or claude.ai. The pictures in that conversation are downloaded once, by the same page and with your
            own session, from chatgpt.com, claude.ai or images.openai.com, and kept on your device with the chat. Nothing else is
            contacted, no referrer is sent, and the pictures never leave your device. A picture that was not kept is shown as its
            description and is never loaded from its link.
          </li>
          <li>
            <strong>Files you choose to import.</strong> When you import a ChatGPT or Claude data export, or a YapShelf backup, the
            file is read in your browser.
          </li>
          <li>
            <strong>What you create.</strong> Projects, project memory and its revisions, highlights, notes and other knowledge items,
            and a short activity log of changes.
          </li>
        </ul>
        <p>
          The extension does not read pages on any other site, does not read your cookies, passwords or login tokens, and does not run
          on its own in the background. It never downloads your conversation history in bulk from ChatGPT or Claude; it reads only the
          conversation you have open, when you ask.
        </p>

        <h2 id="where">Where your data is stored</h2>
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Where each part of YapShelf keeps data</caption>
            <thead>
              <tr>
                <th scope="col">Part</th>
                <th scope="col">Where data is kept</th>
                <th scope="col">Who can read it</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Browser extension</th>
                <td>The extension’s IndexedDB database in your browser profile.</td>
                <td>Only the extension’s own pages. Removing the extension deletes it.</td>
              </tr>
              <tr>
                <th scope="row">Web workspace</th>
                <td>A separate IndexedDB database for this site, in the browser you use it in.</td>
                <td>Only pages on this site, in that browser. It cannot see the extension’s library, and the extension cannot see it.</td>
              </tr>
              <tr>
                <th scope="row">Folder sync (optional)</th>
                <td>
                  A file named <code>yapshelf-library.json</code>, and an inbox file, in a folder you choose on your disk.
                </td>
                <td>Anyone and any program with access to that folder on your computer.</td>
              </tr>
              <tr>
                <th scope="row">MCP server</th>
                <td>Nothing of its own. It reads the library file in your folder and writes suggestions to the inbox file there.</td>
                <td>The AI clients you connect to it on your computer.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          If your browser syncs extension or site data, or you copy your browser profile or the sync folder, that is controlled by your
          browser or your file system, not by YapShelf.
        </p>

        <h2 id="leaves">What leaves your device</h2>
        <p>By default, nothing. These are the only cases, and each one starts with something you do:</p>
        <ul>
          <li>
            <strong>Saving on claude.ai.</strong> To save the conversation you have open, the extension asks claude.ai itself for that
            conversation, in the same way the page does, using the session you are already signed in with. That request goes to
            claude.ai, not to YapShelf.
          </li>
          <li>
            <strong>Exports and backups.</strong> Files you export or download are saved where you choose. What happens to them after
            that is up to you.
          </li>
          <li>
            <strong>AI clients through MCP.</strong> If you connect an AI client to the MCP server, the client reads what the server
            returns and sends it to that client’s model provider as part of your chat, under that provider’s terms.
          </li>
          <li>
            <strong>Suggested knowledge.</strong> Suggestions come from built-in rules that run offline, on your device. Extraction
            with an AI provider is not available yet; when it is, it will be off until you set up a provider with your own key, and
            only the conversations you choose will be sent to it.
          </li>
        </ul>

        <h2 id="sharing">Sharing and selling</h2>
        <p>
          YapShelf does not sell, share or transfer your data. The developer receives nothing: there are no network requests to the
          developer from the extension, the web workspace or the MCP server.
        </p>

        <h2 id="website">This website</h2>
        <p>
          This site sets no cookies and runs no analytics. Every script, style sheet, font and image is served from this site; it loads
          nothing from other servers. The theme you pick is remembered in your browser’s local storage and never sent anywhere. The
          host that serves these pages may keep standard access logs, such as IP addresses and the pages requested, as any web server
          does; YapShelf adds no tracking of its own.
        </p>

        <h2 id="control">Your control</h2>
        <ul>
          <li>Delete a single conversation, a project, an item, or everything, at any time.</li>
          <li>Export everything as Markdown and a JSON backup.</li>
          <li>Turn off folder sync and delete the sync folder whenever you like.</li>
          <li>Removing the extension, or clearing this site’s data in your browser, deletes what each one stored.</li>
        </ul>

        <h2 id="children">Children</h2>
        <p>YapShelf is not directed at children under 13.</p>

        <h2 id="changes">Changes to this policy</h2>
        <p>
          If this policy changes, the new version will be published at this address with a new date. A change that sends data off your
          device, such as optional sync, would require a new version of YapShelf and would be described here before it ships.
        </p>

        <h2 id="contact">Contact</h2>
        <p>
          Questions about this policy: open an issue on <a href={GITHUB.issues}>GitHub</a>. Please do not post your own conversation
          content in a public issue.
        </p>
      </div>
    </Layout>
  );
}
