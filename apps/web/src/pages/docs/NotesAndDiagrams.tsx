import { DocsLayout } from '../../components/DocsLayout';
import { NotesDemo } from '../../components/notes/NotesDemo';
import { Shot, SHOT_ALT } from '../../components/Shot';

export default function NotesAndDiagrams() {
  return (
    <DocsLayout lede={<p>Your own words and drawings, kept in the same library as your chats. Neither needs a chat to belong to.</p>}>
      <h2 id="notes">Write a note</h2>
      <p>
        Open <strong>Notes</strong> and choose <strong>New note</strong> or press <kbd>G</kbd> then <kbd>O</kbd> to get to your notes from
        anywhere. Give it a title or start typing: without a title, the first line is its name. A note is saved as you type.
      </p>
      <NotesDemo />
      <p>
        Notes are written in Markdown, also with tables. The buttons above the text add bold, headings, lists, to-dos, quotes and code for you. A note you
        have opens as a page to read. Click in the text to write on, tick a to-do where it stands and use <strong>Write</strong> and{' '}
        <strong>Read</strong> to switch.
      </p>

      <h2 id="links">Link it, if you want to</h2>
      <p>
        Type <code>[[</code> and a few letters and pick a chat, another note or a diagram. The link works in both directions: what you
        link to lists your note under “Linked here”. A note about one chat can also be started from that chat, with <strong>Write a
        note</strong>.
      </p>
      <p>
        Links are for you to add where they help. A note with none is a note like any other: it is in search, in your backups and in what
        your AI apps can find.
      </p>

      <h2 id="diagrams">Draw a diagram</h2>
      <p>
        Open <strong>Diagrams</strong> and choose <strong>New diagram</strong>. The board is Excalidraw, built into YapShelf so it works
        without a connection and nothing you draw leaves your device. It has shapes, arrows, text, handwriting and pictures and it saves
        as you draw.
      </p>
      <Shot name="diagram" alt={SHOT_ALT.diagram} />
      <ul>
        <li>
          <strong>Start from text.</strong> Under More tools, choose Mermaid to Excalidraw and paste a Mermaid diagram, for example one that
          an AI wrote for you. It becomes shapes you can move.
        </li>
        <li>
          <strong>Link a shape.</strong> Give a shape a link to a chat or a note and it opens from the diagram.
        </li>
        <li>
          <strong>Take it elsewhere.</strong> Export a picture or download an <code>.excalidraw</code> file. <strong>Open a file</strong>{' '}
          brings one in.
        </li>
        <li>
          <strong>Find it again.</strong> Search looks at the name of a diagram and at the words in it.
        </li>
      </ul>

      <h2 id="ai">What an AI app sees</h2>
      <p>
        Through the <a href="/docs/mcp/">MCP server</a>, an AI app can read your notes, the words in your diagrams and which shapes the
        arrows join. It can suggest a new note, which waits for you to approve it, draw a diagram and link a note to a chat when you ask. It cannot change what you wrote.
      </p>
    </DocsLayout>
  );
}
