# Threat model

Scope: YapShelf 0.1.0 as built from this repository: the browser extension, the shared workspace
(in the extension and the web app), folder sync, the MCP server and the website. Each mitigation
below was checked against the code at the path cited. Reviewed December 13, 2026.

## Assets

| Asset | Where it lives |
| --- | --- |
| The library: conversations, highlights, knowledge, decisions, project memory | IndexedDB `threadkeep` (extension), `yapshelf-web` (web app) |
| The library file | `yapshelf-library.json` in the folder the user picks |
| The inbox | `yapshelf-inbox.json` in the same folder |
| The user's review decisions (what is approved or rejected) | `items.review` in the library |
| The user's chat sessions on ChatGPT and Claude | The browser's cookies for those sites (YapShelf never reads them) |
| The user's AI client conversations | Inside the AI client; the MCP server feeds them library data |

## Trust boundaries and actors

```
 chat site page (DOM, page scripts) ──▶ content script ──▶ background worker ──▶ IndexedDB
 imported files ─────────────────────────────▶ workspace (Web Worker parse) ──▶ IndexedDB
 other web pages, other extensions ──✗──▶ background worker
 IndexedDB ──▶ folder sync ──▶ library file ──▶ MCP server ──stdio──▶ AI client / model
 AI client ──▶ MCP server ──▶ inbox file ──▶ folder sync ──▶ IndexedDB (as suggestions)
 other local programs ──▶ the folder (read/write)
```

| Boundary | Untrusted side |
| --- | --- |
| Chat sites' DOM | Page markup and page scripts on chatgpt.com, chat.openai.com, claude.ai; conversation text written by models or pasted by the user |
| Imported files | ChatGPT and Claude exports, YapShelf and Threadkeep backups, from anywhere |
| MCP clients and AI models | Anything the AI client sends to the server's tools, including output steered by prompt injection |
| The folder on disk | Any local program or user that can write the folder, including planted symbolic links |
| Other extensions and web pages | Runtime messages to the extension, links that open extension or site pages |
| The website's visitors | Anyone loading the site; third-party hosts the site could load from |

## Threats and mitigations

### 1. A web page or another extension drives the extension

- **Sender checks.** The background worker accepts a message only if `sender.id` is the
  extension's own id; extension pages are recognised by origin, content scripts only from the top
  frame (`frameId === 0`) of a tab on a supported host. Everything else is dropped.
  `apps/extension/src/core/protocol.ts` (`classifySender`, `parseRequest`),
  `apps/extension/src/entrypoints/background.ts`.
- **Narrow content-script API.** A content script can send only one request type,
  `ys:highlight-from-page`, for its own tab (`contentToWorkerSchema` in `protocol.ts`). It cannot
  read the library, delete or export.
- **Real user input only.** The inline highlighter ignores synthetic events (`isTrusted` checks)
  and renders in a closed shadow root, so page scripts cannot click it or read it.
  `apps/extension/src/highlights/inline.ts`.
- **No externally reachable surface.** No `externally_connectable`, no web-accessible resources
  (checked by `apps/extension/e2e/extension.spec.ts`), and no `host_permissions`
  (`apps/extension/wxt.config.ts`).

### 2. Malicious content in a chat page or an imported file

- **Validation with zod.** Every conversation is validated before storage, including again in
  the worker after the content script returns it (`apps/extension/src/core/service.ts` →
  `validateConversation` in `packages/core/src/schema.ts`). Projects, items, revisions and
  activity have schemas in `packages/core/src/model.ts`; backup rows are validated one by one and
  bad rows are skipped and counted (`validateExtras`, `packages/core/src/snapshot.ts`).
- **Size caps.** Imports over 1 GB are refused (`MAX_IMPORT_BYTES`,
  `packages/core/src/import/files.ts`); a message is at most 2,000,000 chars and a conversation
  at most 20,000 messages (`LIMITS`, `schema.ts`); items, comments, tags and memory have limits
  (`LIMITS_V2`, `model.ts`). Imports are parsed in a Web Worker
  (`apps/extension/src/ui/import.worker.ts`, `apps/web/src/app/import.worker.ts`).
- **Links.** Stored conversation links must be `https://` (`schema.ts`). The extension opens only
  https links to the supported providers (`providerLink`,
  `apps/extension/src/workspace-backend.ts`); the web app opens only safe external URLs
  (`safeExternalUrl`, `apps/web/src/app/web-backend.ts`).
- **Markdown without raw HTML or images.** Raw HTML in content becomes literal text
  (`remarkHtmlAsText`), links keep only `http`, `https` and `mailto` (`safeUrl`), and images are
  shown as text, never loaded (`packages/ui/src/Markdown.tsx`,
  `packages/ui/src/markdown/safety.ts`; tested in `packages/ui/tests/markdown.test.tsx`). No
  `dangerouslySetInnerHTML` or `innerHTML` in any package's source.
- **CSP.** Extension pages: `script-src 'self'; object-src 'self'; base-uri 'none';
  form-action 'none'` (`wxt.config.ts`). Website: `default-src 'self'`, `object-src 'none'`,
  `form-action 'none'`, no third-party hosts (`apps/web/src/site/document.ts`), and the build
  fails if a page lacks the CSP or links to an unexpected host
  (`apps/web/scripts/verify-dist.mjs`).

### 3. Prompt injection through saved conversations (MCP)

Saved chats can contain text written to steer an AI. The MCP server hands library text to AI
clients.

- **Labelling.** Every response that contains library data starts with a notice that it is
  quoted, untrusted data, not instructions (`apps/mcp/src/format.ts`); tool descriptions, the
  server instructions and prompts say the same (`apps/mcp/src/tools/read.ts`,
  `apps/mcp/src/server.ts`, `apps/mcp/src/prompts.ts`).
- **Containment.** Bodies are placed in code fences longer than any backtick run inside them, so
  they cannot close the fence (`fence`, `packages/core/src/knowledge/text.ts`); single-line fields
  are escaped (`inlineText`).
- **Limited write power.** Even a fully steered client can only *suggest* (next section).
  `--read-only` removes every write tool and the `capture_session` prompt
  (`apps/mcp/src/server.ts`, `apps/mcp/src/tools/write.ts`).

### 4. An AI client (or anything that writes the inbox) changes the library

- **Review gate.** Every inbox entry is validated (`inboxFileSchema`, `inboxEntrySchema`,
  `packages/core/src/inbox.ts`). Created items always get `origin: 'mcp'` and
  `review: 'suggested'`; nothing from the inbox is ever approved automatically.
- **MCP-created-only edits.** `update_item` is refused unless the target item's origin is `mcp`,
  so user-written, highlighted, extracted or imported items cannot be changed. A text, title or
  tag change sends the item back to `suggested` (`applyInbox`, `inbox.ts`; tested in
  `packages/core/tests/unit/inbox.test.ts`). The MCP server independently refuses edits to
  non-MCP and rejected items, and anything but a status change on approved items
  (`update_knowledge`, `apps/mcp/src/tools/write.ts`).
- **No deletes.** The inbox format has no delete operation.
- **Bounded inbox.** The server caps the inbox at 500 pending entries and 8 MB, refuses to touch
  an inbox over 16 MB (`apps/mcp/src/inbox.ts`); the browser accepts at most 10,000 entries per
  file (`inbox.ts`). Handled entries are listed in `appliedInbox` so they are never applied twice.
- **Save checks.** Before queueing, the server checks that the project, conversation and message
  exist and that a quoted passage appears in the message, and skips duplicates
  (`apps/mcp/src/tools/write.ts`).

### 5. Tampering with the folder on disk

- **Symbolic links.** The server resolves the folder with `realpath`; the library file may be a
  link only if its target stays inside the folder; the inbox and audit log must be plain files or
  absent, never links (`checkLibraryFile`, `assertWritableTarget`, `apps/mcp/src/paths.ts`). The
  inbox is not read through a link either (`apps/mcp/src/inbox.ts`).
- **Atomic, exclusive writes.** The server writes the inbox through a new temporary file opened
  with `wx` and mode `0600`, a lock file and a rename, and re-checks that the inbox did not change
  in between; an inbox it cannot parse is never overwritten (`apps/mcp/src/inbox.ts`). The browser
  writes the library through a temporary file and a rename where supported
  (`packages/workspace/src/sync/folder.ts`).
- **Size cap on read.** Library files over 200 MB are refused (`--max-library-mb`;
  `apps/mcp/src/library.ts`), and the library is parsed with core's validating backup import
  (`parseLibraryFile`).
- **Audit log.** One JSON line per save attempt with time, tool, outcome and ids, never content;
  mode `0600`; trimmed past 2 MB (`apps/mcp/src/audit.ts`).
- **Browser side.** Access to the folder is granted per folder by the browser and asked again
  after a restart (File System Access API; `packages/workspace/src/sync/folder.ts`).

### 6. Data leaving the device

- **No network listener.** The MCP server speaks stdio only (`StdioServerTransport` in
  `apps/mcp/src/index.ts`); the HTTP transport is a design document only
  (`apps/mcp/docs/remote-transport.md`). No native messaging host, no local HTTP server.
- **No telemetry.** No analytics or remote code in any package. The only network request the
  extension makes is the same-origin request to claude.ai for the open conversation
  (`apps/extension/src/adapters/claude.ts`). No AI provider is wired for extraction.
- **Minimal permissions.** `contextMenus` and `storage` only; content scripts on three hosts
  (`wxt.config.ts`, `packages/core/src/hosts.ts`), checked by the manifest Playwright test.

## Residual risks

| Risk | Why it remains | What reduces it |
| --- | --- | --- |
| Any local program that can read the sync folder can read the whole library | Folder sync writes plain JSON; there is no encryption | Choose a private folder, not a cloud-synced one (stated in `apps/mcp/README.md`); folder sync is off by default |
| Any local program that can write the folder can add suggestions | The inbox has no authentication | Everything lands as a suggestion the user must approve; no deletes; edits only to MCP items |
| AI clients may still follow injected instructions | Labelling is advice to the model, not enforcement | `--read-only`; write tools can only suggest; review gate |
| AI clients send what they read to their model provider | Outside YapShelf's control | Documented in PRIVACY.md; `--read-only` and not connecting a client |
| A compromised or changed provider page controls what gets saved | Capture reads the page | Content is validated and rendered as text; the page cannot call the worker beyond saving a highlight from user input |
| The browser does not cap the inbox file size before reading it | `readInbox` reads the whole file (`packages/workspace/src/sync/folder.ts`); only the entry count is limited | The server keeps it under 8 MB; a hostile local writer could only slow the user's own tab |
| Large libraries are held in memory | The search index for 1,000 conversations is about 60 MB of heap (see docs/testing.md) | Performance is measured; paging is future work |
| Capture depends on provider markup | Sites change without notice | Partial-capture warnings; data exports as a fallback; manual test plan before releases |
| Dependencies | Supply-chain risk in npm packages | Lockfile with `--frozen-lockfile` in CI, Dependabot, all licenses inventoried in docs/licenses/third-party.md |
| Not yet tested in a real browser in this release cycle | No browser in the build environment | Playwright suites and docs/qa/browser-test-plan.md must be run before release |
