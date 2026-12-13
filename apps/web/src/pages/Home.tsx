import { Layout } from '../components/Layout';
import { StatusTable } from '../components/StatusTable';
import { DecisionHistoryIllustration, McpIllustration, WorkspaceIllustration } from '../illustrations/Illustrations';

const STEPS = [
  {
    title: 'Keep',
    text: 'Save the conversation you have open in ChatGPT or Claude with one click, or import your whole history from the official export. Everything lands in your browser, not on a server.',
  },
  {
    title: 'Organise',
    text: 'Group conversations into projects. One chat can belong to several. Each project keeps a short written memory that you edit, with every earlier version kept.',
  },
  {
    title: 'Distil',
    text: 'Highlight the passages that matter as decisions, ideas, questions or notes. They stay linked to the exact message they came from, even after you save the chat again.',
  },
  {
    title: 'Reuse',
    text: 'Search across every conversation and highlight. Export it all as Markdown. Or let your AI client read your projects and decisions through the local MCP server.',
  },
];

export default function Home() {
  return (
    <Layout>
      <section className="hero">
        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="eyebrow">Local-first · Private by default · Open source</p>
            <h1 className="hero__title">
              Your memory.
              <br />
              Every AI.
              <br />
              One place.
            </h1>
            <p className="lede">
              Your AI conversations hold some of your best thinking, scattered across ChatGPT, Claude and whatever comes next. YapShelf
              keeps them on your device, turns them into projects, highlights, decisions and reusable knowledge, and gives that
              knowledge back to any AI through MCP.
            </p>
            <div className="cta-row">
              <a className="button button--primary" href="/install/">
                Install the extension
              </a>
              <a className="button" href="/app/">
                Try the web workspace
              </a>
            </div>
            <p className="fine-print">Works with ChatGPT and Claude today. Gemini is planned. Free and open source.</p>
          </div>
          <WorkspaceIllustration />
        </div>
      </section>

      <section className="section section--rule" aria-labelledby="why">
        <div className="container narrow">
          <h2 id="why" className="section__title">
            Chat history is not memory
          </h2>
          <p className="prose-lg">
            You worked out the architecture with one assistant, debugged the edge case with another, and decided the budget in a thread
            you will never scroll back to. The reasoning is all there, but you cannot find it, and the next AI you talk to knows none of
            it.
          </p>
          <p className="prose-lg">
            YapShelf is a shelf for that thinking. It keeps the conversations, helps you pull out what mattered, and remembers which
            decisions still stand.
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="steps">
        <div className="container">
          <h2 id="steps" className="section__title">
            How you use it
          </h2>
          <ol className="steps">
            {STEPS.map((step, i) => (
              <li key={step.title} className="steps__item">
                <span className="steps__num" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="section__more">
            <a href="/features/">See every feature</a>
          </p>
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="decisions">
        <div className="container split">
          <div className="split__text">
            <p className="eyebrow">Decision history · in development</p>
            <h2 id="decisions" className="section__title">
              Know which decision still stands
            </h2>
            <p>
              Plans change. When a new decision replaces an old one, YapShelf links the two instead of overwriting anything. You see
              what is current, what it replaced, and the conversation where each was made.
            </p>
            <p>
              <a href="/docs/knowledge/">How decisions and knowledge work</a>
            </p>
          </div>
          <DecisionHistoryIllustration />
        </div>
      </section>

      <section className="section" aria-labelledby="mcp">
        <div className="container split split--reverse">
          <div className="split__text">
            <p className="eyebrow">Model Context Protocol · in development</p>
            <h2 id="mcp" className="section__title">
              Give any AI your context back
            </h2>
            <p>
              The YapShelf MCP server runs on your own computer. Claude Desktop, Claude Code, Cursor and other MCP clients can search
              your conversations, read a project’s memory and decisions, and save new notes for you to review.
            </p>
            <p>It reads a file in a folder you choose. There is no network listener and no YapShelf server in between.</p>
            <p>
              <a href="/mcp/">What the MCP server exposes</a>
            </p>
          </div>
          <McpIllustration />
        </div>
      </section>

      <section className="section section--rule" aria-labelledby="principles">
        <div className="container">
          <h2 id="principles" className="section__title">
            Built on a few firm rules
          </h2>
          <dl className="principles">
            <div>
              <dt>Your data stays on your device</dt>
              <dd>No account, no YapShelf server, no telemetry. Your library lives in your browser until you export it.</dd>
            </div>
            <div>
              <dt>Nothing is overwritten quietly</dt>
              <dd>Replaced decisions are kept, project memory keeps every revision, and highlights survive a re-import.</dd>
            </div>
            <div>
              <dt>AI only where you invite it</dt>
              <dd>Automatic extraction runs only with a provider and key you configure. Anything an AI writes waits for your review.</dd>
            </div>
            <div>
              <dt>Open source</dt>
              <dd>Read the code that handles your conversations, build it yourself, and change it.</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="section" aria-labelledby="status">
        <div className="container narrow-wide">
          <h2 id="status" className="section__title">
            What works today
          </h2>
          <p>YapShelf is young. This is exactly where it stands.</p>
          <StatusTable />
          <p className="section__more">
            <a href="/changelog/">Read the changelog</a>
          </p>
        </div>
      </section>

      <section className="section closing">
        <div className="container narrow closing__inner">
          <h2 className="section__title">Start keeping what you think</h2>
          <p>Install the extension from source in a few minutes, or look around the web workspace with sample data first.</p>
          <div className="cta-row cta-row--center">
            <a className="button button--primary" href="/install/">
              Install YapShelf
            </a>
            <a className="button" href="/docs/getting-started/">
              Read the guide
            </a>
          </div>
        </div>
      </section>
    </Layout>
  );
}
