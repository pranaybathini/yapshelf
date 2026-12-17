import { Layout } from '../components/Layout';
import { FlowRow } from '../components/FlowRow';
import HeroDemo from '../components/HeroDemo';
import { StatusTable } from '../components/StatusTable';
import { DecisionHistoryIllustration, McpIllustration } from '../illustrations/Illustrations';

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
      <section className="hero hero--network">
        <div className="hero__network" data-vanta aria-hidden="true" />
        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="eyebrow" data-hero-in>Local-first · Private by default · Open source</p>
            <h1 className="hero__title">
              <span className="hero__line"><span data-hero-line>Your memory.</span></span>
              <span className="hero__line"><span data-hero-line>Every AI.</span></span>
              <span className="hero__line"><span data-hero-line>One place.</span></span>
            </h1>
            <p className="lede" data-hero-in>
              Your AI conversations hold some of your best thinking, scattered across ChatGPT, Claude and whatever comes next. YapShelf
              keeps them on your device, turns them into projects, highlights, decisions and reusable knowledge, and gives that
              knowledge back to any AI through MCP.
            </p>
            <div className="cta-row" data-hero-in>
              <a className="button button--primary" href="/install/">
                Install the extension
              </a>
              <a className="button" href="/app/">
                Try the web workspace
              </a>
            </div>
            <p className="fine-print" data-hero-in>Works with ChatGPT and Claude today. Gemini is planned. Free and open source.</p>
          </div>
          <div data-hero-in>
            <HeroDemo />
          </div>
        </div>
        <ul className="marquee" aria-label="Works with" data-hero-in>
          {['ChatGPT', 'Claude', 'MCP', 'Markdown', 'Local folder sync'].flatMap((n) => [
            <li key={n}>{n}</li>,
            <li key={`${n}-d`} aria-hidden="true">·</li>,
          ])}
        </ul>
      </section>

      <section className="section section--rule" aria-labelledby="why">
        <div className="container narrow">
          <h2 id="why" className="section__title" data-reveal>
            Chat history is not memory
          </h2>
          <p className="prose-lg prose-lg--scrub" data-scrub>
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
          <h2 id="steps" className="section__title" data-reveal>
            How you use it
          </h2>
          <FlowRow
            label="The four steps"
            nodes={STEPS.map((step, i) => ({ icon: (['save', 'shelf', 'mark', 'plug'] as const)[i]!, kicker: `Step ${i + 1}`, name: step.title, desc: step.text }))}
          />
          <p className="section__more">
            <a href="/features/">See every feature</a>
          </p>
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="decisions">
        <div className="container split">
          <div className="split__text">
            <p className="eyebrow">Decision history · in development</p>
            <h2 id="decisions" className="section__title" data-reveal>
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
          <div data-float>
            <DecisionHistoryIllustration />
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="mcp">
        <div className="container split split--reverse">
          <div className="split__text">
            <p className="eyebrow">Model Context Protocol · in development</p>
            <h2 id="mcp" className="section__title" data-reveal>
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
          <div data-float>
            <McpIllustration />
          </div>
        </div>
      </section>

      <section className="section section--rule" aria-labelledby="principles">
        <div className="container">
          <h2 id="principles" className="section__title" data-reveal>
            Built on a few firm rules
          </h2>
          <dl className="principles" data-reveal-group>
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
              <dd>Suggestions come from rules that run offline. Anything an AI client saves through MCP waits for your review.</dd>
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
          <h2 id="status" className="section__title" data-reveal>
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
