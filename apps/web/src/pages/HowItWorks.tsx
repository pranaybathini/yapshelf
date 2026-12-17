import { Layout, PageIntro } from '../components/Layout';
import { FlowRow } from '../components/FlowRow';

export default function HowItWorks() {
  return (
    <Layout>
      <PageIntro eyebrow="How it works" title="Where your conversations go, and how">
        <p>
          YapShelf is local-first. There is no YapShelf server and no account. This page explains each moving part in plain terms.
        </p>
      </PageIntro>

      <div className="container narrow prose">
        <FlowRow
          label="How a chat travels"
          nodes={[
            { icon: 'chat', kicker: 'On the chat site', name: 'ChatGPT or Claude', desc: 'You press Save. Only the open chat is read.' },
            { icon: 'save', kicker: 'In your browser', name: 'Extension', desc: 'Checks it, then keeps it in IndexedDB.' },
            { icon: 'folder', kicker: 'A folder you pick', name: 'yapshelf-library.json', desc: 'An optional plain copy of your library.' },
            { icon: 'server', kicker: 'On your computer', name: 'MCP server', desc: 'Started by your AI client. Talks over stdio.' },
          ]}
          links={['save', 'if you turn on folder sync', 'reads']}
        />

        <h2 id="storage">Your library lives in your browser</h2>
        <p>
          The extension stores everything in IndexedDB, the browser’s built-in database for that extension. Only the extension’s own
          pages can open it. Websites cannot, and neither can the web workspace on this site: browsers keep each origin’s storage
          separate.
        </p>
        <p>
          The library holds conversations, projects, the links between them, knowledge items (highlights included), every revision of
          each project’s memory, and a short activity log. Removing the extension deletes all of it, so keep a backup.
        </p>

        <h2 id="capture">Saving a conversation</h2>
        <p>When you click Save or press Alt+Shift+S on a supported site, the extension reads that one conversation:</p>
        <ol>
          <li>
            On Claude, it first asks claude.ai for the conversation you have open, the same request the page itself makes, using the
            session you are already signed in with.
          </li>
          <li>
            Otherwise, and always on ChatGPT, it reads the page using stable attributes that mark message roles and ids, never
            generated class names.
          </li>
        </ol>
        <p>
          It never downloads your history in bulk and never reads cookies or tokens. If a reply is still streaming or any message comes
          out empty, nothing is saved. Every capture is checked against a strict schema before it is stored.
        </p>

        <h2 id="import">Importing an export</h2>
        <p>
          ChatGPT and Claude both let you request a copy of your data. YapShelf reads the .zip they send, or the conversations.json
          inside it, entirely in your browser. A YapShelf backup imports the same way and brings its projects, knowledge and memory
          with it. Duplicates are matched by conversation, and the newer copy wins.
        </p>

        <h2 id="anchors">Highlights stay attached</h2>
        <p>
          A highlight records the message it came from and the exact quote. After you save or import a conversation again, YapShelf
          finds the message by its id, then by the exact quote, then by the quote with spacing, case and Markdown marks ignored. If
          none of those match, the highlight is kept with its quote and marked as having no source, rather than silently pointing at
          the wrong place.
        </p>

        <h2 id="mcp">How an AI reads your library</h2>
        <p>
          The extension can mirror your library to a folder you choose, as one file named <code>yapshelf-library.json</code>. This uses
          the browser’s folder picker and needs no extra permission. The MCP server, which your AI client starts on your computer,
          reads that file and answers over standard input and output (stdio).
        </p>
        <p>
          When an AI client saves something through MCP, the server writes it to <code>yapshelf-inbox.json</code> in the same folder.
          On its next sync the extension checks each entry and adds it as a suggestion for you to approve. Nothing an AI writes is
          approved automatically, and there is no network listener anywhere in this design.
        </p>

        <h2 id="extraction">Automatic extraction</h2>
        <p>
          YapShelf can suggest decisions, questions and tasks from a conversation: choose “Suggest knowledge from this chat” in the
          reader. The built-in rules run offline and the results arrive as suggestions for you to review. Using a language model you
          choose, with your own key, is planned.
        </p>

        <h2 id="web">The web workspace</h2>
        <p>
          The workspace at <a href="/app/">/app</a> runs entirely in your browser with its own separate database. Use it to try YapShelf
          with demo data, or to open an export or backup file without installing anything. It cannot see the extension’s library.
        </p>

        <h2 id="sync">What about sync?</h2>
        <p>
          There is none today. Optional sync between devices is on the roadmap. If it ships, it will be off unless you turn it on, and
          the <a href="/privacy/">privacy policy</a> will say exactly what it sends before then. Until then, move your library with a
          backup file.
        </p>
      </div>
    </Layout>
  );
}
