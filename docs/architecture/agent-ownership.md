# Workstream ownership

Work was split so no two workstreams edit the same files. Each workstream ran in its own git
worktree and branch; the engineering lead reviewed and merged.

| Workstream | Owns | Must not edit |
| --- | --- | --- |
| Lead / architect | `packages/core/src/{model,db,snapshot,anchors,inbox,schema,merge}.ts`, `import/`, root config, `docs/architecture/`, `packages/workspace/src/backend.ts`, integration, final review | — |
| Core intelligence | `packages/core/src/{search,context}.ts`, `packages/core/src/knowledge/**`, `packages/core/bench/**`, `packages/core/tests/fixtures/synthetic.ts`, their tests | lead-owned core files (request changes) |
| Extension | `apps/extension/**` | packages (request changes) |
| Design + workspace | `packages/ui/**` (except token names), `packages/workspace/**` except `backend.ts` | apps |
| Website | `apps/web/**` | packages |
| MCP | `apps/mcp/**` | packages |
| QA / security | tests and reports under `docs/qa/`; fixes go back to the owner | product code |
| Open source / docs | root docs, `.github/` templates, `docs/` user guides | product code |

## Rules

- Contracts first: `WorkspaceBackend`, `LibrarySnapshot`, the inbox format and the core
  function signatures in `docs/architecture/contracts.md` were fixed before parallel work.
- No workstream claims a test passed without running it.
- Small commits in the owner's branch; the lead merges and runs the full suite after each merge.
