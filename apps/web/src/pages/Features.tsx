import { SITE } from '../site/config';
import type { ReactNode } from 'react';
import { DecisionHistory } from '../components/diagrams';
import { LibraryFlow } from '../components/flows/LibraryFlow';
import { McpPlayer } from '../components/flows/McpPlayer';
import { Layout, PageIntro } from '../components/Layout';
import { Shot } from '../components/Shot';

interface Group {
  id: string;
  title: string;
  intro: string;
  picture?: ReactNode;
  features: { title: string; body: string }[];
}

const GROUPS: Group[] = [
  {
    id: 'capture',
    title: 'Save and import',
    intro: 'Get your chats onto the shelf, one at a time, by themselves or all at once.',
    picture: <LibraryFlow />,
    features: [
      {
        title: 'Save the open chat',
        body: 'Click Save in the popup or press Alt+Shift+S (⌘⇧Y on Mac), on ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek or Copilot. A short message on the page says what was saved.',
      },
      {
        title: 'Save automatically',
        body: 'Turn it on and the chat you have open is saved with its pictures once a reply is finished. New messages are added and saved ones stay.',
      },
      {
        title: 'No half chats',
        body: 'If a reply is still being written or a message comes out empty, nothing is saved and you are told why.',
      },
      {
        title: 'Import your history',
        body: 'Ask ChatGPT or Claude for your data export and drop in the .zip. It is read in your browser. Chats from elsewhere can come in as Markdown or text.',
      },
      { title: 'Clip a passage', body: 'Select text in a chat, right-click and save only that.' },
      {
        title: 'Save again without worry',
        body: 'A chat you save twice is one chat. Your highlights stay on their message and if that message is gone the highlight is kept and marked.',
      },
    ],
  },
  {
    id: 'graph',
    title: 'Graph',
    intro: 'What your chats have to do with each other, worked out on your device from their words, projects and tags.',
    picture: <Shot name="chat" />,
    features: [
      { title: 'Choose a chat', body: 'Its connections stay bright and the rest turns grey. The list beside it says what connects them and one click opens the chat.' },
      { title: 'Links and groups of your own', body: 'Join two chats or put several in a group with a name. They are saved with your library and nothing automatic changes them.' },
      { title: 'Map, timeline, heatmap', body: 'The same chats as a live map, as a timeline with a row for each topic or as topics per month.' },
      { title: 'Worth a look', body: 'Topics that grow or went quiet, a chat that ties topics together, the same subject in two apps and questions that never got an answer.' },
      { title: 'Your chats as a picture', body: 'Pick a shape such as a sphere or a heart or use the full-page board to draw or write. Your chats form it.' },
      { title: 'Take it with you', body: 'Export a PNG or SVG, a video of how it grew, the data behind it or a diagram for draw.io, Excalidraw or Mermaid.' },
    ],
  },
  {
    id: 'notes',
    title: 'Notes and diagrams',
    intro: 'Your own words and drawings next to your chats. Neither has to be linked to anything.',
    picture: (
      <div className="pair">
        <Shot name="note" />
        <Shot name="diagram" />
      </div>
    ),
    features: [
      { title: 'Notes', body: 'A full-size Markdown editor that saves as you type, with headings, lists, to-dos, tables, quotes and code.' },
      { title: 'Links when you want them', body: 'Type [[ to link to a chat, another note or a diagram. The other side shows the link too.' },
      { title: 'Diagrams', body: 'An Excalidraw board with shapes, arrows, handwriting and pictures. It works offline and saves as you draw.' },
      { title: 'From text to drawing', body: 'Paste a Mermaid diagram from a chat and get shapes you can move. Open and save .excalidraw files.' },
    ],
  },
  {
    id: 'organise',
    title: 'Projects, highlights and decisions',
    intro: 'Keep the conclusions, not only the transcript.',
    picture: <DecisionHistory />,
    features: [
      { title: 'Projects', body: 'Put related chats from any AI together. A chat can be in several projects and deleting a project never deletes its chats.' },
      { title: 'Project memory', body: 'A short text per project: the goal, what was decided, what is still open. YapShelf can draft it, you edit it and every version is kept.' },
      { title: 'Highlights', body: 'Mark a message or a passage as a decision, idea, question or note. It remembers the exact place it came from.' },
      { title: 'Decision history', body: 'A replaced decision is kept and linked so you see what stands and what came before.' },
      { title: 'Suggestions wait for you', body: 'A note or a decision that the built-in rules or an AI app come up with is a suggestion. It becomes yours when you approve it.' },
      { title: 'Eight kinds of knowledge', body: 'Decisions, ideas, questions, notes, learnings, solutions, tasks and references, all searched the same way.' },
    ],
  },
  {
    id: 'find',
    title: 'Search and words',
    intro: 'Find a thing again and see what you keep coming back to.',
    picture: <Shot name="words" />,
    features: [
      { title: 'Full-text search', body: 'Titles, messages, notes and the words in your diagrams, with the text around each match. If nothing has every word, you get the closest matches.' },
      { title: 'Search by meaning', body: 'Finds chats that use related words, also when yours are not in them. It learns which words belong together from your own library, on your device.' },
      { title: 'Ask your library', body: 'Ask a question and get the passages that match, each linked to its chat. With a browser model you turned on, it can also write an answer on your device.' },
      { title: 'Words', body: 'A cloud, a graph, a timeline and a list of your words. They show which are more yours, which are more the AI’s and the chats behind each one.' },
      { title: 'Insights', body: 'How much you saved and when, as a calendar of days or per week, month and year.' },
      { title: 'Studio', body: 'Two chats side by side, the branches of a chat, collections and chats you saved twice.' },
    ],
  },
  {
    id: 'reuse',
    title: 'Use it again',
    intro: 'Your library is only worth something when it leaves the shelf.',
    picture: <McpPlayer />,
    features: [
      { title: 'For your AI apps', body: 'Through MCP, Claude, Codex, Cursor and others search your library and follow its links. They also link, tag, file and draw for you and you can undo each step.' },
      { title: 'Prompts', body: 'Keep good requests with blanks to fill in. Type / in an empty message box to insert one. YapShelf never presses Send.' },
      { title: 'Brief', body: 'Collect passages while you read and copy them as one text for the next chat.' },
      { title: 'Export', body: 'One chat as Markdown or everything as a .zip of Markdown files with your pictures and a backup you can import again.' },
      { title: 'Backup folder', body: 'A copy of your library outside the browser. After a reinstall, choose the same folder and it is all back.' },
      { title: 'Encrypted copies', body: 'Lock a copy with a passphrase or keep two computers in step through a folder that you already sync.' },
    ],
  },
];

export default function Features() {
  return (
    <Layout>
      <PageIntro title="What YapShelf does">
        <p>A browser extension and a library for the conversations you have with AI. Everything on this page works in version 0.1.0.</p>
      </PageIntro>

      <nav className="container jump" aria-label="On this page">
        <ul>
          {GROUPS.map((g) => (
            <li key={g.id}>
              <a href={`#${g.id}`}>{g.title}</a>
            </li>
          ))}
        </ul>
      </nav>

      {GROUPS.map((group, index) => (
        <section key={group.id} className={index % 2 ? 'section' : 'section section--tint'} aria-labelledby={group.id}>
          <div className="container">
            <div className="section__head">
              <h2 id={group.id}>{group.title}</h2>
              <p>{group.intro}</p>
            </div>
            {group.picture}
            <dl className="feature-list">
              {group.features.map((f) => (
                <div key={f.title}>
                  <dt>{f.title}</dt>
                  <dd>{f.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ))}

      <section className="section" aria-labelledby="good-to-know">
        <div className="container">
          <div className="section__head">
            <h2 id="good-to-know">Good to know</h2>
            <div>
              <p>
                Gemini, Grok, Perplexity, DeepSeek and Copilot only hand over the messages the page has loaded. Scroll up in a long chat before you save it there.
              </p>
              <p>
                The extension is free in the Chrome Web Store. The <a href="/install/">install guide</a> takes you from there to your first saved chat.
              </p>
            </div>
          </div>
          <a className="button button--primary button--large" href={SITE.chromeWebStoreUrl}>
            Add to Chrome
          </a>
        </div>
      </section>
    </Layout>
  );
}
