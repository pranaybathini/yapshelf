# YapShelf v1 manual launch checklist

**37 manual checks** covering the extension and product (26) and the [website and web workspace](#5-website-and-web-workspace) (11).

**Hold for manual verification.** Use one copy per candidate. For each row replace “Untested”
with Pass, Fail or Blocked, plus initials, date and a redacted screenshot, issue or short
observation. Record failures before retesting. Record automated results separately below.

| Test run | Record before starting |
| --- | --- |
| Candidate | 0.1.0 working tree based on `3c56de3`. Replace with release commit when selected. |
| Chrome ZIP SHA-256 | `9dbecd89650b86522149177904cf431b5d039c41086f3d8cf3809e0e7101bb31` |
| Tester, date, OS, Chrome version | Pending |
| Device B, file service and MCP client versions | Pending |

Extract the ZIP into a new directory. In a spare profile, use **chrome://extensions → Developer
mode → Load unpacked** and select the folder containing manifest.json. Pin YapShelf and reload
open test chats. Use synthetic chats and separate empty folders. Keep private data, keys and
passphrases out of evidence. See the [walkthroughs](browser-test-plan.md#user-walkthroughs) for exact input and results.

## 1. Test the everyday workflow first

| ID | Action and pass condition | Result and evidence |
| --- | --- | --- |
| A1 | Open popup on an unsupported page, then Library. No account required. Open Settings, change theme and reminder, restart. Preferences persist. Check Chrome’s extension Errors for new entries. | Untested |
| A2 | Create, edit, star and duplicate a prompt with repeated variables. Fill and copy it. Type `/` in an empty chat to insert. Nothing sends automatically. Escape leaves the draft intact. | Untested |
| A3 | Save a chat with code and a list. Close the site and open it offline. Reconnect, save twice, add one reply, save via Alt+Shift+S (⌘⇧Y on Mac). One chat remains with all turns. | Untested |
| A4 | Try a streaming reply, a long partially loaded chat and an edited chat. Check for refusal, accurate partial status and review of conflicts. No silent replacement. | Untested |
| A5 | Right-click a selection, save a clip and highlight a repeated phrase. Jump back to the correct message. Add a project, tag, note and bookmark. Verify search, archive, restore and saved filters after reload. | Untested |
| A6 | Test auto-filing with matching and unrelated project names. Toggle the inline highlighter and slash picker. Preferences persist and disabled helpers stay hidden. | Untested |
| A7 | Export Markdown, PDF and an image ZIP. Decline image access first. Plain exports still work. Accept and compare the files to the original. | Untested |
| A8 | Export a JSON backup, restore in a separate empty profile and compare counts and sample records. Import twice, then try corrupt JSON. No duplicate or lost records. Verify backup reminder resets. | Untested |
| A9 | In a disposable profile, upgrade a previously used unpacked build in place with the same extension ID. Compare saved chats, highlights, prompts and settings before and after. Never uninstall to test an upgrade. | Passed: 101 chats, every table and all settings identical. A library from storage version 1 (90 chats) opens too, with its safety copy. |
| A10 | Connect a folder, remove the extension, install it again and bring the library back. | Passed in Chromium with a stand-in for the folder window: 90 chats and a picture came back. The real folder window needs a person. |

## 2. Check each live adapter

Use the [provider URLs and instructions](browser-test-plan.md#provider-checklist). For every row,
compare first, middle and last turns, speaker order and formatting. Check Save again, streaming,
a clip, a highlight and its source jump. Try prompt insertion in supported editors. Record
limitations. On both primary sites test automatic saving off, on, backgrounded, then off again.
Verify no automatic saves in private browsing with the extension explicitly allowed there.

| Site | Extra expectation | Result and evidence |
| --- | --- | --- |
| ChatGPT | Manual images survive an automatic text update. Check long threads and edited replies. | Untested |
| Claude | Compare loaded turns and conversation capture. Check image retention and refusal during streaming. | Untested |
| Gemini | Check both account URL formats. Expect a loaded-turn warning. Automatic saving on: also a picture it draws, once. | Automatic saving passed on the real site, with a drawn picture over three visits, 26 December 2026 |
| Grok | Loaded turns only, warning shown. Automatic saving on: whole replies, nothing twice after opening the chat again. | Automatic saving passed on the real site, 26 December 2026 |
| DeepSeek | Loaded turns only, warning shown. Automatic saving on: as for Grok. | Stand-in page only. Untested on the real site |
| Perplexity | Compare citations and answer order. Expect a loaded-turn warning. Automatic saving on: also an answer with sources. | Automatic saving passed on the real site, 26 December 2026 |
| Copilot | Test a saved chat URL. Expect a loaded-turn warning. | Stand-in page only. The real site asked to verify a person |

## 3. Prove backup and recovery on two devices

Start the daily test early. Use a private **user-managed** synced folder. V1 has no hosted
YapShelf cloud. Follow [backup steps 1–8](browser-test-plan.md#backups-and-your-own-cloud-folder).

| ID | Action and pass condition | Result and evidence |
| --- | --- | --- |
| B1 | Merge an encrypted backup into a clean profile. A wrong passphrase changes nothing. The correct one restores the expected records. Image bytes are excluded. | Untested |
| B2 | Pair A and B through a real desktop sync provider. Add a prompt on A and tag a chat on B. Verify both changes on both devices, restart and reconnect. No duplicate records or plaintext mirror in this folder. | Untested |
| B3 | Deny access, try an occupied slot, disconnect, make conflicting edits and reconnect. Verify Recovery and intact originals. Confirm removals can reappear since merges are additive. | Untested |
| B4 | Leave daily backups open across midnight UTC. Restore a dated file. Stop updates and verify writes stop. Restore a project brief separately and inspect its scope. | Untested |

## 4. Test advanced features and accessibility

Use the [garden fixture](fixtures/garden-demo.json) in an empty profile and follow the
[power-user steps](browser-test-plan.md#power-users). Import twice and expect 90 chats both times.

| ID | Action and pass condition | Result and evidence |
| --- | --- | --- |
| P1 | Click Orchard in the word cloud. Expect 10 chats. Open the full word cloud, choose a word and follow it to a chat. Open Graph and verify all 108 dots on the map. Drag a dot, filter, select, switch to Timeline and Heatmap, make a shape, draw your own, export a PNG, a draw.io file and a video, and test reduced motion. | Untested |
| P2 | Extract offline twice. Verify deduplication, approval, rejection, conflict resolution, memory revision restore, scoped context and links to sources. | Untested |
| P3 | Try semantic search, Ask library and Studio comparison and branching. Check citations and intact original transcripts. | Untested |
| P4 | Try both unavailable and installed on-device models. Test opt-in, cancellation, disable and offline fallback. Verify no model prompt leaves the device. | Untested |
| P5 | Use a separate **local unsynced** MCP folder and a real client. Follow [MCP steps](browser-test-plan.md#mcp-with-a-test-client). Verify ORCHID-042, project scope, read-only tools, one pending write, approval, audit and disconnect. | Untested |
| P6 | Test web and extension libraries separately. Check keyboard-only dialogs and dropdowns, screen reader, zoom, narrow view, all themes and visible focus. Test without customizable picker support. | Untested |

## 5. Website and web workspace

**Hold public promotion.** December 20, 2026. The public site is reachable. It serves different
content from the current local build. The extension install path is blocked for anonymous users.

### Evidence from this review

| Check | Result |
| --- | --- |
| Anonymous HTTPS requests | 200 on /, /install/, /features/, /contact/, /privacy/, /docs/backup-and-sync/ and /app/. A deliberately missing path returned 404. |
| Public build comparison | Homepage, Features, backup guide and Privacy text differed from local prerendered HTML. Public Privacy is dated December 15 versus December 20 locally. All seven pages referenced different asset filenames. Matching /app/ HTML text does not confirm matching runtime behavior. |
| Public acquisition and support | The live install page instructs visitors to clone the repository and has no Store URL. Anonymous GET of https://github.com/pranaybathini/yapshelf returned 404. Verify the intended public repository and support destinations. |
| Local static audit | 32 HTML pages, one H1 and a description on each. Checked 1,510 links, found no missing internal page or fragment targets. Sitemap has 30 entries. The workspace has noindex. |
| Local browser suite | `pnpm --filter @yapshelf/web e2e` passed 41 tests in 13 s. Desktop and 360px Chromium cover navigation, the three themes, the blog, sample data, search, import, notes, diagrams and settings. These tests use a local preview. |
| Local accessibility check | axe with the WCAG 2.2 AA rules on 31 pages, in light, paper and dark, at 1440, 820 and 390 pixels: 279 runs, no violations, no sideways scroll, no console errors. |

### Manual sign-off

Use a signed-out browser with a clean profile. Test the actual public URL after the intended
build is live. Record build, date, device, browser, reviewer and evidence on each row.
Use only synthetic data. Mark Pass, Fail or Blocked. A 200 alone cannot establish a pass.

| ID | Visitor task and expected outcome | Manual result |
| --- | --- | --- |
| W1 | From Home, try the workspace without installation. The first screen explains demo and import. It is clear that extension chats live separately. | Untested |
| W2 | Follow Install from a fresh machine without GitHub credentials. Complete the advertised path, pin the extension and save one synthetic chat. | Blocked by repository 404 |
| W3 | Find the prompt library, create and reuse a template, save a chat and locate backup instructions using only the published guides. Check current UI labels. | Untested |
| W4 | Verify Features, FAQ, Changelog and guides distinguish shipped features, experimental providers, the source-only MCP server and any future work. Check that loaded-only captures show a warning. | Untested |
| W5 | Read Privacy from the footer and Install. Verify current date, seven providers, automatic saving, optional image access, prompt insertion, local model and encrypted folder exchange. | Blocked by stale public copy |
| W6 | Open bug report, private security instructions, source, license and release links signed out. Verify destinations without submitting forms. | Blocked pending public support links |
| W7 | In /app/ load the demo, import a separate synthetic chat, remove the demo and reload. Confirm the import remains, then export and restore in a second profile. | Untested |
| W8 | Check user-managed encrypted sync separately from the readable MCP mirror. Deny access and try a browser without a folder picker. Confirm backup downloads still work. | Untested |
| W9 | On a real phone, check navigation, tables, code samples, keyboard, dialogs and workspace controls in both orientations. Repeat desktop with keyboard, screen reader, reduced motion and 200% zoom. | Untested |
| W10 | On a cold mobile connection, check first load and interaction, missing assets, console errors, cookies and external requests. Test a deep link, refresh, 404 recovery, social preview, sitemap and canonical URLs. | Untested |
| W11 | With synthetic local data, keep an older tab open through a site update. Reopen the workspace at the same origin. Check saved records, lazy-loaded views and recovery from stale assets. | Untested |

Keep the workspace on the same origin to preserve browser storage access. If an origin change is
planned, offer a backup and restore path before the move.

## Launch preparation

- [ ] Confirm a signed-out visitor can install the extension, access support and read the current privacy policy.
- [ ] Align site copy and guides with the candidate. Show prompts, local capture and encrypted folder updates first, then graph, word cloud, intelligence and MCP. Verify demo entry points and provider coverage.
- [ ] Prepare current product screenshots, store assets and social preview. Verify the store listing matches the manifest.
- [ ] Complete dependency notices and review files for sensitive data. Freeze the release commit and rerun the build, tests and both browser suites on Node 22.
- [ ] Confirm release notes and version numbers. Record separate approvals for publication and deployment.

## Working tree verification

Checks on December 27, 2026 used a clean copy of the working tree, Node 22.24.0 and
pnpm 10.28.0. Install, typecheck, lint, build and packaging passed. 1,612 unit tests passed: core
(428), UI (373), workspace (332), extension (166), web (223) and MCP (90). Chromium passed 86
extension tests and 63 website tests. The ZIP built from the clean copy has the same files as the
candidate ZIP above. No manual results are inferred from these checks.

## Automated evidence

Run on a clean checkout of the candidate under Node 22. Record command, result, counts,
duration and any skipped checks here. Save previous results with the corresponding release.

| Check | Candidate result |
| --- | --- |
| `pnpm install --frozen-lockfile`, then typecheck, lint, test and build | December 27: passed on a fresh clone of `fcc5614`, Node 22.24.0. 1,603 tests. The later Copilot fix was checked on a clean copy. |
| `pnpm e2e` with local Chromium | Working tree, December 27: 86 extension tests (in parallel parts) and 63 website tests passed. |
| `pnpm --filter @yapshelf/core bench` | December 25: passed. Context package with full transcripts 9.91 ms (26.62 ms in docs/testing.md), extraction over 1,000 chats 161 ms (384 ms). |
| Chrome ZIP, manifest, notices, SHA-256 and fresh install | SHA-256 above. Permissions are `contextMenus`, `storage` and `unlimitedStorage`; site list matches docs/permissions.md. Loaded in Chromium by command, not with Load unpacked. |
| Update in place from an older build (A9) | December 25: same extension ID, 101 chats. Chats, highlights, projects, prompts and settings identical before and after. |
| Large imports | 3,000 ChatGPT-style chats in 0.8 s and 2,000 Claude-style chats (ZIP) in 0.8 s. Library, search, a 220-message chat and Insights open in under 0.6 s. The new graph opens in 0.4 s with 2,877 chats. |
| Automatic saving in a private window | With YapShelf allowed there and saving on: nothing saved in 23 s. The same page in a normal window was saved after 2.5 s. Pressing Save still works. Stand-in page. |
| Website update with existing data (W11, in part) | Demo data made on the live site, then the new build served at the same address: 58 of 58 rows unchanged, no page errors. |

## Decision

- [ ] Complete [sections 0–18 and sign-off](browser-test-plan.md#sign-off), referencing results above.
- [ ] Resolve data loss, unintended sharing, false complete saves, failed restores and crashes before release. Retest fixes against the final artifact.
- [ ] Record a scope decision for every failed or blocked feature. Remove any deferred functionality, permissions and claims from the candidate before retesting.
- [ ] Stop both paired sessions, disconnect MCP and clean up only the test copies.
- [ ] Verify the [release checks](#launch-preparation), public links, notices and store materials. Record the final commit, ZIP digest, reviewer and decision.

Firefox runtime and signing need their own pass before a Firefox release. Publishing the MCP
package is separate from testing the local server. Record approvals separately for each channel.
