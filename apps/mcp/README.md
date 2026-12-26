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
| `yapshelf-inbox.json` | Appends suggestions. Written atomically (temporary file + rename plus a short-lived `.lock` file); an inbox it cannot read is never overwritten. |
| `yapshelf-mcp-audit.log` | One line per save attempt: time, tool, outcome and ids. Never the content. |

## Setup

1. In YapShelf, open **Settings → Backup folder**, choose a folder (for example `~/YapShelf`) and wait for the
   first copy. The folder now holds `yapshelf-library.json`. It is updated while a YapShelf library page is open
   and after a chat is saved for as long as the browser still allows the folder.
2. Get the connector from [the website](https://yapshelf.pranaybathini.com/docs/mcp/) or build it from the
   repository root. Both files are then in `apps/mcp/dist`:

   ```sh
   pnpm install
   pnpm --filter @yapshelf/mcp connector
   ```

   | File | For |
   | --- | --- |
   | `yapshelf.mcpb` | Claude Desktop. Open it and choose your folder when it asks. Nothing else is needed. |
   | `yapshelf-mcp.mjs` | Every other app. One file, which needs Node.js 20 or newer. Keep it in your YapShelf folder. |

3. Add it to your AI app, with the full path of your folder and restart the app.

### Claude Code

```sh
claude mcp add yapshelf -- node "/Users/you/YapShelf/yapshelf-mcp.mjs" --library "/Users/you/YapShelf"
```

### Codex

```sh
codex mcp add yapshelf -- node "/Users/you/YapShelf/yapshelf-mcp.mjs" --library "/Users/you/YapShelf"
```

### Cursor and other apps

In Cursor this goes in `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "yapshelf": {
      "command": "node",
      "args": ["/Users/you/YapShelf/yapshelf-mcp.mjs", "--library", "/Users/you/YapShelf"]
    }
  }
}
```

Any other MCP client can run it as a stdio server:

```sh
node yapshelf-mcp.mjs --library /path/to/folder [--read-only] [--max-library-mb 200]
```

The folder can also be given as `YAPSHELF_LIBRARY=/path/to/folder` and read-only mode as
`YAPSHELF_READ_ONLY=1`. Messages for people go to stderr; stdout is the protocol.

## What AI apps can use

### Tools

| Tool | What it does |
| --- | --- |
| `library_overview` | What is in the library: chats per app and month, projects, the words that come up most and what waits for review. |
| `list_conversations` | The chats of a period, a project, an app or a tag, newest first. For "what did I talk about last week?". |
| `search_conversations` | Full-text search over conversation titles and every message (provider, project and date filters, paging). Returns ids, snippets and links. When no message has every word, it returns the closest ones and says so. |
| `get_conversation` | A conversation as a Markdown transcript: whole, around one message or a range, under a character limit. |
| `search_knowledge` | Search or list decisions, ideas, questions, notes, learnings, solutions, tasks and references. Suggested items are marked as not yet reviewed; replaced decisions are hidden unless asked for. |
| `get_knowledge` | One note, decision or other item in full, with what it links to or the words in a diagram and which shapes its arrows join. |
| `get_connections` | What a chat, note, decision, diagram or project is connected to and why: links made by hand, links in notes and diagrams, what was kept from it, one step further and chats close in wording. |
| `get_project` | One project by id or name: memory, conversations, current decisions, open questions, recent knowledge. |
| `get_project_context` | A context package for a project (memory, decisions, open questions, knowledge, excerpts or full transcripts, sources). Choose a conversation allowlist and include switches to prepare a focused handoff. |
| `get_project_decisions` | Decisions in force with the history of what they replaced plus possible conflicts. |
| `save_knowledge` | Suggest a knowledge item, linked to a project, conversation, message and quote. |
| `create_note` | Suggest a note. |
| `create_project` | Create an empty project. YapShelf adds it at the next sync without asking and records it in the activity log. |
| `update_knowledge` | Change an item that an AI app saved. Once you approved it, only its open/done status can change. |
| `link_items` | Link two chats or a note with a chat, a note or a diagram. `remove` takes the link away. A link from a note is added on a last line of the note; your words stay as they are. |
| `organize_chats` | Tag, group, star or file up to 100 chats in one step and the same the other way round. |
| `create_diagram` | Draw a new diagram from boxes and arrows. YapShelf puts the boxes in order and a box can lead to a chat, a note or a diagram. |
| `save_prompt` | Add a prompt to the prompt library. |

The last eight are not offered in read-only mode. Wherever a tool takes a project, its name works as well as its id.

### Resources

`yapshelf://profile` (library summary), `yapshelf://projects`, `yapshelf://projects/{project_id}`,
`yapshelf://projects/{project_id}/memory`, `yapshelf://projects/{project_id}/decisions` and
`yapshelf://conversations/{conversation_id}` (the id URL-encoded; the 200 most recent are listed),
`yapshelf://notes/{note_id}` and `yapshelf://diagrams/{diagram_id}` (the words in it).

Dates are days on your computer's clock, written as `2026-12-24`.

### Prompts

`continue_project`, `prepare_project_handoff`, `research_history`, `review_decisions`, `summarize_project`,
`find_previous_solution` and, unless read-only, `capture_session`.

## Reviewing what AI apps save

When an AI app calls a save tool, the server checks the item (the project, conversation
and message must exist; a quote must appear in the message), skips it if the same item is
already in your library or already waiting and appends it to the inbox. The next time
YapShelf syncs the folder it adds the item as a **suggestion**: find it in YapShelf and
approve or reject it. Until then it is not in your library and does not show up in
searches. The server tells the AI app exactly that so it can tell you.

## Taking back what AI apps arranged

Links, tags, groups, stars, projects, prompts and diagrams do not wait for a review. YapShelf does them within a few
seconds while the library is open, otherwise the next time you open it and lists each one under **Connections → Done by
your AI apps** with an **Undo**. Undo touches only what that step changed so what you did since then stays. No tool can
archive or delete anything or change words that you wrote.

Limits: 500 waiting entries and 8 MB for the inbox. If the inbox fills up, open YapShelf so
it applies what is waiting.

## Read-only mode

`--read-only` removes the save tools and the `capture_session` prompt entirely: the AI app
can search and read but cannot leave anything in the inbox. Use it for apps you do not want
to write or when you only want search.

## Safety notes

- Your conversations can contain text written to steer an AI (for example a web page you
  pasted). Everything the server returns from your library is labelled as quoted,
  untrusted data, bodies are put in code fences they cannot break out of and titles are
  escaped. The tool descriptions, server instructions and prompts tell the AI app not to
  follow instructions found in that data.
- Any program that can read the folder can read your library. Choose a folder that only
  you can access and do not choose a folder that syncs to a cloud service unless you want
  the library there.
- Library files over 200 MB are refused by default (`--max-library-mb` to change).

## Development

```sh
pnpm --filter @yapshelf/mcp typecheck
pnpm --filter @yapshelf/mcp test    # includes a test that builds and runs the CLI over stdio
pnpm --filter @yapshelf/mcp build
```

The server uses stdio only. The repository threat model covers a possible future HTTP transport.
