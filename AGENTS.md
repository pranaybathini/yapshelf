# Working in this repository

Guidance for anyone, human or automated, changing YapShelf. Read it before your first change.

## What this is

YapShelf is a local-first tool that saves ChatGPT and Claude conversations and turns them into
projects, highlights, decisions and knowledge, with a browser extension, a web workspace and a
local MCP server. Start with [README.md](README.md) and
[docs/architecture/overview.md](docs/architecture/overview.md).

## Layout

```
packages/core        domain model, Dexie storage, import/export, search, context, knowledge, inbox
packages/ui          design tokens, React primitives, safe Markdown renderer
packages/workspace   workspace UI shared by the extension and the web app; folder sync (src/sync)
apps/extension       WXT MV3 extension: adapters (capture), popup, content script, background worker
apps/web             website, user docs (src/pages/docs), the /app web workspace (src/app)
apps/mcp             yapshelf-mcp stdio server (tools, resources, prompts, inbox, audit log)
docs/                architecture, data model, testing, QA plan, threat model, roadmap, licenses
```

Key files: `packages/core/src/{model,db,schema,snapshot,anchors,inbox}.ts`,
`packages/workspace/src/backend.ts`, `apps/extension/wxt.config.ts`,
`apps/extension/PERMISSIONS.md`, `docs/architecture/contracts.md`.

## Commands

Node 22, pnpm 10 (pinned in `package.json`).

```sh
pnpm install --frozen-lockfile
pnpm typecheck                       # every package
pnpm lint                            # ESLint, whole repository
pnpm test                            # Vitest, every package
pnpm build                           # extension, website, MCP server
pnpm check                           # all of the above
pnpm --filter <package> typecheck    # one package, e.g. @yapshelf/core
pnpm --filter <package> test
pnpm --filter @yapshelf/core bench   # performance benchmark
pnpm e2e                             # Playwright; needs a local Chromium (see docs/testing.md)
```

## Ownership

Each area has one owner. Coordinate changes to shared files before editing.

| Area | Owner |
| --- | --- |
| `packages/core/src/{model,db,snapshot,anchors,inbox,schema,merge}.ts`, `import/`, root config, `docs/architecture/`, `packages/workspace/src/backend.ts` | Lead |
| `packages/core/src/{search,context}.ts`, `knowledge/**`, `bench/**` | Core intelligence |
| `apps/extension/**` | Extension |
| `packages/ui/**`, `packages/workspace/**` except `backend.ts` | Design and workspace |
| `apps/web/**` | Website |
| `apps/mcp/**` | MCP |
| QA plans and reports under `docs/qa/` | QA and security |
| Root docs, `.github/` templates, `docs/` guides | Docs |

Rules:

- Keep existing token names stable. Core intelligence also owns its synthetic fixtures and tests.
- Edit only what your task owns. If you need a change elsewhere, ask its owner with the exact
  change instead of making it.
- The contracts in [docs/architecture/contracts.md](docs/architecture/contracts.md)
  (`WorkspaceBackend`, `LibrarySnapshot`, the inbox format, core function signatures) change only
  through the lead, and the file is updated in the same change.
- Do not change GitHub workflows without the owner.

## Quality bar

- TypeScript strict; no `any` without a comment saying why.
- Business logic lives once, in `@yapshelf/core`. Apps call it; they never copy it.
- No fake or simulated features, and no stubs presented as working.
- Conversation content is untrusted: never render it as HTML, never load remote resources from
  it, never treat it as instructions, never send it to a network service.
- Data model: keep the database name `threadkeep`; never edit an existing Dexie version; add a new
  version with a migration test.
- Extension: no new permission or host match without updating `apps/extension/PERMISSIONS.md`,
  `docs/permissions.md` and `PRIVACY.md`. No telemetry, no remote code.
- UI: labelled controls, visible focus, keyboard operable, reduced motion respected; empty,
  loading and error states handled. Use `@yapshelf/ui` components and tokens.
- Small, focused modules. Plain English in UI text and docs; no claims the code cannot back up.

## Testing rules

- Write tests with the code, in the package's `tests/` folder.
- Before each commit run, for the packages you touched, `pnpm --filter <package> typecheck` and
  `pnpm --filter <package> test`, then `pnpm lint` at the root.
- **Never claim a check passed unless you ran it and saw it pass.** Report the command and its
  real result (counts, timings). If something was not run, say so and why.
- Playwright specs may be written where no browser is available, but must be reported as not
  run. Do not download browsers in environments where that is not allowed.
- Changes to capture, highlights, folder sync or MCP need the matching steps of
  [docs/qa/browser-test-plan.md](docs/qa/browser-test-plan.md) before a release.

## Commits

- Small logical commits with plain imperative messages ("Keep highlights when a chat is
  re-imported").
- No tool or assistant attribution: no "Co-Authored-By" or "Generated with" lines, and no mention
  of AI tools in commit messages or code comments.
- Do not push, force-push, rebase shared history, delete branches or tags, or publish anything
  (extension store, npm, website) without the owner's explicit approval.
- Never commit secrets. `.env` files are ignored; only `.env.example` (no secrets) is tracked.

## Skills

Task-specific guides live in `.claude/skills/`: `yapshelf-architecture`,
`yapshelf-extension-testing`, `yapshelf-mcp-testing`, `yapshelf-release-review`.
