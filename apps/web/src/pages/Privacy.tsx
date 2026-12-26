import { Route } from '../components/diagrams';
import { TextPage, type Heading } from '../components/Layout';
import { GITHUB } from '../site/config';

export const PRIVACY_UPDATED = '27 December 2026';

const HEADINGS: Heading[] = [
  { id: 'short', title: 'The short version' },
  { id: 'scope', title: 'What this policy covers' },
  { id: 'handles', title: 'What YapShelf handles' },
  { id: 'where', title: 'Where your data is stored' },
  { id: 'leaves', title: 'What leaves your device' },
  { id: 'sharing', title: 'Sharing and selling' },
  { id: 'website', title: 'This website' },
  { id: 'control', title: 'Your control' },
  { id: 'children', title: 'Children' },
  { id: 'changes', title: 'Changes to this policy' },
  { id: 'contact', title: 'Contact' },
];

export default function Privacy() {
  return (
    <TextPage title="Privacy policy" intro={<p>Last updated {PRIVACY_UPDATED}</p>} headings={HEADINGS}>
      <Route
        inside="On your computer"
        label="Where your data is"
        stops={[
          { name: 'Your browser', text: 'Keeps your library', then: 'if you want' },
          { name: 'A folder you choose', text: 'Keeps a copy', then: 'if you want' },
          { name: 'Your AI apps', text: 'Read the copy' },
        ]}
      />
      <h2 id="short">The short version</h2>
      <p>
        YapShelf stores your library in your browser. There is no YapShelf account, hosted sync service,
        analytics, telemetry or advertising. The developer receives no saved conversations. You control
        which chats to save, where to export files, which sites receive inserted prompts and which
        clients can read your library through MCP.
      </p>

      <h2 id="scope">What this policy covers</h2>
      <ul>
        <li>the YapShelf browser extension (formerly Threadkeep),</li>
        <li>the web workspace at /app on this site,</li>
        <li>the YapShelf MCP server that runs on your computer</li>
        <li>and this website.</li>
      </ul>

      <h2 id="handles">What YapShelf handles</h2>
      <ul>
        <li>
          <strong>Conversations you choose to save.</strong> When you click Save, press the shortcut or right-click “Save
          selection”, the extension reads that one conversation or selection from the page you have open on chatgpt.com,
          chat.openai.com, claude.ai, gemini.google.com, grok.com, chat.deepseek.com, www.perplexity.ai, copilot.microsoft.com or copilot.com. Pictures in saved ChatGPT and Claude chats are downloaded once, by the same page and with your
          own session, from chatgpt.com, claude.ai or images.openai.com and kept on your device with the chat. Nothing else is
          contacted, no referrer is sent and saved pictures can be included in copies you export. A picture that was not kept is shown as its
          description and is never loaded from its link. For pictures a ChatGPT answer took from the web, YapShelf asks for access to
          images.openai.com first and downloads them without cookies.
        </li>
        <li>
          <strong>Files you choose to import.</strong> When you import a ChatGPT or Claude data export or a YapShelf backup, the
          file is read in your browser.
        </li>
        <li>
          <strong>What you create.</strong> Projects, project memory and its revisions, highlights, notes, diagrams and other knowledge items
          and a short activity log of changes.
        </li>
        <li>
          <strong>Local preferences.</strong> The extension keeps the backup timestamp and preferences for highlighting,
          slash prompts, automatic filing and automatic saving in <code>chrome.storage.local</code>. The workspace keeps
          settings such as appearance, on-device model consent and the path you pasted of your backup folder in local storage and
          for a moment what you typed or drew right before you closed the tab.
        </li>
        <li>
          <strong>Prompts.</strong> Saved templates stay in the library. Inserting a prompt places the filled text in
          the site’s editor where that site can read it. YapShelf does not press Send.
        </li>
      </ul>
      <p>
        The extension does not read pages on any other site, does not read your cookies, passwords or login tokens. It never downloads your conversation history in bulk from ChatGPT or Claude; it reads only the
        conversation you have open. Optional automatic saving reads the chat that is visible on a supported site once a reply has finished and keeps the
        pictures that are not stored yet. On Gemini, Grok, DeepSeek, Perplexity and Copilot it covers the messages the page has loaded and keeps only pictures the
        page has already shown, without downloading anything.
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
              <td>Only pages on this site, in that browser. It cannot see the extension’s library and the extension cannot see it.</td>
            </tr>
            <tr>
              <th scope="row">Folder sync (optional)</th>
              <td>
                A file named <code>yapshelf-library.json</code>, your pictures and an inbox file, in a folder you choose on your disk. They stay
                there when you remove the extension.
              </td>
              <td>Anyone and any program with access to that folder on your computer.</td>
            </tr>
            <tr>
              <th scope="row">MCP server</th>
              <td>Reads the library file and writes what an AI app saves or changes to the inbox. The audit log records save attempts with times, tool names, outcomes and IDs, without message content.</td>
              <td>The AI clients you connect to it on your computer.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        If your browser syncs extension or site data or you copy your browser profile or the sync folder, that is controlled by your
        browser or your file system, not by YapShelf.
      </p>

      <h2 id="leaves">What leaves your device</h2>
      <p>The following actions can involve other apps, files and services.</p>
      <ul>
        <li>
          <strong>Saving on claude.ai.</strong> To save the conversation you have open, the extension asks claude.ai itself for that
          conversation, in the same way the page does, using the session you are already signed in with. That request goes to
          claude.ai, not to YapShelf.
        </li>
        <li>
          <strong>Export with images (zip).</strong> With optional permission, the extension can request pictures from
          chatgpt.com, claude.ai and images.openai.com for the ZIP. You can decline and still export plain Markdown.
        </li>
        <li>
          <strong>Exports and backups.</strong> Files you export or download are saved where you choose. What happens to them after
          that is up to you.
        </li>
        <li>
          <strong>AI clients through MCP.</strong> An AI client can send retrieved text to its model provider under that provider’s terms.
          Read-only mode disables save tools. The client can still retrieve and share your data.
        </li>
        <li>
          <strong>Suggested knowledge.</strong> Offline rules are the default. If enabled, an installed browser model can process chosen chats, recap excerpts or up to six matching passages locally. The preference and a random folder writer ID stay in local storage.
        </li>
        <li>
          <strong>Encrypted files.</strong> You can export a library or project brief and start daily backups or two-way updates for this session. Your folder service may copy encrypted files to another device. Browser data and the MCP mirror remain unencrypted. Stop updates on both sides before deleting data.
        </li>
      </ul>

      <h2 id="sharing">Sharing and selling</h2>
      <p>
        YapShelf does not sell, share or transfer your data. The developer receives nothing: there are no network requests to the
        developer from the extension, the web workspace or the MCP server.
      </p>
      <p>
        YapShelf’s use of information received from Google APIs adheres to the Chrome Web Store User Data Policy, including the
        Limited Use requirements.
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
        <li>Delete a single conversation, a project, an item or everything, at any time.</li>
        <li>Export everything as Markdown and a JSON backup.</li>
        <li>Turn off folder sync and delete the sync folder whenever you like.</li>
        <li>Removing the extension or clearing this site’s data in your browser, deletes what each one stored.</li>
      </ul>

      <h2 id="children">Children</h2>
      <p>YapShelf is not directed at children under 13.</p>

      <h2 id="changes">Changes to this policy</h2>
      <p>
        If this policy changes, the new version will be published at this address with a new date. A change that sends data off your
        device in a new way would require a new version of YapShelf and would be described here before it ships.
      </p>

      <h2 id="contact">Contact</h2>
      <p>
        Questions about this policy: open an issue on <a href={GITHUB.issues}>GitHub</a>. Please do not post your own conversation
        content in a public issue.
      </p>
    </TextPage>
  );
}
