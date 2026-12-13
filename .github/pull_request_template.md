## What and why

<!-- What does this change do, and why? Link the issue it closes: "Closes #123". -->

## How it was checked

<!-- List the commands you ran and their results. Only list checks you actually ran. -->

- [ ] `pnpm --filter <package> typecheck`
- [ ] `pnpm --filter <package> test`
- [ ] `pnpm lint`
- [ ] `pnpm build && pnpm e2e` (if capture, the popup, the workspace or the website changed)
- [ ] Manual steps from `docs/qa/browser-test-plan.md` (which ones):

## Checklist

- [ ] Business logic lives in `@yapshelf/core`, not duplicated in an app.
- [ ] Conversation content is still treated as untrusted (no raw HTML, no remote loads, no instructions followed).
- [ ] No new permission or host match, or `apps/extension/PERMISSIONS.md`, `docs/permissions.md` and `PRIVACY.md` are updated.
- [ ] No change to an existing Dexie version or the database name; migrations have tests.
- [ ] User-facing change noted in `CHANGELOG.md` under Unreleased, and user docs updated.
- [ ] UI works with the keyboard, has labels and visible focus, and handles empty, loading and error states.
