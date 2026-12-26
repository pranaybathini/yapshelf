import { ChangeSorter } from '../components/flows/ChangeSorter';
import { McpPlayer } from '../components/flows/McpPlayer';
import { SearchOrFollow } from '../components/flows/SearchOrFollow';
import { StaysHere } from '../components/flows/StaysHere';
import { TextPage, type Heading } from '../components/Layout';
import { McpReference } from '../components/McpReference';
import { McpSetup } from '../components/McpSetup';

const HEADINGS: Heading[] = [
  { id: 'what', title: 'What is MCP?' },
  { id: 'connections', title: 'Why connections matter' },
  { id: 'local', title: 'Local by design' },
  { id: 'tools', title: 'Tools' },
  { id: 'writes', title: 'What it can change' },
  { id: 'safety', title: 'Data, not instructions' },
  { id: 'setup', title: 'Connect a client' },
];

export default function Mcp() {
  return (
    <TextPage
      title="Your library, for any AI app"
      intro={
        <p>
          The YapShelf MCP server lets an AI app search your saved chats and notes, follow the links between them and tidy them when you ask. It runs on your
          own computer.
        </p>
      }
      headings={HEADINGS}
    >
      <McpPlayer />

      <h2 id="what">What is MCP?</h2>
      <p>
        The Model Context Protocol is an open standard for connecting AI applications to tools and data. An AI client such as Claude
        Desktop, Claude Code or Cursor starts an MCP server and asks it for what it offers: <strong>tools</strong> it can call,{' '}
        <strong>resources</strong> it can read and <strong>prompts</strong> you can pick.
      </p>
      <p>
        With YapShelf connected, you can start a fresh chat in any of those clients and say “continue the trail app” or “how did I
        fix that CORS error last time?” and the client can look it up in your own library instead of starting from nothing.
      </p>

      <h2 id="connections">Why connections matter</h2>
      <p>
        Search answers the question you ask. It finds the chat with those words in it and stops there. The useful part is often one step
        away: the note you wrote afterwards, the decision that replaced the first one or a chat about something else that you tied to it.
      </p>
      <SearchOrFollow />
      <p>
        So the server gives an AI app the connections too. With <code>get_connections</code> it sees what a chat, note, decision, diagram
        or project is linked to and why, what is one step further and which chats are close in wording. What you link by hand comes first.
        When it opens a chat or searches, the connected things are listed with the result so it can follow them without being told.
      </p>
      <ul>
        <li>Link two chats or group several, on the <a href="/docs/graph-and-words/#own">graph</a>.</li>
        <li>Type <code>[[</code> in a <a href="/docs/notes-and-diagrams/#links">note</a> to point at a chat or a diagram.</li>
        <li>Draw arrows between shapes in a diagram. The app is told what they join.</li>
      </ul>
      <p>You do not have to link anything. Projects, tags and shared words already connect a good part of your library.</p>

      <h2 id="local">Local by design</h2>
      <p>
        The server runs on your computer and talks to your AI client over standard input and output (stdio). It does not open a
        port, listen on the network or contact any YapShelf service. It reads one file, <code>yapshelf-library.json</code>, from a
        folder you choose in the extension.
      </p>
      <StaysHere first="ai" />
      <p>
        Bear in mind that whatever the server returns is read by your AI client and the client sends it to its own model provider
        as part of your chat. Connect YapShelf only to clients you would trust with those conversations.
      </p>

      <McpReference />

      <h2 id="writes">What it can change and what it cannot</h2>
      <p>You can ask an AI app to tidy your library, for example to link two chats, tag everything about a trip or draw how a project fits together.</p>
      <ChangeSorter />
      <p>
        The server itself never touches your library file. It leaves what you asked for in <code>yapshelf-inbox.json</code> in the same folder and YapShelf
        checks every entry before it uses it.
      </p>

      <h2 id="safety">Conversation content is data, not instructions</h2>
      <p>
        Saved conversations can contain anything, including text written to trick an AI. The server returns conversation content
        labelled as quoted material from your library so clients can tell it apart from instructions. As with any tool output, a
        careful client still decides what to do with it.
      </p>

      <McpSetup />

      <p>
        Step-by-step instructions and troubleshooting are in the <a href="/docs/mcp/">MCP guide</a>.
      </p>
    </TextPage>
  );
}
