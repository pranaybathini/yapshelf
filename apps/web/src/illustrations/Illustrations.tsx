import type { ReactNode } from 'react';

/**
 * Product illustrations drawn in HTML and CSS. They show the real interface ideas with
 * sample content; each carries a plain-text description for screen readers, and the
 * drawing itself is hidden from assistive technology.
 */
function Illustration({ label, caption, className, children }: { label: string; caption?: string; className?: string; children: ReactNode }) {
  return (
    <figure className={`illus ${className ?? ''}`}>
      <p className="visually-hidden">{label}</p>
      <div className="illus__canvas" aria-hidden="true">
        {children}
      </div>
      {caption && <figcaption className="illus__caption">{caption}</figcaption>}
    </figure>
  );
}

function WindowBar({ title }: { title: string }) {
  return (
    <div className="win__bar">
      <span className="win__dots">
        <i />
        <i />
        <i />
      </span>
      <span className="win__title">{title}</span>
    </div>
  );
}

function Tag({ type, children }: { type: 'decision' | 'idea' | 'question' | 'note' | 'learning' | 'solution'; children: ReactNode }) {
  return <span className={`tag tag--${type}`}>{children}</span>;
}

/** The workspace: projects on the left, a conversation with a highlighted decision, and project memory. */
export function WorkspaceIllustration() {
  return (
    <Illustration
      className="illus--workspace"
      label="Illustration of the YapShelf workspace. A sidebar lists the projects Trail app, Kitchen renovation and Learning Rust. The open conversation, saved from Claude, shows a passage highlighted as a decision: store routes in SQLite and export GPX on demand. Beside it, the project memory summarises the goal, the current decisions and an open question."
      caption="Illustration with sample content."
    >
      <div className="win">
        <WindowBar title="YapShelf" />
        <div className="ws">
          <div className="ws__side">
            <p className="ws__heading">Library</p>
            <p className="ws__link">Home</p>
            <p className="ws__link">Conversations</p>
            <p className="ws__link">Knowledge</p>
            <p className="ws__heading">Projects</p>
            <p className="ws__link ws__link--active">
              <span className="dot dot--moss" />
              Trail app
            </p>
            <p className="ws__link">
              <span className="dot dot--clay" />
              Kitchen renovation
            </p>
            <p className="ws__link">
              <span className="dot dot--sky" />
              Learning Rust
            </p>
          </div>
          <div className="ws__main">
            <p className="ws__crumb">Trail app · Claude</p>
            <p className="ws__title">Offline route storage</p>
            <div className="msg msg--user">Should routes live as GPX files, or in the database?</div>
            <div className="msg msg--assistant">
              GPX files are easy to share, but you will want to query distance and elevation.{' '}
              <mark className="hl hl--decision">Keep routes in SQLite and export GPX on demand.</mark> That keeps search fast and
              sharing simple.
            </div>
            <div className="ws__pill">
              <Tag type="decision">Decision</Tag>
              <span>Highlighted · replaces an earlier decision</span>
            </div>
          </div>
          <div className="ws__aside">
            <p className="ws__heading">Project memory</p>
            <p className="mem__line">
              <b>Goal.</b> An offline trail app for weekend runs.
            </p>
            <p className="mem__line">
              <b>Decided.</b> SQLite for routes; MapLibre for tiles.
            </p>
            <p className="mem__line">
              <b>Open.</b> How much map data to cache?
            </p>
          </div>
        </div>
      </div>
    </Illustration>
  );
}

/** Saving the open conversation from the extension popup. */
export function CaptureIllustration() {
  return (
    <Illustration
      className="illus--capture"
      label="Illustration of the YapShelf extension popup over a ChatGPT tab. The popup reads: This conversation, Pace calculation bug, 14 messages, with a Save button and the shortcut Alt+Shift+S. A confirmation says it was saved to the library."
      caption="Illustration with sample content."
    >
      <div className="win">
        <WindowBar title="chatgpt.com" />
        <div className="cap">
          <div className="cap__page">
            <div className="msg msg--user">Why does my pace come out as 4:60 per km?</div>
            <div className="msg msg--assistant">You are rounding the seconds before carrying the minute…</div>
            <div className="msg msg--user msg--faint">Show me the fix in TypeScript.</div>
          </div>
          <div className="popup">
            <p className="popup__brand">YapShelf</p>
            <p className="popup__label">This conversation</p>
            <p className="popup__title">Pace calculation bug</p>
            <p className="popup__meta">ChatGPT · 14 messages</p>
            <p className="popup__button">Save conversation</p>
            <p className="popup__hint">
              or press <kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>S</kbd>
            </p>
            <p className="popup__ok">Saved to your library</p>
          </div>
        </div>
      </div>
    </Illustration>
  );
}

/** A decision that was replaced, with both versions kept. */
export function DecisionHistoryIllustration() {
  return (
    <Illustration
      className="illus--decisions"
      label="Illustration of a decision history. The current decision, store routes in SQLite and export GPX on demand, sits on top. Below it, the earlier decision, store routes as GPX files on disk, is kept and marked as replaced. Each links back to the conversation it came from."
      caption="Illustration with sample content."
    >
      <div className="card-stack">
        <div className="dcard dcard--current">
          <div className="dcard__head">
            <Tag type="decision">Decision</Tag>
            <span className="dcard__state">Current</span>
          </div>
          <p className="dcard__title">Store routes in SQLite, export GPX on demand</p>
          <p className="dcard__src">From “Offline route storage” · Claude · 12 March</p>
        </div>
        <div className="dcard__link">replaces</div>
        <div className="dcard dcard--old">
          <div className="dcard__head">
            <Tag type="decision">Decision</Tag>
            <span className="dcard__state">Replaced</span>
          </div>
          <p className="dcard__title">Store routes as GPX files on disk</p>
          <p className="dcard__src">From “Trail app data model” · ChatGPT · 2 March</p>
        </div>
      </div>
    </Illustration>
  );
}

/** An AI client asking YapShelf for project decisions through MCP. */
export function McpIllustration() {
  return (
    <Illustration
      className="illus--mcp"
      label="Illustration of an AI client using YapShelf through MCP. You ask: continue the trail app, what did we decide about storage? The client calls the YapShelf tool get_project_decisions for the project Trail app, then answers that routes live in SQLite with GPX export, a decision that replaced storing GPX files, and cites the source conversation."
      caption="Illustration with sample content. The client and its answers are your AI's; YapShelf supplies the context."
    >
      <div className="win">
        <WindowBar title="Your AI client" />
        <div className="chat">
          <div className="msg msg--user">Let’s continue the trail app. What did we decide about storage?</div>
          <div className="tool">
            <span className="tool__name">yapshelf · get_project_decisions</span>
            <span className="tool__args">project: “Trail app”</span>
            <span className="tool__result">3 current decisions · 1 replaced</span>
          </div>
          <div className="msg msg--assistant">
            Routes live in SQLite and are exported as GPX on demand. That replaced the earlier plan to keep GPX files on disk.
            <span className="cite">Source: “Offline route storage”, Claude, 12 March</span>
          </div>
        </div>
      </div>
    </Illustration>
  );
}

/** How data moves between the parts, all on one machine. */
export function FlowDiagram() {
  return (
    <Illustration
      className="illus--flow"
      label="Diagram. The browser extension saves conversations from ChatGPT and Claude into the browser's own storage. If you turn on folder sync, it writes your library to a file in a folder you choose. The MCP server, started by your AI client on the same computer, reads that file and speaks to the client over standard input and output. Nothing goes through a YapShelf server."
    >
      <ol className="flow">
        <li className="flow__node">
          <span className="flow__kicker">In your browser</span>
          <span className="flow__name">Extension</span>
          <span className="flow__desc">Saves and organises chats. Library in IndexedDB.</span>
        </li>
        <li className="flow__edge">writes, if you turn on folder sync</li>
        <li className="flow__node">
          <span className="flow__kicker">In a folder you pick</span>
          <span className="flow__name">yapshelf-library.json</span>
          <span className="flow__desc">A plain JSON copy of your library.</span>
        </li>
        <li className="flow__edge">reads</li>
        <li className="flow__node">
          <span className="flow__kicker">On your computer</span>
          <span className="flow__name">MCP server</span>
          <span className="flow__desc">Started by your AI client. Talks over stdio.</span>
        </li>
      </ol>
    </Illustration>
  );
}
