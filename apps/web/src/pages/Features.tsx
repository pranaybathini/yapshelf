import { Layout, PageIntro } from '../components/Layout';
import { CaptureIllustration, DecisionHistoryIllustration } from '../illustrations/Illustrations';

interface Feature {
  title: string;
  body: string;
  status?: string;
}

const GROUPS: { id: string; title: string; intro: string; features: Feature[] }[] = [
  {
    id: 'capture',
    title: 'Capture and import',
    intro: 'Get your conversations onto the shelf, one at a time or all at once.',
    features: [
      {
        title: 'Save the open conversation',
        body: 'Click Save in the extension popup, or press Alt+Shift+S, on chatgpt.com, chat.openai.com or claude.ai. YapShelf reads only the conversation you have open, only when you ask.',
      },
      {
        title: 'Refuses partial saves',
        body: 'If a reply is still being written, or a message comes out empty, nothing is saved and you are told why. You never end up with half a conversation that looks complete.',
      },
      {
        title: 'Clip a passage',
        body: 'Select text in a chat, right-click and save just that selection as a clip.',
      },
      {
        title: 'Import your whole history',
        body: 'Request your data export from ChatGPT or Claude and drop in the .zip or conversations.json. Parsing happens in your browser, off the main thread.',
      },
      {
        title: 'Re-saving is safe',
        body: 'Save the same chat again later and YapShelf keeps the newer copy. Highlights are re-attached to their message; if a message disappeared, the highlight is kept and marked as having no source.',
      },
    ],
  },
  {
    id: 'organise',
    title: 'Projects and highlights',
    intro: 'Turn a pile of chats into something you can work from.',
    features: [
      {
        title: 'Projects',
        body: 'Group related conversations from any AI into a project. A conversation can sit in several projects. Deleting a project never deletes its conversations.',
        status: 'In development',
      },
      {
        title: 'Project memory',
        body: 'Each project has a short Markdown memory: the goal, what was decided, what is still open. You write and edit it; YapShelf can draft one for you to review. Every version is kept.',
        status: 'In development',
      },
      {
        title: 'Highlights',
        body: 'Mark a whole message or a selected passage as a decision, idea, question or note, and add a comment. Each highlight remembers the exact message it came from.',
        status: 'In development',
      },
    ],
  },
  {
    id: 'knowledge',
    title: 'Knowledge and decisions',
    intro: 'Keep the conclusions, not just the transcript.',
    features: [
      {
        title: 'Eight kinds of knowledge',
        body: 'Decisions, ideas, questions, notes, learnings, solutions, tasks and references. Highlights are knowledge items too, so everything is searched and reused the same way.',
        status: 'In development',
      },
      {
        title: 'Decision history',
        body: 'When a decision is replaced, both are kept and linked. You always see the current decision and the trail that led to it.',
        status: 'In development',
      },
      {
        title: 'Suggested items wait for review',
        body: 'Items found by automatic extraction, or written by an AI client through MCP, arrive as suggestions. Nothing becomes part of your knowledge until you approve it.',
        status: 'In development',
      },
      {
        title: 'Extraction on your terms',
        body: 'A built-in rules-based extractor runs offline. Extraction with a language model only runs with a provider and key you configure, on the conversations you choose.',
        status: 'In development',
      },
    ],
  },
  {
    id: 'find',
    title: 'Search and reuse',
    intro: 'Find it again, take it anywhere.',
    features: [
      {
        title: 'Full-text search',
        body: 'Search titles and every message, with snippets around each match. Filter by ChatGPT, Claude or clips.',
      },
      {
        title: 'Markdown export',
        body: 'Copy or download one conversation as Markdown, or everything as a .zip of Markdown files with a JSON backup you can import again.',
      },
      {
        title: 'Context for your AI',
        body: 'The local MCP server lets an AI client search your library and read a project’s memory and current decisions, so a new chat can start where the last one ended.',
        status: 'In development',
      },
    ],
  },
];

export default function Features() {
  return (
    <Layout>
      <PageIntro eyebrow="Features" title="What YapShelf does">
        <p>
          A browser extension and a workspace for the conversations you have with AI. Features marked “In development” are part of
          version 0.2.0 and are not released yet.
        </p>
      </PageIntro>

      <nav className="container toc" aria-label="On this page">
        <ul>
          {GROUPS.map((g) => (
            <li key={g.id}>
              <a href={`#${g.id}`}>{g.title}</a>
            </li>
          ))}
        </ul>
      </nav>

      {GROUPS.map((group, index) => (
        <section key={group.id} className={`section ${index % 2 ? 'section--tint' : ''}`} aria-labelledby={group.id}>
          <div className="container">
            <div className="feature-group">
              <div className="feature-group__head">
                <h2 id={group.id} className="section__title">
                  {group.title}
                </h2>
                <p>{group.intro}</p>
                {group.id === 'capture' && <CaptureIllustration />}
                {group.id === 'knowledge' && <DecisionHistoryIllustration />}
              </div>
              <ul className="feature-list">
                {group.features.map((f) => (
                  <li key={f.title}>
                    <h3>
                      {f.title}
                      {f.status && <span className="status status--development">{f.status}</span>}
                    </h3>
                    <p>{f.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ))}

      <section className="section section--rule">
        <div className="container narrow">
          <h2 className="section__title">Not here yet</h2>
          <ul className="plain-list">
            <li>Gemini capture is planned. Today YapShelf saves ChatGPT and Claude.</li>
            <li>There is no cloud sync. Optional sync between devices is on the roadmap.</li>
            <li>The extension is not on the Chrome Web Store yet; you install it from source.</li>
          </ul>
        </div>
      </section>
    </Layout>
  );
}
