import { DocsLayout } from '../../components/DocsLayout';
import { LiveGraph } from '../../components/graph/LiveGraph';
import { Shot, SHOT_ALT } from '../../components/Shot';

export default function GraphAndWords() {
  return (
    <DocsLayout lede={<p>Two ways to look at everything you saved: how chats belong together and what you keep talking about.</p>}>
      <h2 id="read">Read the graph</h2>
      <p>
        Every dot is a chat, a square is a project and a diamond is a tag. A line means that two of them belong together. YapShelf draws
        lines between chats that share a project, a tag or enough of the same words. It works this out on your device, without an AI.
      </p>
      <Shot name="graph" alt={SHOT_ALT.graph} />
      <p>
        Drag a dot to move it, scroll to zoom and type in <strong>Find in graph</strong> to look for a chat. Beside the map,{' '}
        <strong>Worth a look</strong> points out topics that grow or went quiet, a chat that ties topics together, the same subject in two
        apps and questions without an answer.
      </p>

      <h2 id="select">Follow one chat</h2>
      <p>
        Choose a dot. What it connects to stays bright, everything else turns grey and the list says why each one is connected: a link you
        made, a shared project or tag or the words they have in common.
      </p>
      <LiveGraph />

      <h2 id="own">Add your own links and groups</h2>
      <ul>
        <li>
          With a chat selected, choose <strong>Link to a chat</strong> and pick the other one. Use it for connections that words cannot
          show.
        </li>
        <li>
          Choose <strong>Pick chats</strong>, click several or hold <kbd>Shift</kbd> and drag around them and give them a name as a group.
          A topic that YapShelf found can become a group too, with <strong>Keep as my group</strong>.
        </li>
      </ul>
      <p>
        Links and groups are part of your library and your backups. AI apps you connect can{' '}
        <a href="/mcp/#connections">follow them</a>.
      </p>

      <h2 id="views">Timeline and heatmap</h2>
      <p>
        <strong>Timeline</strong> puts the same dots in order of time, with a row for each topic. <strong>Heatmap</strong> shows how busy
        each topic or app was in each month; choose a square for the chats behind it. <strong>Play</strong> shows how your library grew.
      </p>

      <h2 id="shapes">Make a picture of your chats</h2>
      <p>
        Under <strong>Shapes</strong>, pick a sphere, a heart, a star or another shape or type a word. <strong>Draw your own</strong> opens a whole
        window with a pen, text, lines and shapes: write your name or draw something, then choose <strong>Rearrange my chats</strong>.
        Chat names are left out of a picture unless you ask for them.
      </p>

      <h2 id="export">Export it</h2>
      <p>
        <strong>Export</strong> saves what you see as PNG or SVG, how it grew as an MP4 video or the graph as something to edit: draw.io,
        Excalidraw, Obsidian Canvas or Mermaid. For your own tools there are GraphML, CSV and JSON. Everything is made on your device.
      </p>

      <h2 id="words">Your words</h2>
      <p>
        <strong>Insights</strong>, then <strong>Words</strong>, counts what you and the AI say. Blue words are more yours, orange ones more
        the AI’s.
      </p>
      <Shot name="words" alt={SHOT_ALT.words} />
      <p>
        Choose a word for the chats behind it, when you used it and what it goes with. The same words also come as a graph of what is said
        together, as a timeline and as a list. Narrow them by side, app or time, hide the ones you do not care about and export the result.
      </p>
    </DocsLayout>
  );
}
