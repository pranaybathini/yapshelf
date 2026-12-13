# License decision: MIT or Apache-2.0

Status: **open. The owner decides.** Until a `LICENSE` file is added, the code is visible but no
license is granted, and every `package.json` stays `"private": true`. The website's Open source
page says the same.

This note compares the two licenses most often used for projects like YapShelf and recommends
one. It is not legal advice.

## What the dependencies allow

From [docs/licenses/third-party.md](licenses/third-party.md): 202 production packages, all
permissive (MIT 186, ISC 9, BSD 4, Apache-2.0 1, OFL-1.1 2 for fonts). No copyleft.

- Both MIT and Apache-2.0 are compatible with every dependency. Permissive code can be included
  in a project under either license.
- `dexie` is Apache-2.0. Shipping it inside an MIT-licensed extension is fine; its own license
  and `NOTICE` must be included in the distributed build either way.
- The fonts are OFL-1.1, which allows bundling in software under any license, as long as the
  font license travels with the fonts.

So the dependencies do not force the choice.

## Comparison

| | MIT | Apache-2.0 |
| --- | --- | --- |
| Length | About 170 words | About 4,500 words |
| Permissions | Use, copy, modify, merge, publish, distribute, sublicense, sell | Same |
| Conditions | Keep the copyright and license notice | Keep notices; include the license; state significant changes in modified files; pass on the `NOTICE` file if the project has one |
| Explicit patent grant | No (an implied license is argued, not stated) | Yes: each contributor grants a patent license for their contributions |
| Patent retaliation | No | Yes: anyone who sues claiming the work infringes a patent loses the patent license |
| `NOTICE` file | Not a concept | Optional for us; if we add one, everyone redistributing must carry it |
| Contributions | Inbound license is implied ("inbound = outbound" by convention) | Section 5 makes contributions licensed under Apache-2.0 unless stated otherwise |
| GPLv2 compatibility | Yes | No (GPLv3 yes). Matters only if someone wants to combine YapShelf with GPLv2-only code |
| Familiarity for small JS projects | Very common; matches almost all of our dependencies | Common for larger and company-backed projects |

## What matters for YapShelf

- **Patents.** YapShelf has nothing patent-sensitive today: it stores, searches and exports text
  locally. The explicit grant mainly protects users and contributors if a company with patents
  contributes later. Its value grows with the number of outside contributors.
- **Contributions.** Apache-2.0 Section 5 states how contributions are licensed, which avoids a
  separate contributor agreement. MIT relies on convention; a short "by contributing you license
  your contribution under the project license" line in CONTRIBUTING.md does the same job.
- **Simplicity for users and stores.** The extension, the website and the MCP server are small
  and mostly MIT-licensed underneath. MIT keeps the notices requirement simple.
- **The `NOTICE` requirement** is not a burden either way: we do not need our own `NOTICE` file
  under Apache-2.0, and we already have to carry Dexie's.
- **Relicensing later** is hard once there are outside contributions, so the choice should be
  made before accepting significant pull requests.

## Recommendation

**Apache-2.0**, with MIT as an equally valid choice if the owner prefers the shortest license.

Reasons:

1. The explicit patent grant and retaliation clause protect users and contributors at no cost
   for a project that wants outside contributions, an MCP server other tools integrate with, and
   possibly company users.
2. Section 5 settles how contributions are licensed without a contributor agreement.
3. Every dependency is compatible, and the only extra obligations (license text, changes noted
   in modified files) are ones a normal release process meets anyway.
4. GPLv2-only incompatibility is unlikely to matter for a browser extension and a local server.

Choose MIT instead if the priority is the simplest possible terms and matching the license of
almost every dependency.

## Steps once the owner decides

1. Add `LICENSE` at the root with the full text (and the copyright line the owner chooses).
2. Set `"license"` in every `package.json` (`"Apache-2.0"` or `"MIT"`).
3. Update the README "License" section, `apps/web/src/pages/OpenSource.tsx` and
   CONTRIBUTING.md ("License of contributions").
4. Generate a third-party notices file from `pnpm licenses list --prod` and include it, plus
   Dexie's `NOTICE` and the OFL text for the fonts, in the extension zip and the web build.
5. Before publishing `@yapshelf/mcp` to npm, remove `"private": true` from that package only and
   check its `files` list includes the license.
