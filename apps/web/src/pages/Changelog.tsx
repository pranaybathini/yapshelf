import { Layout, PageIntro } from '../components/Layout';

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
    status: 'In development',
    summary: 'The first version: an archive of chats turned into a memory you can work from.',
    changes: [
      'Projects: group conversations from any AI; one conversation can be in several projects.',
      'Project memory in Markdown, with every revision kept.',
      'Highlights: mark a message or passage as a decision, idea, question or note, anchored to its source.',
      'Knowledge items in eight types, with review states for suggested items.',
      'Decision history: replaced decisions are kept and linked, never overwritten.',
      'Search across messages and knowledge, and context packages for a project.',
      'A local MCP server (stdio) with tools, resources and prompts over your library.',
      'A web workspace for trying YapShelf with demo data or an export file.',
      'Backups include projects, knowledge and memory. Backups from the early Threadkeep builds still import.',
      'Libraries saved by early development builds are kept as they are: the new data lives in new tables.',
      'Pictures in a saved chat are kept on your device. A copy of your library is set aside before the storage upgrade, because it cannot be undone.',
      'Long chats load completely before saving, and code blocks keep every line.',
      'A new look and a simpler navigation: grouped sidebar, one search, a reading view with room, and a phone menu.',
    ],
  },
  {
    version: 'Before 0.1.0',
    name: 'Threadkeep',
    status: 'Development builds, never published',
    summary: 'The first version: keep and search your ChatGPT and Claude conversations.',
    changes: [
      'Save the open ChatGPT or Claude conversation from the popup or with Alt+Shift+S.',
      'Save a selected passage as a clip from the right-click menu.',
      'Import official ChatGPT and Claude data exports, as .zip or conversations.json.',
      'Library with full-text search, provider and clip filters, and a reader.',
      'Export one conversation as Markdown, or everything as a .zip of Markdown with a JSON backup.',
    ],
  },
];

export default function Changelog() {
  return (
    <Layout>
      <PageIntro eyebrow="Changelog" title="Changelog">
        <p>What changed in each version.</p>
      </PageIntro>
      <div className="container narrow">
        <ol className="releases">
          {RELEASES.map((r) => (
            <li key={r.version} className="release">
              <h2 id={`v${r.version.replace(/\./g, '-')}`}>
                {r.version} <span className="release__name">{r.name}</span>
              </h2>
              <p className="release__status">
                <span className={`status ${r.status === 'In development' ? 'status--development' : 'status--available'}`}>{r.status}</span>
              </p>
              <p>{r.summary}</p>
              <ul className="plain-list">
                {r.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </Layout>
  );
}
