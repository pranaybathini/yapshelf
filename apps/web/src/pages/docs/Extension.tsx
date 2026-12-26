import { DocsLayout } from '../../components/DocsLayout';
import { SaveCheck } from '../../components/flows/SaveCheck';

export default function Extension() {
  return (
    <DocsLayout lede={<p>The extension is where YapShelf saves conversations. You save by hand, unless you turn on automatic saving.</p>}>
      <h2 id="sites">Supported sites</h2>
      <ul>
        <li>ChatGPT: chatgpt.com and chat.openai.com</li>
        <li>Claude: claude.ai</li>
        <li>Gemini, Grok, DeepSeek, Perplexity and Copilot: gemini.google.com, grok.com, chat.deepseek.com, www.perplexity.ai, copilot.microsoft.com and copilot.com</li>
      </ul>
      <p>
        Saving from the last five is newer. It takes the messages the page has loaded so scroll up in a long chat first and compare the
        result. On any other site the extension does nothing.
      </p>

      <h2 id="saving">Saving the open conversation</h2>
      <p>
        Click the toolbar button and choose Save or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. You can change the shortcut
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
      <p>It never reads cookies or tokens and never downloads your history in bulk.</p>

      <h3 id="automatic">Saving on its own</h3>
      <p>
        In the popup, open <strong>Chat preferences</strong> and tick <strong>Automatically save visible chats</strong>. A few seconds after a
        reply has finished, the chat you are looking at is saved with its pictures. New messages are added and messages you already have
        stay, also when the site shows them in other words later. Private windows are left out.
      </p>

      <h3 id="refused">When a save is refused</h3>
      <p>YapShelf would rather save nothing than save something incomplete.</p>
      <SaveCheck />
      <p>A save is refused when:</p>
      <ul>
        <li>a reply is still being written;</li>
        <li>a message comes out empty;</li>
        <li>no messages are found, for example on a page that is not a conversation.</li>
      </ul>
      <p>Wait for the reply to finish or reload the page and try again.</p>

      <h2 id="prompts">Saved prompts</h2>
      <p>
        Create templates under Prompts in the library, with blanks written as <code>{'{{name}}'}</code>. On a supported site, type{' '}
        <kbd>/</kbd> in an empty message box, pick a prompt, fill the blanks and choose Insert into chat. Nothing is sent for you.
        Some editors block insertion; you can then copy the prompt. To turn the shortcut off, open Chat preferences in the popup.
      </p>

      <h2 id="clips">Clips</h2>
      <p>
        Select a passage on a supported site, right-click and choose <strong>Save selection</strong>. The passage is saved as a clip,
        separate from the full conversation. Filter the library by Clips to see them.
      </p>

      <h2 id="import">Importing exports</h2>
      <p>
        From the library, choose Import and pick a ChatGPT or Claude export (.zip or conversations.json) or a YapShelf backup. The
        file is parsed in the background in your browser. Conversations that are already in your library are kept or updated,
        whichever copy is newer and entries that cannot be read are skipped and counted.
      </p>

      <h2 id="library">The library</h2>
      <p>
        The library page lists every saved conversation with search and filters and opens each one in a reader. From there you can
        copy or download a chat as Markdown, delete it or export everything. Beside it are your projects, notes, diagrams, the graph, knowledge
        and prompts. A short tour shows them the first time; <strong>Show me around</strong> in Settings starts it again.
      </p>

      <h2 id="permissions">Permissions</h2>
      <ul>
        <li>
          <strong>Content scripts on chatgpt.com, chat.openai.com, claude.ai, gemini.google.com, grok.com, chat.deepseek.com, www.perplexity.ai, copilot.microsoft.com and copilot.com</strong> read the open conversation for manual actions. The worker checks the opt-in before automatic saves.
        </li>
        <li>
          <strong>Context menus</strong>, to save a selection as a clip or a selection or message as a decision, idea, question or
          note.
        </li>
        <li>
          <strong>Storage</strong>, for your preferences and the time of your last backup.
        </li>
        <li>
          <strong>Optional access to chatgpt.com, claude.ai and images.openai.com</strong>, asked for only when you export a chat
          with its images. You can decline and still export Markdown.
        </li>
      </ul>
      <p>
        Extension pages run under a strict content security policy that allows no remote code and saved conversations are shown as
        text, never as HTML so their content cannot run code or load images.
      </p>

      <h2 id="remove">Removing the extension</h2>
      <p>
        Your browser deletes the library when you remove YapShelf. Choose a folder in Settings, under Backup folder, before you do. After a
        reinstall, <strong>Bring back my library</strong> takes everything from that folder. See{' '}
        <a href="/docs/backup-and-sync/#folder-sync">Backup and sync</a>.
      </p>
    </DocsLayout>
  );
}
