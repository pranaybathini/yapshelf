# YapShelf extension permissions

For the user-facing explanation, see [site access and sharing](../../docs/permissions.md).

Every permission, host match and browser capability the extension uses and why. The
manifest is generated from `wxt.config.ts`; keep this file in step with it.

## API permissions

| Permission     | Why it is needed                                                                                                                                                                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contextMenus` | Adds the right-click entries on supported chat pages: "Save selection to YapShelf as a clip", "Save to YapShelf as → Decision / Idea / Question / Note" for selected text and "Save this message to YapShelf as" for a whole message. The menus only appear on the supported sites. |
| `storage`      | Keeps settings including automatic saving (`ys.autoSave`) in `chrome.storage.local`: when the last backup was made (`ys.lastBackupAt`, for the popup's backup reminder), whether the inline Highlight button is shown on chat pages (`ys.inlineHighlighter`), whether / opens prompts (`ys.promptLauncher`) and whether to file new chats automatically (`ys.autoFile`). Nothing in it is synced or sent anywhere.                  |
| `unlimitedStorage` | Keeps the browser from clearing the library when the disk runs low and lifts the size limit. The library is only on this device so a cleared one would be lost. Chrome shows no warning for it. |

No other API permissions are requested. In particular there is no `tabs`, `activeTab`,
`scripting`, `downloads`, `history`, `cookies` or `webRequest` permission:

- Opening the library or a chat page uses `chrome.tabs.create`, which needs no permission.
  The worker reads a tab's address (`chrome.tabs.get`, `chrome.tabs.query`) only to decide
  whether it is a supported chat page; the browser shows that address only for sites the
  extension already runs its content script on. If no address is available the worker asks
  the content script and a tab it cannot reach is treated as unsupported.
- Downloads (exports, backups, Markdown files) use an `<a download>` link on a Blob in an
  extension page.

## Host access

There are no `host_permissions`. The optional host permissions are `https://images.openai.com/*`, `https://chatgpt.com/*` and `https://claude.ai/*`, requested together when someone picks **Export with images (zip)** on a chat so the library page can download the pictures into the zip. Declining leaves everything else working.

The content script is declared for exactly these matches (from `SUPPORTED_MATCHES` in
`@yapshelf/core/hosts`):

| Match                       | Why                                     |
| --------------------------- | --------------------------------------- |
| `https://chatgpt.com/*`     | Save, clip and highlight ChatGPT chats. |
| `https://chat.openai.com/*` | Older ChatGPT address, same as above.   |
| `https://claude.ai/*`       | Save, clip and highlight Claude chats.  |
| `https://gemini.google.com/*`, `https://grok.com/*`, `https://chat.deepseek.com/*`, `https://www.perplexity.ai/*`, `https://copilot.microsoft.com/*`, `https://copilot.com/*` | Manual capture of loaded messages, clips, highlights and message links |

Typing / in an empty composer opens the optional prompt launcher. The content script asks
the extension worker for saved templates and shows them in a closed shadow root. Only after
you choose Insert does the selected prompt become part of the site's draft. The site can read
that draft. YapShelf does not submit the message. Disable the shortcut in the popup.

The content script reads the open conversation from the page. On claude.ai it also asks
claude.ai itself for the conversation's data (a same-origin request from the page, with the
person's existing session), because the page does not show every message at once. ChatGPT and Claude saves can fetch
displayed images. Automatic saving is off by default. When enabled, it saves settled replies in the
visible chat on any of the sites above and asks only for pictures that are not stored yet. On the experimental sites
pictures come from what the page already shows, without downloads.

The background worker only accepts messages from the extension's own pages and from the
content script in the top frame of a tab on one of the hosts above. Every message is
checked against a schema before it is handled.

## Commands

| Command               | Default key       | Why                                                                                      |
| --------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| `save-conversation`   | Alt+Shift+S (⌘⇧Y on Mac)       | Save the open conversation without opening the popup.                                    |
| `highlight-selection` | none              | Opens the highlight panel for the selected passage. People can set a key in Chrome's shortcut settings. |

## Browser capabilities that need no manifest entry

- **File System Access** (`showDirectoryPicker`). Settings offers encrypted copies and
  a separate plain MCP mirror. The MCP folder handle is stored in `yapshelf-extension`.
  The client may need permission again after a restart. Disconnect leaves existing files intact.
- **Clipboard** (`navigator.clipboard.writeText`), only when the person clicks a Copy button.

## Content security policy

Extension pages use `script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'`.
No remote code is loaded and saved conversation text is rendered as plain text, never as HTML.


## Manifest verification

Run `pnpm --filter @yapshelf/extension build`, inspect `.output/chrome-mv3/manifest.json`
under the extension directory and compare the host lists with the tables above.
Run `pnpm --filter @yapshelf/extension e2e --grep "built manifest"` to check the built package.

When a ChatGPT save misses pictures an answer took from the web, **Allow access and save again** in the popup and **Load pictures** on the saved chat request optional access to `https://images.openai.com/*`. While granted, saves (also automatic ones) and **Load pictures** can download those pictures from that host without cookies or a referrer. Reading a saved chat makes no image requests until you choose **Load pictures**.
