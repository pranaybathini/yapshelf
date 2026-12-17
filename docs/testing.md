# Testing

## Layers

| Layer | Command | Runs where | What it covers |
| --- | --- | --- | --- |
| Types and lint | `pnpm typecheck && pnpm lint` | Anywhere | Strict TypeScript in every package; ESLint with React hook rules and no stray `console.log` |
| Unit | `pnpm test` | Anywhere (Node) | Pure logic in every package: schemas and merge rules, export parsers, Markdown, search, context packages, extraction rules and LLM output parsing, decisions, the inbox rules, page adapters against fixture HTML, the worker's message validation, MCP formatting |
| Integration | `pnpm test` (same run) | Anywhere | IndexedDB through `fake-indexeddb` (repository, v1 → v2 migration, backups, folder sync with an in-memory folder) and React screens in `happy-dom` (workspace, UI components, website pages) |
| MCP over stdio | `pnpm --filter @yapshelf/mcp test` | Anywhere | `apps/mcp/tests/cli.test.ts` builds the server, starts it as a child process and talks MCP to it over stdin/stdout |
| Performance bench | `pnpm --filter @yapshelf/core bench` | Anywhere | Search, context packages and knowledge functions on a synthetic 1,000-conversation library |
| Browser (Playwright) | `pnpm build && pnpm e2e` | A machine with Chromium | The built extension in Chromium and the built website; see below |
| Manual | [qa/browser-test-plan.md](qa/browser-test-plan.md) | Your machine, live sites | Everything Playwright cannot reach: live ChatGPT and Claude pages, context menus, folder permission prompts, real MCP clients |

Unit and integration counts from the last `pnpm test` run (all passing):

| Package | Test files | Tests |
| --- | --- | --- |
| `@yapshelf/core` | 18 | 133 |
| `@yapshelf/ui` | 5 | 196 |
| `@yapshelf/workspace` | 6 | 46 |
| `@yapshelf/extension` | 7 | 63 |
| `@yapshelf/web` | 6 | 73 |
| `@yapshelf/mcp` | 5 | 48 |
| **Total** | **47** | **559** |

Run one package with `pnpm --filter <name> test`, one file with
`pnpm --filter <name> exec vitest run tests/unit/inbox.test.ts`.

## Performance bench

`pnpm --filter @yapshelf/core bench` (`packages/core/bench/library.perf.ts`) builds a synthetic
library of 1,000 conversations, 30,000 messages, 5,000 items and 20 projects and times the core
functions. Results from one run on December 13, 2026 (4 vCPU Intel Xeon @ 2.10 GHz, 16 GB RAM,
Node 22.23.5, Linux x64; heap measured after forced GC):

| Measurement | Result |
| --- | --- |
| Generate the synthetic library | 295 ms, heap +19.8 MB |
| Snapshot as JSON (what folder sync writes) | 13.0 MB, stringify 50 ms |
| Build `LibraryIndex` (36,000 documents), median of 4 | 1,161 ms (runs: 1,161 / 1,278 / 1,258 / 1,120 ms) |
| Heap of one index | +60.8 MB |
| Query latency over 1,250 queries (50 queries × 5 filters × 5 runs) | median 3.04 ms, p95 14.68 ms, max 64.03 ms |
| Average hits per unfiltered query | 1,626 |
| Upsert one conversation into the index | 3.15 ms |
| Build `LibraryView` | 2.97 ms |
| Context package, largest project (92 conversations, 456 items) | none 18.20 ms, excerpts 20.69 ms, full 26.62 ms (median); excerpts package 23,888 chars, truncated |
| `draftProjectMemory` | 3.43 ms |
| `currentDecisions` (all) | 2.84 ms, 1,678 decisions |
| `findPossibleConflicts` (all) | 27.23 ms, 226 pairs |
| `planExtraction` with the rules extractor, 1,000 conversations | 384 ms, 12,468 new items, 4 duplicates |

Timings vary between machines and runs; compare against a run on the same machine.

## Browser tests (Playwright)

| Suite | Specs | What it does |
| --- | --- | --- |
| `apps/extension/e2e` | `extension.spec.ts`, `yapshelf.spec.ts` | Loads the built extension (`.output/chrome-mv3`) into a fresh Chromium profile. Checks the manifest's permissions; saving ChatGPT and Claude chats from the popup; refusal while a reply is streaming; unsupported tabs; import, search, filters, Markdown download, delete, export and restore; selection to Markdown; the YapShelf name; creating a project from the popup; saving a passage as a decision and jumping to it in the library; the backup reminder and how a backup hides it; backup and folder-sync settings; old library addresses. |
| `apps/web/e2e` | `navigation.spec.ts`, `theme.spec.ts`, `app-demo.spec.ts` | Serves the built site with `vite preview` on 127.0.0.1:4173. Checks that every request stays on the site, navigation and docs pager, skip link, no sideways scroll at 360px, the 404 page, copy buttons, theme toggle and memory, and the `/app` workspace: demo data load and removal, keyboard search, importing a Claude export, backup and folder-sync settings. |

The extension suite never contacts the real sites: `apps/extension/e2e/fixtures.ts` routes every
request, answers chatgpt.com and claude.ai with recorded pages from the test fixtures, and
aborts everything else.

Run locally:

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium   # once
pnpm build
pnpm e2e                    # both suites
pnpm --filter @yapshelf/extension e2e   # one suite
```

`CHROME_PATH=/path/to/chrome` uses a specific Chrome for Testing build; `HEADED=1` shows the
browser.

These suites were **not run in the cloud build environment** used for this version, because no
browser is installed there and downloading one is not allowed. Run them on your machine before a
release.

## On GitHub

The `CI` workflow (`.github/workflows/ci.yml`) runs on pull requests: install with the frozen
lockfile, typecheck, lint, unit tests, build and the store zip. The `Browser tests` workflow
(`browser-tests.yml`) runs both Playwright suites and is started by hand from the Actions tab;
run it before each release.

## When a site changes its page

The sites change their markup without notice. Four things limit the damage:

- **Coverage check** (`adapters/coverage.ts`). After reading a page, the saved text is compared with
  the text the chat area shows. A copy holding under 70% gets a warning in the popup. It knows
  nothing about a site's markup, so it works after a change.
- **Fallback reader** (`adapters/structure.ts`). When the known selectors match nothing, turns are
  read from the screen-reader labels ("You said:", "ChatGPT said:"). The copy is saved with the
  warning that it was read with a backup method. With no labels either, saving stops with an error.
- **Other ways, in the popup.** After a failed save the popup offers saving the selected text,
  importing the data export, and **Copy page layout report**: an outline of the page's structure
  (tag and attribute names, no text, no ids) to paste into a bug report. To fix a break, add that
  outline as a fixture and update the adapter.
- **The canary**, run by hand about weekly, because it needs your own login:

  ```sh
  pnpm --filter @yapshelf/extension build
  pnpm canary --login        # once: sign in to both sites in a separate Chrome profile
  CANARY_CHATGPT_URL=https://chatgpt.com/c/<id> CANARY_CLAUDE_URL=https://claude.ai/chat/<id> pnpm canary
  ```

  It saves a test chat on each site, compares the saved message count with the page's own labels,
  and prints counts and warnings, never chat text. It exits with 1 when something differs and
  writes a layout report for the failing site. Keep a test chat of 20+ messages with code and a
  picture on each site. It is not run in CI: that would put real logins in CI. It has been
  written and its argument checks run, but not yet run against the live sites.

Selectors are never downloaded from a server: that would break the no-network promise and the
store's rules on remote code. A selector fix ships as a normal update.

## What the tests cannot prove

- The fixtures copy the structure of the ChatGPT and Claude pages as of December 2026. When a
  site changes its markup or data, capture can break while the tests still pass. Test on the live
  sites before each release (the manual plan covers this).
- Playwright cannot click Chrome's right-click menu or the keyboard command, so the browser
  tests drive the page half of a highlight and the unit tests cover the worker half.
- The folder picker and its permission prompt cannot be automated; folder sync is covered by
  integration tests with an in-memory folder and by the manual plan.
- Real MCP clients (Claude Desktop, Claude Code) are covered only by the manual plan; the stdio
  test uses the SDK's client.
- Very large real exports are covered by the synthetic bench, not by a real export.
