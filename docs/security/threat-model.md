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
- **Content-script requests.** Supported top-level tabs can save highlights, request the prompt
  menu, report prompt use and request an automatic save. The worker checks the auto-save
  preference and excludes incognito tabs. Prompt insertion exposes the filled text to the site.
  See `apps/extension/src/core/protocol.ts` and `apps/extension/src/entrypoints/background.ts`.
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
- **Limited write power.** Even a fully steered client can only *suggest* knowledge, and arrange the library in ways you can
  undo (next section).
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
- **Changes that do not wait.** Links, tags, groups, stars, projects, prompts and diagrams are applied without a review
  (`packages/core/src/ai-changes.ts`). Each is listed under Connections with the name the client gave itself and an Undo
  that touches only what the step changed. A link in a note goes on a last line that starts with `Related:`; the rest of the
  note is never edited, and a link in your own words is not taken out. The worst a steered client can do here is untidy: wrong
  tags or links, up to 100 chats in one step, all listed and undoable. The words of a diagram and a prompt are shown as text;
  a box may only link to something in the library.
- **No deletes.** The inbox format has no operation that deletes or archives.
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
  (see [future HTTP transport](#future-http-transport)). No native messaging host, no local HTTP server.
- **Network access.** No analytics or remote code. Capture can request the open conversation
  from Claude and fetch images from supported hosts. The optional installed model runs locally.
  See [permissions](../permissions.md) for the image export allowlist.
- **Permissions.** `contextMenus`, `storage` and `unlimitedStorage`, content scripts on eight hosts and optional
  image access on three hosts. Verify against the built manifest before release.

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

## Future HTTP transport

Status: **not built**. Today the server speaks stdio only, which means the only programs that
can use it are the ones the user configured to launch it. This note is the design to follow if
an HTTP transport is added later (for clients that cannot launch a local process, or for one
long-running server shared by several apps on the same machine).

The goal is that turning HTTP on adds no exposure beyond "a program on this computer that holds
a token the user issued can read (and, if allowed, suggest into) the library".

### Transport

- MCP **Streamable HTTP** (`StreamableHTTPServerTransport` from `@modelcontextprotocol/sdk`),
  one endpoint, `POST /mcp` plus `GET /mcp` for the server-to-client stream. No legacy SSE
  transport.
- Off by default. Enabled with an explicit flag, e.g. `yapshelf-mcp --library <folder> --http`,
  never by a config file found on disk alone.
- **Bind to `127.0.0.1` only** (and `::1` if asked). Refuse `0.0.0.0`, `::` and any
  non-loopback address with an error; there is no option to override this. Remote access, if
  ever wanted, goes through the user's own SSH tunnel, not through us.
- Default port chosen by the OS (`port 0`) and printed to stderr, or a fixed port the user
  passes. Refuse to start if the port is taken; never fall back to another one silently.
- Stateful sessions with server-generated, unguessable session ids (`crypto.randomUUID()`), an
  idle timeout (15 minutes) and a cap on concurrent sessions (e.g. 8).

### Authentication: per-client tokens

- Every request must carry `Authorization: Bearer <token>`. No token, no access: there is no
  anonymous mode, not even for `initialize` or `tools/list`.
- Tokens are created by the user, per client: `yapshelf-mcp token create --name "Cursor" --scope read`.
  The command prints the token once. 32 random bytes, base64url, prefixed `ysk_` so secret
  scanners can recognise it.
- Stored as SHA-256 hashes (with the name, scopes, created-at and last-used-at) in a
  `yapshelf-mcp-tokens.json` file with mode `0600`, next to the library but **outside** the
  synced folder's library/inbox files. Token comparison uses `crypto.timingSafeEqual` on the
  hashes.
- **Scopes:** `read` (search, get, resources, prompts) and `write` (the save tools, which still
  only append suggestions to the inbox). A token without `write` sees no write tools in
  `tools/list` and gets `403` if it calls one anyway. A global `--read-only` overrides every
  token.
- **Revocation:** `yapshelf-mcp token list` and `token revoke <name>`. The server re-reads the
  token file when it changes (same mtime/size check as the library), so a revoked token stops
  working on its next request without a restart, and its open sessions are closed.
- Optional expiry per token (`--expires 30d`).
- Tokens never appear in logs, errors or the audit log; the audit log records the token's
  *name*.

### Browser attacks: Origin checks and DNS rebinding

A web page in the user's browser can send requests to `127.0.0.1`. Defences, all required:

- **Host header allow-list:** accept only `Host: 127.0.0.1:<port>`, `localhost:<port>` and
  `[::1]:<port>`. Anything else (a rebinding domain resolving to 127.0.0.1) gets `421`. The SDK
  transport's `enableDnsRebindingProtection` with `allowedHosts` does this; turn it on.
- **Origin check:** requests that carry an `Origin` header are refused (`403`) unless the origin
  is on an explicit allow-list the user configured (empty by default). MCP clients that are
  native apps send no `Origin`.
- **No CORS:** never send `Access-Control-Allow-Origin: *` or reflect the request origin.
  Preflight (`OPTIONS`) requests get `403` unless the origin is allow-listed, and then only the
  needed methods and headers are allowed, without credentials.
- Bearer tokens (not cookies) mean a page cannot ride on ambient credentials; together with the
  Host and Origin checks this closes CSRF.
- Reject requests whose `Content-Type` is not `application/json` for `POST`.

### Limits

- **Rate limits** per token: e.g. 60 requests per minute for reads, 20 saves per hour for
  writes (token bucket in memory). Over the limit: `429` with `Retry-After`.
- Request body cap (1 MB), header size cap, request timeout (30 s), and the same output caps the
  stdio tools already have (`maxChars`, `limit`).
- Failed authentication is rate limited per remote address with exponential backoff, and five
  failures in a minute are logged once (not per request).

### Audit log

The existing `yapshelf-mcp-audit.log` gains, for HTTP:

- one line per write attempt, as today (time, tool, outcome, ids), plus the token name and
  session id;
- one line per session start and end, per token created or revoked, and per refused request
  (auth failure, Origin/Host refusal, rate limit), with the reason;
- never request bodies, tool arguments, library content or token values.

### What stays the same

- The server still never writes `yapshelf-library.json`, and writes reach the library only as
  suggestions through the inbox.
- Library content returned over HTTP is labelled as untrusted data exactly as over stdio.
- No telemetry, no outbound connections.

### Tests to write with it

Binding refuses non-loopback addresses; requests without a token, with a revoked token and with a
read token calling a write tool are refused; `Host: evil.example` and a foreign `Origin` are
refused; no CORS headers on any response; rate limits trigger; token values never appear in logs
or the audit log; revoking a token closes its session.
