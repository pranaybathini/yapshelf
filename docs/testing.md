# Testing

| Layer | Command | What it covers |
| --- | --- | --- |
| Types and lint | `pnpm typecheck && pnpm lint` | Strict TypeScript, React hook rules, no stray console logs |
| Unit | `pnpm test` | Export parsers (branches, hidden and tool messages, broken entries), page adapters against fixture HTML, the conversation schema and merge rule, Markdown output, zip import and export, IndexedDB storage, search, and the worker's save logic |
| Browser | `pnpm build && pnpm e2e` | The built extension loaded in Chromium: manifest permissions, saving from the popup on ChatGPT and Claude pages, refusal while a reply is streaming, unsupported tabs, import, search, filters, Markdown download, delete, export and re-import, and selection to Markdown |

## On GitHub

The `CI` workflow runs typecheck, lint, unit tests, build and the store zip on pull requests
only. The browser tests are in the `Browser tests` workflow, which runs only when started by
hand from the Actions tab. Run it before each release.

## How the browser tests stay offline

`e2e/fixtures.ts` launches Chromium with the built extension and routes every `http(s)` request.
Tests answer requests for chatgpt.com and claude.ai with recorded fixture pages from
`tests/fixtures/data.ts`; every other request is aborted. The real sites are never contacted.

To use a specific Chrome build, set `CHROME_PATH` to a Chrome for Testing binary. Set `HEADED=1`
to watch the run.

## What the tests cannot prove

- The fixtures copy the structure of the ChatGPT and Claude pages as of December 2026. When either
  site changes its markup or data format, capture can break even though the tests pass. Test on
  the live sites before each release.
- The right-click menu cannot be clicked by Playwright, so the browser tests check the page half
  of a clip and the unit tests check saving it.
- Very large real exports (thousands of conversations) are covered by a synthetic performance
  test, not by a real export.
