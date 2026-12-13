import { DocsLayout } from '../../components/DocsLayout';

export default function Extension() {
  return (
    <DocsLayout lede={<p>The extension is where YapShelf saves conversations. It runs only when you ask it to.</p>}>
      <h2 id="sites">Supported sites</h2>
      <ul>
        <li>ChatGPT: chatgpt.com and chat.openai.com</li>
        <li>Claude: claude.ai</li>
      </ul>
      <p>Gemini is planned but not supported yet. On any other site the extension does nothing.</p>

      <h2 id="saving">Saving the open conversation</h2>
      <p>
        Click the toolbar button and choose Save, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. You can change the shortcut
        at <code>chrome://extensions/shortcuts</code>.
      </p>
      <p>To read the conversation, the extension:</p>
      <ol>
        <li>
          on claude.ai, first asks claude.ai for the open conversation, the same request the page makes, with the session you are
          signed in with;
        </li>
        <li>otherwise reads the page, using stable attributes for message roles and ids.</li>
      </ol>
      <p>It never reads cookies or tokens, and never downloads your history in bulk.</p>

      <h3 id="refused">When a save is refused</h3>
      <p>YapShelf would rather save nothing than save something incomplete. A save is refused when:</p>
      <ul>
        <li>a reply is still being written;</li>
        <li>a message comes out empty;</li>
        <li>no messages are found, for example on a page that is not a conversation.</li>
      </ul>
      <p>Wait for the reply to finish, or reload the page, and try again.</p>

      <h2 id="clips">Clips</h2>
      <p>
        Select a passage on a supported site, right-click, and choose <strong>Save selection</strong>. The passage is saved as a clip,
        separate from the full conversation. Filter the library by Clips to see them.
      </p>

      <h2 id="import">Importing exports</h2>
      <p>
        From the library, choose Import and pick a ChatGPT or Claude export (.zip or conversations.json) or a YapShelf backup. The
        file is parsed in the background in your browser. Conversations that are already in your library are kept or updated,
        whichever copy is newer, and entries that cannot be read are skipped and counted.
      </p>

      <h2 id="library">The library</h2>
      <p>
        The library page lists every saved conversation with search and filters, and opens each one in a reader. From there you can
        copy or download a conversation as Markdown, delete it, or export everything. In version 0.2.0 it becomes the full workspace,
        with projects, highlights and knowledge.
      </p>

      <h2 id="permissions">Permissions</h2>
      <ul>
        <li>
          <strong>Content scripts on chatgpt.com, chat.openai.com and claude.ai</strong>, to read the conversation you ask it to save.
          They answer only the extension and cannot start a save themselves.
        </li>
        <li>
          <strong>Context menus</strong>, for “Save selection”.
        </li>
      </ul>
      <p>
        Extension pages run under a strict content security policy that allows no remote code, and saved conversations are shown as
        text, never as HTML, so their content cannot run code or load images.
      </p>

      <h2 id="remove">Removing the extension</h2>
      <p>
        Removing YapShelf deletes its library from your browser. <a href="/docs/backup-and-sync/">Export a backup</a> first if you
        want to keep it.
      </p>
    </DocsLayout>
  );
}
