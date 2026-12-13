# YapShelf MCP server

`yapshelf-mcp` lets AI apps on your computer (Claude Desktop, Claude Code, Cursor and any
other MCP client) search and read your YapShelf library: saved AI conversations, projects,
decisions, notes and project memory. It can also *suggest* new items, which wait for your
review in YapShelf.

- **Local only.** It talks to the AI app over stdin/stdout. It opens no network port and
  sends nothing anywhere.
- **Reads a file, never your browser.** The YapShelf extension writes your library to a
  folder you choose; the server reads that file.
- **You stay in charge.** Anything an AI app saves lands in an inbox file and shows up in
  YapShelf as a suggestion you approve or reject. An AI app can never change what you wrote.

## How it works

```
YapShelf extension ──writes──▶ yapshelf-library.json ──read by──▶ yapshelf-mcp ◀──stdio──▶ AI app
        ▲                                                              │
        └────────applies as suggestions◀── yapshelf-inbox.json ◀──appends┘
```

In the folder you choose, the server only touches these files:

| File | What the server does |
| --- | --- |
| `yapshelf-library.json` | Reads it (written by YapShelf). Never writes it. A link pointing outside the folder is refused. |
| `yapshelf-inbox.json` | Appends suggestions. Written atomically (temporary file + rename, plus a short-lived `.lock` file); an inbox it cannot read is never overwritten. |
| `yapshelf-mcp-audit.log` | One line per save attempt: time, tool, outcome and ids. Never the content. |

## Setup

1. Build the server (from the repository root):

   ```sh
   pnpm install
   pnpm --filter @yapshelf/mcp build
   ```

   This creates `apps/mcp/dist/index.js`. Node.js 20 or newer is needed.

2. In YapShelf, open **Settings → Folder sync for AI apps (MCP)**, choose a folder (for
   example `~/YapShelf`) and wait for the first sync. The folder now holds
   `yapshelf-library.json`. Syncing happens while the YapShelf library page is open.

3. Add the server to your AI app with the absolute paths for your machine, as below.

### Claude Code

```sh
claude mcp add yapshelf -- node /abs/path/apps/mcp/dist/index.js --library "/Users/you/YapShelf"
```

Add `--read-only` at the end for a server that cannot save anything.

### Claude Desktop

Settings → Developer → Edit Config, then add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "yapshelf": {
      "command": "node",
      "args": ["/abs/path/apps/mcp/dist/index.js", "--library", "/Users/you/YapShelf"]
    }
  }
}
```

Restart Claude Desktop.

### Cursor

In `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "yapshelf": {
      "command": "node",
      "args": ["/abs/path/apps/mcp/dist/index.js", "--library", "/Users/you/YapShelf", "--read-only"]
    }
  }
}
```

### Any other MCP client

Run it as a stdio server:

```sh
node /abs/path/apps/mcp/dist/index.js --library /path/to/folder [--read-only] [--max-library-mb 200]
```

The folder can also be given as `YAPSHELF_LIBRARY=/path/to/folder`, and read-only mode as
`YAPSHELF_READ_ONLY=1`. Messages for people go to stderr; stdout is the protocol.

## What AI apps can use

### Tools

| Tool | What it does |
| --- | --- |
| `search_conversations` | Full-text search over conversation titles and every message (provider and project filters, paging). Returns ids, snippets and links. |
| `get_conversation` | A conversation as a Markdown transcript: whole, around one message, or a range, under a character limit. |
| `search_knowledge` | Search or list decisions, ideas, questions, notes, learnings, solutions, tasks and references. Suggested items are marked as not yet reviewed; replaced decisions are hidden unless asked for. |
| `get_project` | One project by id or name: memory, conversations, current decisions, open questions, recent knowledge. |
| `get_project_context` | A context package for a project (memory, decisions, open questions, knowledge, excerpts or full transcripts, sources). |
| `get_project_decisions` | Decisions in force with the history of what they replaced, plus possible conflicts. |
| `save_knowledge` | Suggest a knowledge item, linked to a project, conversation, message and quote. |
| `create_note` | Suggest a note. |
| `create_project` | Suggest a project. |
| `update_knowledge` | Change an item that an AI app saved. Once you approved it, only its open/done status can change. |

The last four are not offered in read-only mode.

### Resources

`yapshelf://profile` (library summary), `yapshelf://projects`, `yapshelf://projects/{project_id}`,
`yapshelf://projects/{project_id}/memory`, `yapshelf://projects/{project_id}/decisions` and
`yapshelf://conversations/{conversation_id}` (the id URL-encoded; the 200 most recent are listed).

### Prompts

`continue_project`, `research_history`, `review_decisions`, `summarize_project`,
`find_previous_solution` and, unless read-only, `capture_session`.

## Reviewing what AI apps save

When an AI app calls a save tool, the server checks the item (the project, conversation
and message must exist; a quote must appear in the message), skips it if the same item is
already in your library or already waiting, and appends it to the inbox. The next time
YapShelf syncs the folder it adds the item as a **suggestion**: find it in YapShelf and
approve or reject it. Until then it is not in your library and does not show up in
searches. The server tells the AI app exactly that, so it can tell you.

Limits: 500 waiting entries and 8 MB for the inbox. If the inbox fills up, open YapShelf so
it applies what is waiting.

## Read-only mode

`--read-only` removes the save tools and the `capture_session` prompt entirely: the AI app
can search and read but cannot leave anything in the inbox. Use it for apps you do not want
to write, or when you only want search.

## Safety notes

- Your conversations can contain text written to steer an AI (for example a web page you
  pasted). Everything the server returns from your library is labelled as quoted,
  untrusted data, bodies are put in code fences they cannot break out of, and titles are
  escaped. The tool descriptions, server instructions and prompts tell the AI app not to
  follow instructions found in that data.
- Any program that can read the folder can read your library. Choose a folder that only
  you can access, and do not choose a folder that syncs to a cloud service unless you want
  the library there.
- Library files over 200 MB are refused by default (`--max-library-mb` to change).

## Development

```sh
pnpm --filter @yapshelf/mcp typecheck
pnpm --filter @yapshelf/mcp test    # includes a test that builds and runs the CLI over stdio
pnpm --filter @yapshelf/mcp build
```

A Streamable HTTP transport is planned but not built; see
[docs/remote-transport.md](docs/remote-transport.md).
