---
name: yapshelf-extension-testing
description: Use when testing the YapShelf browser extension - running its unit tests, building and loading it unpacked, running the Playwright suite, updating ChatGPT or Claude page fixtures after a site change, or checking capture, highlights, jump-to-message, the popup or the manifest.
---

# Testing the YapShelf extension

## Unit and integration (no browser)

```sh
pnpm --filter @yapshelf/extension typecheck
pnpm --filter @yapshelf/extension test       # Vitest: adapters on fixture HTML, protocol, service, prefs, links
pnpm lint
```

Tests are in `apps/extension/tests/unit`. The recorded ChatGPT and Claude pages and exports used
by both the unit tests and Playwright live in `packages/core/tests/fixtures/data.ts`, imported as
`@yapshelf/core/testing/data`.
Core logic the extension relies on (schema, repository, anchors, inbox) is tested in
`packages/core/tests/unit`; run `pnpm --filter @yapshelf/core test` when you touch it.

## Build and load

```sh
pnpm --filter @yapshelf/extension build      # → apps/extension/.output/chrome-mv3
pnpm --filter @yapshelf/extension dev        # Chrome with hot reload
pnpm --filter @yapshelf/extension zip        # store zip in .output/
```

Load unpacked: `chrome://extensions` → Developer mode → Load unpacked →
`apps/extension/.output/chrome-mv3`.

Check the manifest after every build: `permissions` must be exactly
`["contextMenus", "storage", "unlimitedStorage"]`, no `host_permissions`, content-script matches
`chatgpt.com`, `chat.openai.com`, `claude.ai` only. If that changes, update
`apps/extension/PERMISSIONS.md`, `docs/permissions.md` and `PRIVACY.md`.

## Playwright (needs a local Chromium)

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium   # once
pnpm --filter @yapshelf/extension build
pnpm --filter @yapshelf/extension e2e
```

- Specs: `apps/extension/e2e/extension.spec.ts`, `yapshelf.spec.ts`; fixtures in
  `apps/extension/e2e/fixtures.ts` load the built extension into a fresh profile and route every
  request (chat sites get recorded pages, everything else is aborted).
- `CHROME_PATH=/path/to/chrome` for a specific build; `HEADED=1` to watch.
- If no browser is available (or downloading one is not allowed), write the spec but report it
  as **not run**. Never claim it passed.

Playwright cannot click Chrome's context menu, press extension commands, or answer the folder
picker; those are in the manual plan.

## Manual checks on the live sites

Follow `docs/qa/browser-test-plan.md`, at least sections 1–4 (capture, partial capture,
highlights, jump to message) on both chatgpt.com and claude.ai, and 12–13 if you touched the
popup or folder sync. Use conversations with nothing private in them.

## When a provider changes its page

1. Reproduce on the live site and note the popup's message.
2. Add a sanitised copy of the new markup (no personal content) to
   `packages/core/tests/fixtures/data.ts` (owned by the lead: ask for the change) and a failing
   test in `apps/extension/tests/unit/adapters.test.ts`.
3. Fix the adapter in `apps/extension/src/adapters/{chatgpt,claude}.ts` using stable attributes,
   never generated class names. Keep the partial-capture warnings working.
4. Run unit tests, the Playwright suite and manual sections 1–2.
