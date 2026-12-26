import { TextPage } from '../components/Layout';

interface Release {
  version: string;
  name: string;
  status: string;
  summary: string;
  changes: string[];
}

const RELEASES: Release[] = [
  {
    version: '0.1.0',
    name: 'YapShelf',
    status: 'First version',
    summary: 'Your AI chats in one library on your device, with your own notes, diagrams and decisions beside them.',
    changes: [
      'Save the open chat on ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot, with a click or a shortcut.',
      'Automatic saving on all of them, if you turn it on. It adds new messages and their pictures.',
      'Import of ChatGPT and Claude exports, Markdown and text.',
      'A graph of your chats as a map, a timeline and a heatmap, with links and groups of your own and a list of what is worth a look.',
      'A full-page board where your chats form what you draw or write and export as pictures, video, diagrams and data.',
      'Notes: a full-size editor that saves as you type. To-dos can be ticked while you read.',
      'Diagrams: an Excalidraw board that works offline and saves as you draw.',
      'Links from notes and diagrams to chats, notes and diagrams, shown on both sides. None are needed.',
      'Projects with a memory you edit, highlights on a message or a passage and eight kinds of knowledge.',
      'Decision history: a replaced decision is kept and linked.',
      'Search across chats, notes and diagrams and questions answered with the passages they come from.',
      'Your words as a cloud, a graph, a timeline and a list, with who says each one more.',
      'A local MCP server with 18 tools. AI apps can search your library, read notes and diagrams, follow connections and link, tag, file and draw for you, with an Undo for each step.',
      'The connector for AI apps is one file to open in Claude Desktop or one command in Claude Code and Codex.',
      'A backup folder that brings your library back after a reinstall and encrypted copies for one file or a second computer.',
      'Prompts with blanks to fill in, which you insert with / in an empty message box.',
      'Themes for light and dark, a tour of the app and a web workspace with sample chats.',
    ],
  },
  {
    version: 'Before 0.1.0',
    name: 'Threadkeep',
    status: 'Never published',
    summary: 'The first version: keep and search your ChatGPT and Claude conversations.',
    changes: [
      'Save the open ChatGPT or Claude conversation from the popup or with Alt+Shift+S.',
      'Save a selected passage as a clip from the right-click menu.',
      'Import official ChatGPT and Claude data exports, as .zip or conversations.json.',
      'Library with full-text search, provider and clip filters and a reader.',
      'Export one conversation as Markdown or everything as a .zip of Markdown with a JSON backup.',
    ],
  },
];

const idOf = (r: Release) => `v${r.version.replace(/[. ]/g, '-')}`;

export default function Changelog() {
  return (
    <TextPage title="Changelog" intro={<p>What changed in each version.</p>}>
      {RELEASES.map((r) => (
        <section key={r.version} aria-labelledby={idOf(r)}>
          <h2 id={idOf(r)}>
            {r.version} {r.name}
          </h2>
          <p>
            {r.status}. {r.summary}
          </p>
          <ul>
            {r.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      ))}
    </TextPage>
  );
}
