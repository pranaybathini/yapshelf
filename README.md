# Threadkeep

A Chrome extension that saves, searches and exports your ChatGPT and Claude conversations.
Everything stays in your browser: no account, no server, no analytics.

## What it does

- **Save the open conversation** from the toolbar popup, or press Alt+Shift+S.
- **Import your whole history** from the official ChatGPT or Claude data export (`.zip` or `conversations.json`).
- **Clip a passage**: select text on ChatGPT or Claude, right-click, "Save selection to Threadkeep".
- **Search** every saved conversation, and filter by ChatGPT, Claude or clips.
- **Export** one conversation as Markdown, copy it, or download everything as a `.zip` of Markdown
  files with a JSON backup that Threadkeep can import again.

Supported sites: `chatgpt.com`, `chat.openai.com` and `claude.ai`.

## How capture works

Saving never pulls your history in bulk and never reads cookies or tokens. For the open chat,
Threadkeep reads, in this order:

1. Claude only: the same conversation data the page itself loads, for that one conversation.
2. Stable page attributes (message roles and ids), never generated class names.

If a reply is still being written, or any message comes out empty, nothing is saved and you
see why. See [docs/SPEC.md](docs/SPEC.md) for the full design.

## Develop

Requires Node 22 and pnpm 10.

```sh
pnpm install
pnpm dev            # opens Chrome with the extension loaded and hot reload
pnpm build          # production build in .output/chrome-mv3
pnpm zip            # store-ready zip in .output/
```

Load the build by hand: open `chrome://extensions`, turn on Developer mode, choose
"Load unpacked" and pick `.output/chrome-mv3`.

## Test

```sh
pnpm typecheck && pnpm lint
pnpm test           # unit tests (parsers, adapters, storage, search, export)
pnpm build && pnpm e2e   # real Chromium with the built extension loaded
pnpm check          # all of the above
```

The browser tests serve recorded copies of the ChatGPT and Claude pages through request
routing and block every other request, so they never reach the real sites. See
[docs/testing.md](docs/testing.md).

## Project layout

```
src/core/         schema, storage (Dexie), search (MiniSearch), Markdown, export/import parsers, worker service
src/adapters/     per-site capture for ChatGPT and Claude
src/entrypoints/  background worker, content script, popup, library page
tests/unit/       Vitest tests and fixtures
e2e/              Playwright tests with the extension loaded
docs/             spec, privacy policy, store listing draft, testing notes
```

## Store submission

The listing text, permission justifications and data disclosures are drafted in
[docs/store-listing.md](docs/store-listing.md). The privacy policy is in
[docs/privacy-policy.md](docs/privacy-policy.md) and needs a public URL before submitting.
