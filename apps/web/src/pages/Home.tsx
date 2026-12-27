import { Layout } from '../components/Layout';
import { LibraryFlow } from '../components/flows/LibraryFlow';
import { McpPlayer } from '../components/flows/McpPlayer';
import { StaysHere } from '../components/flows/StaysHere';
import { LiveGraph } from '../components/graph/LiveGraph';
import { HeroGraph } from '../components/hero/HeroGraph';
import { HeroNet } from '../components/hero/HeroNet';
import { NotesDemo } from '../components/notes/NotesDemo';
import { GITHUB, SITE } from '../site/config';
import { PostList } from './Blog';

const COMPARED = [
  { what: 'Where your chats are', alone: 'Spread over every AI app you use', here: 'In one library in your browser' },
  { what: 'Finding an old answer', alone: 'Search one app after another', here: 'One search over all of them, by word or by meaning' },
  { what: 'What belongs together', alone: 'You have to remember it', here: 'Joined for you, with your own links on top' },
  { what: 'Moving to another AI', alone: 'Explain everything again', here: 'It looks up what you already worked out' },
  { what: 'What you think about it', alone: 'Goes in some other app', here: 'In Markdown notes and diagrams beside the chat' },
  { what: 'If you lose an account', alone: 'Its chats go with it', here: 'Your copy is still on your computer' },
];

export default function Home() {
  return (
    <Layout>
      <section className="hero scene">
        <HeroNet />
        <div className="container hero__inner">
          <div className="hero__text">
            <h1>{SITE.tagline}</h1>
            <p className="lede">
              YapShelf is a free Chrome extension. It saves your chats from ChatGPT, Claude, Gemini and four more AI apps on your own computer, joins the ones
              that belong together and lets any AI app you connect use them.
            </p>
            <div className="actions">
              <a className="button button--primary button--large" href={SITE.chromeWebStoreUrl}>
                Add to Chrome
              </a>
              <a className="button button--large" href="/app/">
                Try the demo
              </a>
            </div>
            <p className="hero__note">Open source. There is no account to make.</p>
          </div>
          <HeroGraph />
        </div>
      </section>

      <section className="section" aria-labelledby="graph">
        <div className="container">
          <div className="section__head">
            <h2 id="graph">Choose a chat and see what belongs with it</h2>
            <div>
              <p>
                YapShelf joins chats that share a subject, a project or a tag, whichever app they came from. You add the links only you know about, like the long
                run that gave you an idea for the app.
              </p>
              <a className="button button--small" href="/docs/graph-and-words/">
                What the graph can do
              </a>
            </div>
          </div>
          <LiveGraph />
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="library">
        <div className="container">
          <div className="section__head">
            <h2 id="library">Every chat ends up in one library</h2>
            <div>
              <p>
                Save an open chat with one click, let new ones save themselves or bring in years of them from an export file. After that it no longer matters
                which app you asked.
              </p>
              <a className="button button--small" href="/blog/save-chatgpt-claude-gemini-chats/">
                How to save your chats
              </a>
            </div>
          </div>
          <LibraryFlow />
        </div>
      </section>

      <section className="section" aria-labelledby="notes">
        <div className="container">
          <div className="section__head">
            <h2 id="notes">Write in Markdown, right beside your chats</h2>
            <div>
              <p>
                Headings, lists, to-dos, tables and code work the way you know them and a note saves as you type. Type <code>[[</code> to link a chat, another
                note or a diagram. The link works from both sides.
              </p>
              <a className="button button--small" href="/blog/markdown-notes-next-to-ai-chats/">
                How notes and diagrams work
              </a>
            </div>
          </div>
          <NotesDemo />
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="mcp">
        <div className="container">
          <div className="section__head">
            <h2 id="mcp">Your AI apps can read it and tidy it when you ask</h2>
            <div>
              <p>
                Claude, Codex, Cursor and other apps connect through MCP, on your own computer. They follow the links between your chats so they find what a
                search alone would miss.
              </p>
              <p>
                They can link, tag, file and draw for you and you can undo each step. They cannot delete a chat or change your words.
              </p>
              <a className="button button--small" href="/mcp/">
                What an AI app can do
              </a>
            </div>
          </div>
          <McpPlayer />
        </div>
      </section>

      <section className="section" aria-labelledby="compare">
        <div className="container">
          <div className="section__head">
            <h2 id="compare">Add it to Chrome and your chats start working for you</h2>
            <div>
              <p>
                There are no folders to plan and no plugins to pick. YapShelf sits in the browser where you already chat. Turn on automatic saving and your
                library grows while you carry on as usual.
              </p>
              <a className="button button--small" href="/blog/second-brain-chrome-extension/">
                Why an extension is easier
              </a>
            </div>
          </div>
          <table className="compare">
            <thead>
              <tr>
                <td />
                <th scope="col">Your AI chats today</th>
                <th scope="col">With YapShelf</th>
              </tr>
            </thead>
            <tbody>
              {COMPARED.map((row) => (
                <tr key={row.what}>
                  <th scope="row">{row.what}</th>
                  <td data-label="Your AI chats today">{row.alone}</td>
                  <td data-label="With YapShelf">{row.here}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section section--tint" aria-labelledby="private">
        <div className="container">
          <div className="section__head">
            <h2 id="private">It stays on your computer</h2>
            <div>
              <p>
                There is no YapShelf server so there is nowhere to send your chats. What an AI app reads goes to the company behind that app and you decide which
                apps to connect.
              </p>
              <div className="actions">
                <a className="button button--small" href="/privacy/">
                  Privacy policy
                </a>
                <a className="button button--small" href={GITHUB.repo}>
                  Source code
                </a>
              </div>
            </div>
          </div>
          <StaysHere />
        </div>
      </section>

      <section className="section" aria-labelledby="blog">
        <div className="container">
          <h2 id="blog">From the blog</h2>
          <PostList limit={3} level={3} />
          <p className="more">
            <a className="button button--small" href="/blog/">
              All posts
            </a>
          </p>
        </div>
      </section>

      <section className="section section--tint closing">
        <div className="container">
          <h2>Start with the chats you already have</h2>
          <p>Add YapShelf to Chrome and save the chat you have open right now. It is free and there is no account to make.</p>
          <div className="actions">
            <a className="button button--primary button--large" href={SITE.chromeWebStoreUrl}>
              Add to Chrome
            </a>
            <a className="button button--large" href="/app/">
              Try the demo
            </a>
          </div>
        </div>
      </section>
    </Layout>
  );
}
