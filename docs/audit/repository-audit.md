# Repository audit (Threadkeep → YapShelf)

Audited on 2026-12-13 at commit `e21564a` (branch `main`) before any YapShelf work.

## Environment

| Item | Finding |
| --- | --- |
| Toolchain | Node 22.23, pnpm 10.28, TypeScript 5.9 strict, WXT 0.21 (MV3), React 19, Vitest 4, Playwright 1.66 |
| Git | `main`, clean tree, 5 commits, no tags. Remote `pranaybathini/threadkeep` (private). |
| Browser for tests | No Chromium was installed in the build machine and downloading one was blocked, so the Playwright suite could not run during this audit. It last ran green in CI on 2026-12-11 (10/10). |
| Agents | Parallel sub-agents are available (Claude Code `Agent` tool). Each workstream gets its own git worktree and branch; the lead merges. |
| Skills found | `code-review`, `security-review`, `skill-creator`, `dataviz`, superpowers process skills. Not installed: `design-taste-frontend`, `frontend-design`, `web-design-guidelines`, `mcp-builder`, `playwright`, `threejs-materials`. Equivalents: written design rules in `docs/architecture/design-system.md`, the official MCP TypeScript SDK docs, Playwright used directly. |

## Baseline results (before changes)

- `pnpm typecheck`: pass · `pnpm lint`: pass · `pnpm test`: **60 passed** (8 files) · `pnpm build`: pass (892 kB).
- `pnpm e2e`: not run here (no browser). Last CI run: 10 passed.

## Existing architecture

A single WXT extension package:

- `src/core`: zod schema (`Conversation`, `Message`), Dexie v1 (`conversations` table), merge rules (newer copy wins), MiniSearch index over titles and text, Markdown and zip export, ChatGPT and Claude export parsers, a background service with pure, testable functions.
- `src/adapters`: capture from the open page. Claude uses the page's own conversation endpoint, then DOM; ChatGPT uses DOM only (stable `data-*` attributes). Partial captures are refused.
- `src/entrypoints`: background worker (accepts requests only from extension pages), content script, popup, library page.
- Permissions: `contextMenus` plus content scripts on chatgpt.com, chat.openai.com and claude.ai. CSP on extension pages forbids remote script.

## Implemented features (verified in code and tests)

Save the open ChatGPT or Claude chat (popup, Alt+Shift+S), save a selection as a clip, import official exports (.zip or .json) in a Web Worker, import Threadkeep backups, full-text search with snippets, provider and clip filters, read, delete one or all, Markdown export (single, copy, zip of all), local-only storage.

## Incomplete or missing (relative to YapShelf)

Projects, highlights, decisions and history, knowledge extraction, project memory, message-level search and jump-to-message, context packages, MCP, a web workspace, a website, open-source docs (CONTRIBUTING, CODE_OF_CONDUCT, LICENSE file absent), live-site testing, large-export testing.

## Technical debt and risks

- No LICENSE file. `package.json` says `private: true`. A license choice is the owner's decision.
- `SECURITY.md` and the privacy policy use a placeholder contact.
- Search index is rebuilt in memory on every library load; fine at hundreds of chats, needs measurement at 1,000+.
- Capture depends on provider DOM attributes that can change without notice; only fixtures cover them.
- The whole library is held in React state; very large libraries will need paging.

## Security notes

- Good: worker validates every capture again, sender check on runtime messages, https-only stored links, zod limits on sizes, CSP without remote code, imports parsed off the main thread.
- To watch: imported content is untrusted Markdown and is rendered as text (no `dangerouslySetInnerHTML` found); keep it that way. Prompt-injection text in conversations must never be treated as instructions by MCP clients; MCP outputs must label conversation content as quoted data.

## Migration requirements

- Keep the IndexedDB name `threadkeep` so existing data survives the rename; add Dexie version 2 with new tables only (no change to `conversations`).
- Keep reading `threadkeep-backup` v1 files; write `yapshelf-backup` v2.

## Recommended sequence

1. Monorepo (`packages/core`, `apps/extension`) with no behaviour change; tests stay green.
2. Data model v2 (projects, knowledge items incl. highlights, memory revisions, activity) with migration tests.
3. In parallel: core intelligence (search, context packages, extraction), extension features, design system + workspace, website.
4. MCP server on the shared core (stdio first).
5. Integration, browser tests, security review, documentation.
