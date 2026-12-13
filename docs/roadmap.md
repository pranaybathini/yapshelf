# Roadmap

Status as of December 13, 2026 (version 0.2.0, unreleased). "Done" means the code is merged and
covered by unit tests; items that also need a real browser are marked where that check has not
been run.

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Audit and monorepo | Done |
| 1 | Data model v2 and migration | Done |
| 2 | Core intelligence: search, context packages, knowledge | Done in `@yapshelf/core`; parts not yet in the UI |
| 3 | Extension, shared workspace, web app and website | Done; Gemini later |
| 4 | Folder sync and the MCP server (stdio) | Done; HTTP transport later |
| 5 | Optional cloud sync | Later, not built |
| 6 | Release readiness | In progress |

## Phase 0: audit and monorepo — done

- Repository audit: [docs/audit/repository-audit.md](audit/repository-audit.md).
- pnpm workspace with `packages/core`, `packages/ui`, `packages/workspace`, `apps/extension`,
  `apps/web`, `apps/mcp`; CI runs typecheck, lint, unit tests and build on pull requests.

## Phase 1: data model v2 — done

- Dexie version 2 adds `projects`, `projectConversations`, `items`, `memoryRevisions` and
  `activity`; `conversations` is unchanged and the database keeps the name `threadkeep`.
- Backup format v2 (`yapshelf-backup`); Threadkeep v1 backups still import.
- Details: [docs/architecture/data-model.md](architecture/data-model.md).

## Phase 2: core intelligence — done in core, partly in the UI

| Piece | Core | Used by |
| --- | --- | --- |
| `LibraryIndex` search (conversations, messages, items) | Done | Workspace, MCP |
| `buildContextPackage` | Done | Workspace (project Context tab), MCP |
| `currentDecisions`, `decisionChain` | Done | Workspace, MCP |
| `findPossibleConflicts` | Done | MCP `get_project_decisions` only; no workspace screen |
| `draftProjectMemory` | Done | Not used yet |
| `rulesExtractor`, `planExtraction` | Done (benchmarked) | Not used yet: no screen runs extraction |
| `createLlmExtractor` (provider-agnostic, validates JSON) | Done | Not used yet: no provider is wired and there is no settings UI |

Next:

- **Extraction in the workspace**: run the rules extractor on chosen conversations and show the
  results as suggestions in the review queue.
- **LLM extraction provider settings**: a settings screen to configure a provider and key, an
  explicit per-run choice of conversations, and an update to [PRIVACY.md](../PRIVACY.md) before
  it ships. Off by default.
- A "Draft memory" action that uses `draftProjectMemory`, and a workspace view of possible
  decision conflicts.

## Phase 3: extension, workspace, web app, website — done

- Extension: capture from ChatGPT and Claude, partial-capture warnings, four highlight types from
  the context menu, the inline Highlight button and the `highlight-selection` command,
  jump-to-message on the live site, popup project assignment, backup reminder.
- Shared workspace (`@yapshelf/workspace`) mounted in the extension's library page and at `/app`.
- Website with user docs, privacy policy and changelog.
- Playwright suites exist for both apps; they were not run in the cloud build environment (no
  browser). Run them locally before a release.

Later:

- **Gemini adapter** (capture and export import). Needs a new content-script match, which means
  an update to the permissions docs and the privacy policy.
- **Firefox**: WXT can build for Firefox, but folder sync relies on `showDirectoryPicker`, which
  Firefox does not offer, and the manifest and tests have not been checked there.

## Phase 4: folder sync and MCP — done (stdio)

- Folder sync shared by both hosts (`packages/workspace/src/sync`), inbox applied as suggested
  items.
- `yapshelf-mcp` with read tools, suggest-only write tools, resources, prompts, read-only mode
  and an audit log. See [apps/mcp/README.md](../apps/mcp/README.md).

Later:

- **HTTP transport** (Streamable HTTP on loopback with per-client tokens). Designed, not built:
  [apps/mcp/docs/remote-transport.md](../apps/mcp/docs/remote-transport.md).
- Publishing the server to npm (the workspace's Connections page already shows the intended
  `npx` command and says it is not released yet).

## Phase 5: optional cloud sync — later, not built

No code exists. If built, it must be off by default, end-to-end encrypted or clearly explained,
and described in the privacy policy before it ships. Until then, backups and folder sync move a
library between browsers.

## Phase 6: release readiness — in progress

Done:

- Open-source documents: README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, PRIVACY, CHANGELOG,
  issue and pull request templates.
- Threat model: [docs/security/threat-model.md](security/threat-model.md).
- Manual browser test plan: [docs/qa/browser-test-plan.md](qa/browser-test-plan.md).

Open:

- **License**: the owner decides; see [docs/license-decision.md](license-decision.md).
- Run the Playwright suites and the manual test plan on a real machine, on the live sites.
- Replace placeholders: the website's public address (`YAPSHELF_SITE_URL`) and the GitHub
  repository address in `apps/web/src/site/config.ts` and `.github/ISSUE_TEMPLATE/config.yml`.
- **Chrome Web Store listing**: draft in [docs/store-listing.md](store-listing.md); needs
  screenshots, a public privacy policy address and the owner's submission.
