import { DocsLayout } from '../../components/DocsLayout';
import { StaysHere } from '../../components/flows/StaysHere';

export default function BackupAndSync() {
  return (
    <DocsLayout lede={<p>Your library lives in one browser. Here is how to keep a copy, move it and share it with local AI tools.</p>}>
      <StaysHere />

      <h2 id="export">Export everything</h2>
      <p>
        In Settings, choose <strong>Export everything (.zip with Markdown)</strong>. You get one .zip named like <code>yapshelf-export-2026-12-13.zip</code>{' '}
        containing:
      </p>
      <ul>
        <li>
          a Markdown file per conversation, in a folder for each source (such as <code>ChatGPT</code> or <code>Claude</code>) and one
          for <code>Clips</code>, readable in any text editor or notes app;
        </li>
        <li>
          <code>yapshelf-backup.json</code>, a complete backup you can import again;
        </li>
        <li>
          <code>yapshelf-pictures</code>, the pictures of your chats, which come back with the import.
        </li>
      </ul>
      <p>You can also copy or download a single conversation as Markdown from the reader.</p>

      <h2 id="backup">What a backup contains</h2>
      <p>
        A YapShelf backup holds your chats, notes, diagrams, projects, highlights and other knowledge, prompts, the links and groups you made
        and every version of each project’s memory. The activity log is left out. It is plain JSON: keep it somewhere safe, because it
        contains your chats in full.
      </p>

      <h2 id="restore">Restore or move to another browser</h2>
      <p>
        Import the backup (or the whole export .zip) the same way you import a ChatGPT or Claude export. Restoring merges rather than
        replaces: conversations, projects and items are matched by id and the more recently updated copy wins. Links to things that
        are not in the library are skipped.
      </p>
      <p>Backups from Threadkeep, YapShelf’s earlier name, still import; they contain conversations only.</p>

      <h2 id="folder-sync">Backup folder: a copy that outlives the extension</h2>
      <p>
        Your browser deletes everything an extension stored when you remove it. A backup folder keeps a copy of your library in a folder on
        your computer, outside the browser. In Settings, open <strong>Backup folder</strong> and choose a folder. YapShelf keeps these there:
      </p>
      <ul>
        <li>
          <code>yapshelf-library.json</code>, with your chats, notes, diagrams, projects, highlights, prompts and everything else;
        </li>
        <li>
          <code>yapshelf-pictures</code>, a folder with the pictures of your chats;
        </li>
        <li>
          <code>yapshelf-inbox.json</code>, where the <a href="/docs/mcp/">MCP server</a> leaves what AI apps save or change, until YapShelf picks it up.
        </li>
      </ul>
      <p>
        After a reinstall, open the library, choose <strong>Bring back my library</strong> and pick the same folder. What is in the folder
        is added to the library before anything is written so an empty library never replaces your copy. Settings such as the theme and
        automatic saving start fresh. Updating YapShelf needs none of this: an update keeps your library.
      </p>
      <p>
        The copy is updated after every change while the library is open and after a save when it is closed, as long as the browser allows
        the folder. After you restart the browser it may ask again; Home tells you when the copy has stopped updating. Choose “Allow on
        every visit” if your browser offers it.
      </p>
      <p>
        The copy is not encrypted and does not leave your computer, unless the folder you pick is itself synced by another service, such as
        a cloud drive. Choose a folder that only you can read. Disconnect at any time; the files stay until you delete them. Clearing your
        library in Settings disconnects the folder and leaves the copy as it is.
      </p>

      <h2 id="web-workspace">The web workspace</h2>
      <p>
        The workspace at <a href="/app/">/app</a> keeps its own library in the browser you use it in. To move data between it and the
        extension, export a backup from one and import it into the other. In Chrome, Edge and other Chromium browsers it can also sync
        its own library to a folder for the MCP server, from Settings, the same way the extension does.
      </p>

      <h2 id="encrypted">Encrypted copies</h2>
      <p>
        A normal backup is plain text. <strong>Encrypted copies</strong> in Settings locks a copy with a passphrase first. Choose one you will
        remember: without it, nobody can open the copy and YapShelf cannot get it back for you. The library in your browser and the copy in
        your backup folder stay as they are.
      </p>
      <h3 id="encrypted-file">One file</h3>
      <p>
        Choose what to put in it, your whole library or only the brief of one project and <strong>Download encrypted file</strong>.{' '}
        <strong>Open an encrypted file</strong> brings it back, with the same passphrase.
      </p>
      <h3 id="encrypted-folder">A folder, kept up to date</h3>
      <ul>
        <li>
          <strong>A backup every day</strong> saves an encrypted copy when you start it and once a day while YapShelf is open.
        </li>
        <li>
          <strong>Share with another computer</strong> keeps two libraries in step through a folder that your own cloud drive already syncs. On
          both computers, use the same folder and the same passphrase and say which one is the first and which the second.
        </li>
      </ul>
      <p>
        Use a folder of its own for this, not your backup folder. Sharing works while YapShelf is open on both computers, with updates about
        once a minute and you start it again after you restart the browser. Pictures are not included. Deletions are not passed on so
        something you delete on one computer can come back from the other. To remove something private, stop sharing on both first.
      </p>
    </DocsLayout>
  );
}
