# Third-party licenses

Inventory of the production dependencies YapShelf ships, made on December 18, 2026 with
`pnpm licenses list --prod --json` at the repository root (pnpm 10.28) and the `dependencies`
of each `package.json`. Development tools (TypeScript, Vite, WXT, Vitest, Playwright, ESLint and
their dependencies) are not shipped and are not listed.

Regenerate before a release:

```sh
pnpm licenses list --prod            # table
pnpm licenses list --prod --json     # for scripts
```

## Summary

210 production packages in total (direct and transitive, all workspace packages together):

| License | Packages |
| --- | --- |
| MIT | 189 |
| ISC | 9 |
| BSD-3-Clause | 2 |
| OFL-1.1 (fonts) | 6 |
| [GSAP Standard License](https://gsap.com/standard-license/) | 1 |
| Apache-2.0 | 1 (`dexie`) |
| BSD-2-Clause | 1 |
| BSD-2-Clause AND MIT | 1 (`@mixmark-io/domino`) |

YapShelf itself is GPL-3.0-or-later. Dependencies are listed individually above. No LGPL, AGPL,
MPL, EPL or unknown licenses were reported.

## Direct production dependencies

| Package | Version | License | Used by | Shipped how |
| --- | --- | --- | --- | --- |
| `dexie` | 4.4.7 | Apache-2.0 | core, workspace, extension | Bundled into the extension and the web app |
| `fflate` | 0.8.4 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `minisearch` | 7.2.0 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `zod` | 4.6.7 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `react`, `react-dom` | 19.3.1 | MIT | ui, workspace (peer), extension, web | Bundled |
| `react-markdown` | 10.1.0 | MIT | ui | Bundled |
| `remark-gfm` | 4.0.1 | MIT | ui | Bundled |
| `lucide-react` | 1.91.0 | ISC | ui, workspace | Bundled (only the icons used) |
| `@fontsource-variable/figtree` | 5.3.1 | OFL-1.1 | ui, web | Bundled fonts |
| `@fontsource-variable/fraunces` | 5.3.2 | OFL-1.1 | ui, web | Bundled fonts |
| `@fontsource-variable/geist`, `@fontsource-variable/jetbrains-mono` | 5.3.1 | OFL-1.1 | ui | Bundled fonts |
| `gsap` | 3.15.1 | GSAP Standard License | web | Bundled |
| `lenis` | 1.3.30 | MIT | web | Bundled |
| `three` | 0.134.0 | MIT | web | Bundled |
| `vanta` | 0.5.24 | MIT | web | Bundled |
| `@fontsource-variable/inter` | 5.3.2 | OFL-1.1 | ui, web | Font files copied into the extension and web builds |
| `@fontsource-variable/source-serif-4` | 5.3.2 | OFL-1.1 | ui, web | Font files copied into the extension and web builds |
| `turndown` | 7.2.5 | MIT | extension | Bundled into the content script |
| `turndown-plugin-gfm` | 1.0.2 | MIT | extension | Bundled into the content script |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT | mcp | Installed with the MCP server (not bundled) |

`@yapshelf/core`, `@yapshelf/ui` and `@yapshelf/workspace` are this repository's own packages.
The MCP build (`apps/mcp/rolldown.config.ts`) bundles them and leaves every npm dependency
external.

## Notable transitive dependencies

| Package | License | Comes from | Note |
| --- | --- | --- | --- |
| `@mixmark-io/domino` 2.3.0 | BSD-2-Clause AND MIT | `turndown` | Bundled into the content script. |
| `@ungap/structured-clone` 1.4.0 | ISC | the unified/remark stack under `react-markdown` | Bundled. |
| `fast-uri` 3.1.9 | BSD-3-Clause | `ajv`, used by `@modelcontextprotocol/sdk` | Installed with the MCP server. |
| `qs` 6.17.2 | BSD-3-Clause | `express`, under `@modelcontextprotocol/sdk` | Installed with the MCP server; only the SDK's Express helper imports Express, and YapShelf does not use it. |
| `json-schema-typed` 8.0.2 | BSD-2-Clause | `@modelcontextprotocol/sdk` | Installed with the MCP server. |
| `express`, `hono`, `cors`, `body-parser` and similar | MIT | `@modelcontextprotocol/sdk` | Installed; YapShelf imports only the SDK's `server/mcp`, `server/stdio`, `server/completable` and `types` modules. |
| `isexe`, `which`, `once`, `wrappy`, `inherits`, `setprototypeof`, `zod-to-json-schema` | ISC | `@modelcontextprotocol/sdk` dependencies | Installed with the MCP server. |

## Obligations when distributing builds

These apply alongside YapShelf's GPL-3.0-or-later license:

- **MIT, ISC, BSD**: keep the copyright notice and license text. Bundlers can drop license
  comments, so the extension zip and the website build should include a third-party notices file
  generated from the list above.
- **Apache-2.0 (`dexie`)**: include the license text and Dexie's `NOTICE` file
  ("Dexie.js, Copyright (c) 2014-2017 David Fahlander") in the extension zip and the web build.
- **OFL-1.1 (fonts)**: the font license must accompany the font files; the fonts may not be sold
  on their own. Bundling them in an app is allowed.
- **MCP server on npm**: dependencies are installed from npm with their own license files, so
  nothing extra is needed beyond YapShelf's own license.

Generating that notices file is not done yet; it remains a release task in
[docs/license-decision.md](../license-decision.md).
