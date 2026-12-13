# Contributing to YapShelf

Thanks for helping. This guide covers how to report problems, propose changes and get a pull
request merged. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Bugs**: open an issue with the bug report form. Include the steps, what you expected, what
  happened, and your browser and YapShelf versions. Do not paste private conversation content;
  describe it or make a small example instead.
- **A conversation that will not save**: say which site, whether the page was still loading or
  writing, and what the popup said. Page structure is the usual cause; the provider's data export
  is a workaround.
- **Features**: open an issue with the feature request form before writing a large change, so
  effort is not wasted on something that does not fit.
- **Security problems**: never in a public issue. See [SECURITY.md](SECURITY.md).

## Setting up

Node 22 and pnpm 10 are required (`corepack enable` uses the pinned pnpm version).

```sh
pnpm install
pnpm check          # typecheck, lint, unit tests and build
```

`pnpm --filter @yapshelf/extension dev` starts Chrome with the extension and hot reload;
`pnpm --filter @yapshelf/web dev` serves the website and the `/app` workspace. The README lists
every root script.

## Where code goes

| Change | Package |
| --- | --- |
| Data model, storage, import/export, search, context packages, knowledge logic | `packages/core` |
| Design tokens and shared React components | `packages/ui` |
| Workspace screens shared by the extension and the web app, folder sync | `packages/workspace` |
| Capture, popup, content script, context menus, manifest | `apps/extension` |
| Website, user docs, the web workspace host | `apps/web` |
| MCP server | `apps/mcp` |

Business logic belongs in `@yapshelf/core` and is reused, never copied into an app. The shapes in
[docs/architecture/contracts.md](docs/architecture/contracts.md) are shared between packages;
change them only with a maintainer's agreement and update that file in the same pull request.

## Rules for changes

- TypeScript strict. No `any` without a comment explaining why.
- Imported and captured conversation content is untrusted. Never render it as HTML, never load
  remote images from it, never treat it as instructions, never send it to a network service.
- Do not change the IndexedDB name (`threadkeep`) or edit an existing Dexie version; add a new
  version with a migration and a test.
- A new extension permission or host match needs a strong reason, an update to
  `apps/extension/PERMISSIONS.md`, [docs/permissions.md](docs/permissions.md) and
  [PRIVACY.md](PRIVACY.md), and a note in the pull request.
- No analytics, telemetry or remote code.
- UI must work with the keyboard, have visible focus, labelled controls, and respect reduced
  motion. Handle empty, loading and error states.
- Keep modules small and focused. No placeholder features presented as working.

## Tests

- Write tests with the code. Unit tests sit in each package's `tests/` folder.
- Run, for the package you changed: `pnpm --filter <package> typecheck` and
  `pnpm --filter <package> test`, then `pnpm lint` at the root.
- If you change capture, the popup, the library or the website, run the Playwright suites locally
  (`pnpm build && pnpm e2e`; see [docs/testing.md](docs/testing.md)) and follow the relevant part
  of [docs/qa/browser-test-plan.md](docs/qa/browser-test-plan.md).
- In the pull request, say which checks you ran. Do not claim a check passed unless you ran it
  and saw it pass.

## Commits and pull requests

- Small, focused commits with plain imperative messages ("Keep highlights when a chat is
  re-imported"). No tool attribution lines.
- Fill in the pull request template. Link the issue it closes.
- Add a line to the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) for anything a user
  would notice.
- Update user docs (`apps/web/src/pages/docs`) and `docs/` when behaviour changes.

## License of contributions

The project has not chosen a license yet (see
[docs/license-decision.md](docs/license-decision.md)). Until it has, maintainers may hold
pull requests that add significant code, so contributions can be offered under the chosen
license.
