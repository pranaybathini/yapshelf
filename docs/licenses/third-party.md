# Third-party licenses

Inventory of the production dependencies YapShelf ships, made on December 26, 2026 with
`pnpm licenses list --prod --json` at the repository root (pnpm 10.28) and the `dependencies`
of each `package.json`. Development tools (TypeScript, Vite, WXT, Vitest, Playwright, ESLint and
their dependencies) are not shipped and are not listed.

Regenerate before a release:

```sh
pnpm licenses list --prod            # table
pnpm licenses list --prod --json     # for scripts
```

## Summary

442 production packages in total (direct and transitive, all workspace packages together). More than half
came with the drawing board of the Diagrams page (`@excalidraw/excalidraw`) and the Mermaid reader in it:

| License | Packages |
| --- | --- |
| MIT | 365, with `khroma`, which has the MIT text in its files but no `license` field |
| ISC | 44 |
| Apache-2.0 | 11 |
| BSD-3-Clause | 9 |
| OFL-1.1 (fonts) | 6 |
| BSD-2-Clause | 1 |
| BSD-2-Clause AND MIT | 1 (`@mixmark-io/domino`) |
| MIT AND Zlib | 1 (`pako`) |
| MPL-2.0 OR Apache-2.0 | 1 (`dompurify`), used under Apache-2.0 |
| CC0-1.0 | 1 (`fractional-indexing`) |
| Unlicense | 1 (`robust-predicates`) |
| 0BSD | 1 (`tslib`) |

YapShelf itself is GPL-3.0-or-later. Dependencies are listed individually above. No LGPL, AGPL or
EPL licenses were reported, and nothing is used under the MPL.

## Direct production dependencies

| Package | Version | License | Used by | Shipped how |
| --- | --- | --- | --- | --- |
| `dexie` | 4.4.7 | Apache-2.0 | core, workspace, extension | Bundled into the extension and the web app |
| `fflate` | 0.8.4 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `minisearch` | 7.2.0 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `zod` | 4.6.7 | MIT | core, extension, mcp | Bundled (extension, web); installed with the MCP server |
| `react`, `react-dom` | 19.3.1 | MIT | ui, workspace (peer), extension, web | Bundled |
| `react-markdown` | 10.1.0 | MIT | ui, web | Bundled |
| `remark-gfm` | 4.0.1 | MIT | ui, web | Bundled |
| `lucide-react` | 1.91.0 | ISC | ui, workspace | Bundled (only the icons used) |
| `@fontsource-variable/figtree` | 5.3.1 | OFL-1.1 | ui, web | Bundled fonts |
| `@fontsource-variable/fraunces` | 5.3.2 | OFL-1.1 | ui, web | Bundled fonts |
| `@fontsource-variable/geist`, `@fontsource-variable/jetbrains-mono` | 5.3.1 | OFL-1.1 | ui | Bundled fonts |
| `@fontsource-variable/inter` | 5.3.2 | OFL-1.1 | ui, web | Font files copied into the extension and web builds |
| `@fontsource-variable/source-serif-4` | 5.3.2 | OFL-1.1 | ui, web | Font files copied into the extension and web builds |
| `@excalidraw/excalidraw` | 0.18.1 | MIT | workspace | Bundled, and loaded only when a diagram is opened. Its handwriting and other fonts are copied into both builds as files |
| `turndown` | 7.2.5 | MIT | extension | Bundled into the content script |
| `turndown-plugin-gfm` | 1.0.2 | MIT | extension | Bundled into the content script |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT | mcp | Installed with the MCP server (not bundled) |

`@yapshelf/core`, `@yapshelf/ui` and `@yapshelf/workspace` are this repository's own packages.
The MCP build imports the core package.

## Notable transitive dependencies

| Package | License | Comes from | Note |
| --- | --- | --- | --- |
| `@mixmark-io/domino` 2.3.0 | BSD-2-Clause AND MIT | `turndown` | Bundled into the content script. |
| `mermaid` 11.17.2, `@excalidraw/mermaid-to-excalidraw` 2.2.2, `d3-*`, `cytoscape`, `langium` | MIT, ISC, BSD-3-Clause | `@excalidraw/excalidraw` | Bundled in chunks of their own, read when Mermaid text is turned into a diagram. |
| `dompurify` 3.5.2 | MPL-2.0 OR Apache-2.0 | `mermaid` | Bundled, under Apache-2.0. |
| `@ungap/structured-clone` 1.4.0 | ISC | the unified/remark stack under `react-markdown` | Bundled. |
| `fast-uri` 3.1.9 | BSD-3-Clause | `ajv`, used by `@modelcontextprotocol/sdk` | Installed with the MCP server. |
| `qs` 6.17.2 | BSD-3-Clause | `express`, under `@modelcontextprotocol/sdk` | Installed with the MCP server; only the SDK's Express helper imports Express, and YapShelf does not use it. |
| `json-schema-typed` 8.0.2 | BSD-2-Clause | `@modelcontextprotocol/sdk` | Installed with the MCP server. |
| `express`, `hono`, `cors`, `body-parser` and similar | MIT | `@modelcontextprotocol/sdk` | Installed; YapShelf imports only the SDK's `server/mcp`, `server/stdio`, `server/completable` and `types` modules. |
| `isexe`, `which`, `once`, `wrappy`, `inherits`, `setprototypeof`, `zod-to-json-schema` | ISC | `@modelcontextprotocol/sdk` dependencies | Installed with the MCP server. |

## Distribution checklist

YapShelf uses [GPL-3.0-or-later](../../LICENSE). Keep the full text with source
distributions and the MCP package. The MCP build bundles the core workspace code
and leaves npm packages external. Those packages include their own license files.

The extension and website builds run `pnpm list -r --prod --depth Infinity --json`.
They group identical license texts in `licenses/THIRD-PARTY-NOTICES.txt` and include
the package name and version for each. This covers the whole workspace, including
dependencies that a particular bundle may omit. The generator reads installed packages
and fails on missing license files.

Before a release, compare the generated list against the inventory above. Inspect the
Chrome ZIP and web distribution for the GPL text, this inventory, generated notices,
Dexie’s Apache license and NOTICE, and all six font licenses. Check the MCP tarball
with `npm pack --dry-run --ignore-scripts` in `apps/mcp`. Publishing remains a separate
owner decision.
