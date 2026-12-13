import { Callout } from '../../components/Callout';
import { DocsLayout } from '../../components/DocsLayout';

export default function BackupAndSync() {
  return (
    <DocsLayout lede={<p>Your library lives in one browser. Here is how to keep a copy, move it, and share it with local AI tools.</p>}>
      <h2 id="export">Export everything</h2>
      <p>
        Choose <strong>Export all</strong> in the library. You get one .zip named like <code>yapshelf-export-2026-12-13.zip</code>{' '}
        containing:
      </p>
      <ul>
        <li>
          a Markdown file per conversation, in folders <code>ChatGPT</code>, <code>Claude</code> and <code>Clips</code>, readable in
          any text editor or notes app;
        </li>
        <li>
          <code>yapshelf-backup.json</code>, a complete backup you can import again.
        </li>
      </ul>
      <p>You can also copy or download a single conversation as Markdown from the reader.</p>

      <h2 id="backup">What a backup contains</h2>
      <p>
        A YapShelf backup holds your conversations, projects and their conversation links, knowledge items (highlights included) and
        every project memory revision. The activity log is left out. It is plain JSON: keep it somewhere safe, because it contains
        your conversations in full.
      </p>

      <h2 id="restore">Restore or move to another browser</h2>
      <p>
        Import the backup (or the whole export .zip) the same way you import a ChatGPT or Claude export. Restoring merges rather than
        replaces: conversations, projects and items are matched by id, and the more recently updated copy wins. Links to things that
        are not in the library are skipped.
      </p>
      <p>Backups from Threadkeep, YapShelf’s earlier name, still import; they contain conversations only.</p>

      <h2 id="folder-sync">Folder sync for AI apps (MCP)</h2>
      <Callout title="In development">
        <p>Folder sync arrives with the MCP server in version 0.2.0.</p>
      </Callout>
      <p>
        Folder sync mirrors your library to a folder on your computer so the <a href="/docs/mcp/">MCP server</a> can read it. In the
        extension, turn on folder sync and pick a folder. The extension then keeps two files there:
      </p>
      <ul>
        <li>
          <code>yapshelf-library.json</code>, a full copy of your library, written by the extension;
        </li>
        <li>
          <code>yapshelf-inbox.json</code>, where the MCP server leaves things AI clients saved, for the extension to pick up as
          suggestions.
        </li>
      </ul>
      <p>
        It uses the browser’s own folder picker, so no extra extension permission is needed. After you restart the browser, it forgets
        the folder access until you click to grant it again. Disconnect at any time; the files stay where they are until you delete
        them.
      </p>
      <p>
        Folder sync is not a backup service and does not leave your computer, unless the folder you pick is itself synced by another
        service, such as a cloud drive. Choose a folder that only you can read.
      </p>

      <h2 id="web-workspace">The web workspace</h2>
      <p>
        The workspace at <a href="/app/">/app</a> keeps its own library in the browser you use it in. To move data between it and the
        extension, export a backup from one and import it into the other. In Chrome, Edge and other Chromium browsers it can also sync
        its own library to a folder for the MCP server, from Settings, the same way the extension does.
      </p>

      <h2 id="cloud">Cloud sync</h2>
      <p>
        There is no cloud sync. Optional sync between devices is on the roadmap; until then, backups are how you move a library.
      </p>
    </DocsLayout>
  );
}
