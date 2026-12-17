# YapShelf

**Your memory. Every AI. One place.**

YapShelf saves your ChatGPT and Claude conversations on your own device, lets you organise them
into projects, highlights, decisions and notes, and gives that knowledge back to AI apps on your
computer through a local MCP server. It is local-first: no account, no YapShelf server, no
analytics.

YapShelf was called Threadkeep during development. The browser database keeps its old name,
`threadkeep`, so a library saved by an early development build is still there after an update.

## Why it exists

Useful work happens inside AI chats: decisions, solutions, research, half-finished ideas. It is
scattered across providers, hard to search, and each new chat starts from nothing. YapShelf keeps
those conversations in one place you control, lets you mark what matters, and lets the next chat
start from what you already decided.

## Key features

- **Save chats** from chatgpt.com, chat.openai.com and claude.ai with the toolbar popup or
  Alt+Shift+S. A reply that is still being written is refused, and if the page did not show every
  message the save says so.
- **Import history** from the official ChatGPT and Claude data exports (`.zip` or
  `conversations.json`), parsed in a Web Worker.
- **Highlights**: right-click a selection or a whole message and save it as a decision, idea,
  question or note. Each highlight is anchored to its message and can jump back to it, in the
  library or on the live site.
- **Projects**: group conversations from any provider; one conversation can be in several
  projects. Archive a project, or delete it and keep its knowledge.
- **Knowledge items** in eight types (decision, idea, question, note, learning, solution, task,
  reference), each with its source and a review state. Items written by an AI client start as
  suggestions.
- **Decision history**: a decision is replaced, never overwritten; both stay linked.
- **Project memory** in Markdown, with every revision kept and restorable.
- **Search** across conversations, individual messages and knowledge items.
- **Context packages**: a Markdown brief of a project (memory, current decisions, open questions,
  excerpts) to copy into a new chat or download.
- **Backups**: one JSON file with conversations, projects, knowledge and memory. Threadkeep
  backups still import. The popup reminds you once you have 20 or more chats and no backup in the
  last 14 days.
- **Folder sync and MCP**: mirror the library to a folder you pick; the `yapshelf-mcp` server
  reads it and lets Claude Desktop, Claude Code, Cursor and other MCP clients search it and
  suggest new items.
- **Web workspace** at `/app` on the website: the same workspace with demo data or an imported
  file, in its own browser database.

## How it works

```mermaid
flowchart LR
  subgraph Browser
    EXT["Extension<br/>(popup, content script, library)"]
    WEB["Web workspace (/app)"]
    IDB[("IndexedDB")]
  end
  subgraph Folder["A folder you choose"]
    LIB["yapshelf-library.json"]
    INBOX["yapshelf-inbox.json"]
  end
  MCP["yapshelf-mcp (stdio)"]
  AI["AI clients"]

  EXT --> IDB
  WEB --> IDB
  IDB -- "folder sync writes" --> LIB
  LIB -- "reads" --> MCP
  MCP <-- "stdio" --> AI
  MCP -- "appends suggestions" --> INBOX
  INBOX -- "next sync: suggested items" --> IDB
```

- The extension stores everything in IndexedDB in your browser (database `threadkeep`). The web
  workspace uses its own database (`yapshelf-web`); browsers keep the two apart.
- Folder sync uses the browser's File System Access API to write `yapshelf-library.json` to a
  folder you pick. It needs no extension permission and makes no network request. It works in
  Chromium browsers, from the extension and from the web workspace.
- The MCP server is a local process that your AI client starts. It reads the library file and
  speaks MCP over stdin/stdout. It opens no port.
- When an AI client saves something, the server appends it to `yapshelf-inbox.json`. On the next
  sync YapShelf validates each entry and adds it as a **suggested** item for you to approve or
  reject.

## Privacy model

- Your library lives in your browser. There is no YapShelf server and no telemetry; nothing is
  sent to the developer.
- The extension's content script runs only on chatgpt.com, chat.openai.com and claude.ai, and
  reads a conversation only when you save or highlight. On claude.ai it asks claude.ai itself for
  the open conversation, with your existing session, as the page does.
- The extension asks for two permissions, `contextMenus` and `storage`, and no host permissions.
  See [docs/permissions.md](docs/permissions.md).
- Data leaves the browser only when you export a file, turn on folder sync (to a folder on your
  own disk), or connect an AI client to the MCP server (the client then sends what it reads to
  its model provider, under that provider's terms).
- Conversation content is treated as untrusted: it is never rendered as HTML, remote images are
  never loaded, and the MCP server labels it as quoted data.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Supported AI platforms

| Platform | Save from the page | Import an export | Highlights and jump to message |
| --- | --- | --- | --- |
| ChatGPT (`chatgpt.com`, `chat.openai.com`) | Yes | Yes | Yes |
| Claude (`claude.ai`) | Yes | Yes | Yes |
| Gemini | Planned | Planned | Planned |

Capture reads the provider's page structure, which can change without notice. If saving breaks,
import the provider's data export instead and open an issue.

## Installation

YapShelf is not on the Chrome Web Store yet. Build it and load it unpacked:

```sh
git clone <repository url> yapshelf
cd yapshelf
pnpm install
pnpm build
```

Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose
`apps/extension/.output/chrome-mv3`. Chrome 120 or newer is required. To update, pull, build
again and click the reload arrow on YapShelf's card.

## Development setup

Requires Node 22 (see `.nvmrc`) and pnpm 10 (the exact version is pinned in `packageManager`;
`corepack enable` picks it up).

| Command | What it does |
| --- | --- |
| `pnpm install` | Install dependencies for every package |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm lint` | ESLint over the repository |
| `pnpm test` | Vitest unit and integration tests in every package |
| `pnpm build` | Build every package: extension, website, MCP server |
| `pnpm e2e` | Playwright suites for the extension and the website (needs a local Chromium) |
| `pnpm check` | typecheck, lint, test and build |

Useful per-package commands: `pnpm --filter @yapshelf/extension dev` (Chrome with hot reload),
`pnpm --filter @yapshelf/extension zip` (store zip), `pnpm --filter @yapshelf/web dev` (website
and `/app`), `pnpm --filter @yapshelf/core bench` (performance benchmark).

```
packages/core        domain model, storage (Dexie), import/export, search, context, knowledge
packages/ui          design tokens, React primitives, safe Markdown renderer
packages/workspace   workspace UI shared by the extension and the web app; folder sync
apps/extension       WXT MV3 extension: capture, popup, highlights, library page
apps/web             website, user docs and the /app web workspace
apps/mcp             yapshelf-mcp, the local stdio MCP server
```

`.env.example` lists the environment variables YapShelf reads (none are secret). No script loads a
`.env` file; export them in your shell when you need them.

## MCP setup

1. `pnpm --filter @yapshelf/mcp build` (creates `apps/mcp/dist/index.js`; Node 20 or newer).
2. In YapShelf, open **Settings → Folder sync for MCP**, choose a folder and let it sync.
3. Add the server to your AI client, for example Claude Code:

   ```sh
   claude mcp add yapshelf -- node /abs/path/apps/mcp/dist/index.js --library /abs/path/to/folder
   ```

Add `--read-only` for a server that cannot suggest anything. Setup for Claude Desktop, Cursor and
other clients, the tools, resources and prompts, and the safety notes are in
[apps/mcp/README.md](apps/mcp/README.md). The server is not published to npm yet.

## Architecture

Start with [docs/architecture/overview.md](docs/architecture/overview.md), then the data model in
[docs/architecture/data-model.md](docs/architecture/data-model.md) and the shared contracts in
[docs/architecture/contracts.md](docs/architecture/contracts.md).

## Testing

Unit and integration tests (Vitest), from the last run of `pnpm test` (all passing):

| Package | Tests |
| --- | --- |
| `@yapshelf/core` | 245 |
| `@yapshelf/ui` | 367 |
| `@yapshelf/workspace` | 106 |
| `@yapshelf/extension` | 95 |
| `@yapshelf/web` | 73 |
| `@yapshelf/mcp` | 48 |
| **Total** | **934** |

Playwright suites live in `apps/extension/e2e` (the built extension in Chromium, against recorded
ChatGPT and Claude pages) and `apps/web/e2e` (the built website). Run them locally:

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium
pnpm build
pnpm e2e
```

See [docs/testing.md](docs/testing.md) for what each layer covers and
[docs/qa/browser-test-plan.md](docs/qa/browser-test-plan.md) for the manual test plan.

## Roadmap

Optional cloud sync, a Gemini adapter, an HTTP transport for MCP, AI-provider extraction settings,
a Chrome Web Store listing and Firefox support are planned. Status by phase:
[docs/roadmap.md](docs/roadmap.md).

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in
[SECURITY.md](SECURITY.md). Never paste private conversation content into a public issue.

## License

YapShelf is licensed under the GNU General Public License v3.0 or later
(GPL-3.0-or-later). See [LICENSE](LICENSE) for the full license text.
