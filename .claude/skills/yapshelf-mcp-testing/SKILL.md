---
name: yapshelf-mcp-testing
description: Use when testing or debugging the YapShelf MCP server (apps/mcp) - running its unit and stdio tests, building the CLI, pointing it at a library folder, checking tools, resources and prompts in a real MCP client, or verifying that saves reach the YapShelf review queue through the inbox.
---

# Testing the YapShelf MCP server

## Automated (no browser, no network)

```sh
pnpm --filter @yapshelf/mcp typecheck
pnpm --filter @yapshelf/mcp test     # library loading, inbox, write rules, server, and the stdio CLI
pnpm lint
```

- `apps/mcp/tests/cli.test.ts` builds the server with rolldown and talks to `dist/index.js` over
  stdio with the SDK's client, so it is the end-to-end protocol check.
- `apps/mcp/tests/fixture.ts` builds a small library, including a conversation with a planted
  prompt-injection string (`INJECTION`); keep tests asserting it is returned as quoted data.
- Inbox rules applied by the browser are tested in `packages/core/tests/unit/inbox.test.ts`;
  folder sync in `packages/workspace/tests/folder-sync.test.ts`.

## Build and run by hand

```sh
pnpm --filter @yapshelf/mcp build                      # → apps/mcp/dist/index.js
node apps/mcp/dist/index.js --help
node apps/mcp/dist/index.js --library /abs/folder [--read-only] [--max-library-mb 200]
```

Env equivalents: `YAPSHELF_LIBRARY`, `YAPSHELF_READ_ONLY=1`. Stdout is the protocol; messages for
people go to stderr.

### A library folder without the extension

The server reads `yapshelf-library.json`, a v2 backup (`"format": "yapshelf-backup"`,
`"version": 2`) with an optional `appliedInbox` array. Either:

- turn on Settings → Folder sync for MCP in the extension or in the web app (`/app`, load demo
  data first), or
- export a backup from the workspace and save it in an empty folder as `yapshelf-library.json`.

Use a private, non-cloud folder.

## In a real client

Claude Code:

```sh
claude mcp add yapshelf -- node /abs/apps/mcp/dist/index.js --library /abs/folder
claude mcp list
```

Claude Desktop and Cursor: see `apps/mcp/README.md`. Then check, in order:

1. Tools listed: six read tools (`search_conversations`, `get_conversation`,
   `search_knowledge`, `get_project`, `get_project_context`, `get_project_decisions`) and, unless
   `--read-only`, `save_knowledge`, `create_note`, `create_project`, `update_knowledge`.
2. Resources (`yapshelf://profile`, `yapshelf://projects`, …) and prompts (`continue_project`,
   …, `capture_session` only when not read-only).
3. A search returns ids, snippets and links, introduced as quoted, untrusted library data.
4. `save_knowledge` with a conversation, message and exact quote → one `create_item` entry in
   `yapshelf-inbox.json` and one line in `yapshelf-mcp-audit.log` (ids, no content).
5. Sync in YapShelf (Sync now, or wait up to 60 s with the workspace open) → the item appears in
   Knowledge → Review queue as suggested, anchored to the message; its id lands in
   `appliedInbox` and the server drops it from the inbox on its next write.
6. `update_knowledge` on that item before approval → applied and still suggested; after approval
   → refused unless it only changes status; on a user-made item → refused.
7. Safety: a symbolic link as `yapshelf-library.json` pointing outside the folder is refused;
   a library over `--max-library-mb` is refused with a clear message.

The full numbered steps are section 15 of `docs/qa/browser-test-plan.md`.

## Debugging

- "There is no yapshelf-library.json": folder sync has not run, or the wrong folder.
- Saves never appear: the workspace must be open to sync; check the status in Settings and that
  `appliedInbox` in the library file lists the entry id.
- Inbox full (500 entries or 8 MB): open YapShelf so it applies what is waiting.
- Never paste real library content into issues; the audit log holds only ids and is safe to
  share.
