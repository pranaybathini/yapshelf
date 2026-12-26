---
name: yapshelf-release-review
description: Use before tagging, packaging or publishing a YapShelf release (extension zip, Chrome Web Store, website deploy, npm publish of the MCP server) to run every check and confirm license, versions, privacy and permission docs, and secrets are in order. Produces a go/no-go report; never publishes or pushes by itself.
---

# YapShelf release review

Work through every step and write a short report: each item as Pass, Fail (with the evidence) or
Not run (with why). Report only what you actually ran and saw.

**Never publish, push, tag, deploy or submit anything** (git push, store upload, `npm publish`,
website deploy, GitHub release) without the owner's explicit approval for that specific action.
This skill prepares and checks; the owner releases.

## 1. Clean checkout and all checks

```sh
git status                         # must be clean, on the release commit
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test                          # record the count per package
pnpm build
pnpm --filter @yapshelf/extension zip
pnpm --filter @yapshelf/core bench # compare with docs/testing.md; flag large regressions
```

Browser checks (need Chromium; if unavailable, mark Not run and block the release on it):

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium
pnpm e2e
```

Then the manual plan, `docs/qa/browser-test-plan.md`, on the live sites, with its sign-off table
filled in. Or confirm the owner ran it for this commit.

## 2. License chosen

- A `LICENSE` file exists at the root (see `docs/licenses/third-party.md`). If not: **no-go** for any
  public release.
- Every `package.json` has a matching `"license"` field.
- README "License" section and `apps/web/src/pages/OpenSource.tsx` name the same license.
- Third-party notices are included in the extension zip and web build, with Dexie's `NOTICE`
  and the OFL text for the fonts; regenerate the inventory with `pnpm licenses list --prod` and
  compare with `docs/licenses/third-party.md`.

## 3. Versions bumped and consistent

All of these must show the release version:

- `package.json` (root) and every `packages/*/package.json`, `apps/*/package.json`
- the built manifest: `apps/extension/.output/chrome-mv3/manifest.json` → `version`
- `apps/web/src/site/config.ts` → `SITE.version`
- `apps/mcp/src/version.ts` (and what `node apps/mcp/dist/index.js --version` prints)
- `CHANGELOG.md`: the release section is dated, no longer "Unreleased"
- `apps/web/src/pages/Changelog.tsx`: same entries and status

```sh
grep -n '"version"' package.json packages/*/package.json apps/*/package.json
```

## 4. Privacy and permissions match the manifest

From the built `manifest.json`:

- `permissions` equals the list in `apps/extension/PERMISSIONS.md`, `docs/permissions.md` and
  `docs/release/store-listing.md` (today: `contextMenus`, `storage`, `unlimitedStorage`).
- No `host_permissions`, `optional_permissions`, `externally_connectable` or
  `web_accessible_resources` unless the docs explain them.
- `content_scripts[].matches` equals `SUPPORTED_MATCHES` in `packages/core/src/hosts.ts` and the
  hosts named in `PRIVACY.md`.
- `content_security_policy.extension_pages` matches the docs.
- `PRIVACY.md` and `apps/web/src/pages/Privacy.tsx` agree, including the "Last updated" date, and
  describe every way data can leave the device in this release (new network calls, providers,
  sync). Search the diff since the last release for `fetch(`, `XMLHttpRequest`, `WebSocket`,
  `sendBeacon` and new `permissions`.

## 5. No secrets or private data

```sh
git ls-files | grep -iE '\.env$|\.env\.|secret|credential|\.pem$|\.key$' | grep -v '^\.env\.example$'
git grep -nIE '(api[_-]?key|secret|token|password)\s*[:=]\s*["'"'"'][^"'"'"']{8,}' -- . ':!pnpm-lock.yaml'
```

- `.env.example` contains no real values.
- Test fixtures and screenshots contain no real conversations, names or emails.
- The extension zip contains only built files (`unzip -l apps/extension/.output/*.zip`).

## 6. Placeholders and docs

- `apps/web/src/site/config.ts`: `url` is the real site (or `YAPSHELF_SITE_URL` is set for the
  build), `githubUrl` is the real repository; `.github/ISSUE_TEMPLATE/config.yml` points at it.
- `SECURITY.md` supported-versions table is current.
- Record test counts in `docs/qa/v1-launch-checklist.md`; `docs/roadmap.md` statuses are current.
- `docs/release/store-listing.md` text still matches what the extension does.

## 7. Report

End with a table of the steps above, the exact commands and results (counts, timings), a list
of blockers, and the actions that need the owner's approval (for example: "push tag v0.1.0",
"upload the zip to the Chrome Web Store", "publish @yapshelf/mcp to npm"). Do not perform them.
