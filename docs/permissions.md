# Extension permissions

What the YapShelf extension asks the browser for, and why. The manifest is generated from
`apps/extension/wxt.config.ts`; the engineering source of truth is
[apps/extension/PERMISSIONS.md](../apps/extension/PERMISSIONS.md). Keep this page, that file,
[PRIVACY.md](../PRIVACY.md) and [store-listing.md](store-listing.md) in step with the manifest.

## API permissions

| Permission | Why |
| --- | --- |
| `contextMenus` | The right-click entries on ChatGPT and Claude pages: "Save selection to YapShelf as a clip", "Save to YapShelf as" → Decision / Idea / Question / Note for selected text, and "Save this message to YapShelf as" for a whole message. The menus appear only on the supported sites. |
| `storage` | Two local settings in `chrome.storage.local`: when the last backup was made (`ys.lastBackupAt`, for the popup's reminder) and whether the inline Highlight button is shown on chat pages (`ys.inlineHighlighter`). Nothing is synced or sent. |

Not requested: `tabs`, `activeTab`, `scripting`, `downloads`, `history`, `cookies`,
`webRequest`, `nativeMessaging`, or access to all sites.

- Opening the library or a chat page uses `chrome.tabs.create`, which needs no permission. The
  worker reads a tab's address only to decide whether it is a supported chat page; the browser
  shows it only for sites where the content script already runs.
- Downloads (exports, backups, Markdown) use an `<a download>` link on a Blob in an extension
  page.

## Host access

No `host_permissions`. When you save a chat, the content script (already running on the chat site) downloads the pictures that chat shows, from the same site with your session; no extra permission is needed for that. The only optional host permissions are the three image sites below, asked for when you choose **Export with images (zip)** on a chat. The content script is declared for
exactly these matches (`SUPPORTED_MATCHES` in `packages/core/src/hosts.ts`):

| Match | Why |
| --- | --- |
| `https://chatgpt.com/*` | Save, clip and highlight ChatGPT chats; jump to a saved message |
| `https://chat.openai.com/*` | Older ChatGPT address, same as above |
| `https://claude.ai/*` | Save, clip and highlight Claude chats; jump to a saved message |

The content script reads the open conversation from the page. On claude.ai it also asks
claude.ai for that conversation's data (a same-origin request from the page, with the existing
session), because the page does not render every message at once. It makes no other network
request.

The background worker accepts messages only from the extension's own pages and from the content
script in the top frame of a tab on one of these hosts, and validates every message against a
schema.

### Optional, asked only when exporting a chat with its images

| Origin | Why |
| --- | --- |
| `https://images.openai.com/*`, `https://chatgpt.com/*`, `https://claude.ai/*` | The library page downloads the pictures that a saved chat links to, so the export zip holds the files and not only links. Chrome asks the first time; Decline and the plain Markdown export still works. Only https image responses from these three hosts are read, nothing else is requested, and files go straight into the zip on your device. |

## Commands

| Command | Default key | Why |
| --- | --- | --- |
| `save-conversation` | Alt+Shift+S | Save the open conversation without opening the popup |
| `highlight-selection` | none | Open the highlight panel for the selected passage; set a key at `chrome://extensions/shortcuts` |

## Browser features that need no manifest entry

- **File System Access** (`showDirectoryPicker`) for folder sync, from Settings → Folder sync for
  MCP. Access is granted per folder by the browser, asked for again after a restart, and removed
  with Disconnect. The folder handle is kept in the extension's IndexedDB database
  `yapshelf-extension`.
- **Clipboard** (`navigator.clipboard.writeText`), only when you click a Copy button.

## Content security policy

Extension pages: `script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'`. No
remote code is loaded, and conversation text is never rendered as HTML.

## Checking the built manifest

After `pnpm build`, read `apps/extension/.output/chrome-mv3/manifest.json` and confirm
`permissions` is exactly `["contextMenus", "storage"]`, there is no `host_permissions` key, and
`content_scripts[0].matches` lists the three hosts above. The Playwright test "the built manifest
asks only for what the extension needs" (`apps/extension/e2e/extension.spec.ts`) checks this too.
