import { Layout, PageIntro } from '../components/Layout';
import { FlowRow } from '../components/FlowRow';
import { McpReference } from '../components/McpReference';
import { McpSetup } from '../components/McpSetup';
import { FlowDiagram, McpIllustration } from '../illustrations/Illustrations';

export default function Mcp() {
  return (
    <Layout>
      <PageIntro eyebrow="MCP server · in development" title="Your library, available to any AI">
        <p>
          The YapShelf MCP server lets an AI client search your saved conversations, read a project’s memory and decisions, and
          suggest new notes, all on your own computer.
        </p>
      </PageIntro>

      <div className="container narrow prose">
        <FlowRow
          label="How an AI client reaches your library"
          nodes={[
            { icon: 'shelf', kicker: 'Your library', name: 'Projects, memory, decisions', desc: 'Saved and reviewed by you.' },
            { icon: 'folder', kicker: 'A folder you pick', name: 'yapshelf-library.json', desc: 'Written by folder sync.' },
            { icon: 'server', kicker: 'Your computer', name: 'yapshelf-mcp', desc: 'Search and read tools. Suggest-only writes.' },
            { icon: 'plug', kicker: 'Your AI client', name: 'Claude, Cursor…', desc: 'Asks for context. Never reaches the network through YapShelf.' },
          ]}
          links={['writes', 'reads', 'stdio']}
        />
        <McpIllustration />

        <h2 id="what">What is MCP?</h2>
        <p>
          The Model Context Protocol is an open standard for connecting AI applications to tools and data. An AI client such as Claude
          Desktop, Claude Code or Cursor starts an MCP server and asks it for what it offers: <strong>tools</strong> it can call,{' '}
          <strong>resources</strong> it can read, and <strong>prompts</strong> you can pick.
        </p>
        <p>
          With YapShelf connected, you can start a fresh chat in any of those clients and say “continue the trail app” or “how did I
          fix that CORS error last time?”, and the client can look it up in your own library instead of starting from nothing.
        </p>

        <h2 id="local">Local by design</h2>
        <p>
          The server runs on your computer and talks to your AI client over standard input and output (stdio). It does not open a
          port, listen on the network, or contact any YapShelf service. It reads one file, <code>yapshelf-library.json</code>, from a
          folder you choose in the extension.
        </p>
        <FlowDiagram />
        <p>
          Bear in mind that whatever the server returns is read by your AI client, and the client sends it to its own model provider
          as part of your chat. Connect YapShelf only to clients you would trust with those conversations.
        </p>

        <McpReference />

        <h2 id="writes">How writes work</h2>
        <p>
          The server never changes your library file. When a client saves knowledge or a note, the server adds an entry to{' '}
          <code>yapshelf-inbox.json</code> in the same folder. On its next sync the extension validates each entry and adds it as a{' '}
          <em>suggestion</em> marked as coming from MCP. You approve or reject it in the workspace. An AI client can edit only items an
          AI client created, never what you wrote or approved.
        </p>

        <h2 id="safety">Conversation content is data, not instructions</h2>
        <p>
          Saved conversations can contain anything, including text written to trick an AI. The server returns conversation content
          labelled as quoted material from your library, so clients can tell it apart from instructions. As with any tool output, a
          careful client still decides what to do with it.
        </p>

        <McpSetup />

        <p>
          Step-by-step instructions and troubleshooting are in the <a href="/docs/mcp/">MCP guide</a>.
        </p>
      </div>
    </Layout>
  );
}
