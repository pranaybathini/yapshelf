# YapShelf privacy policy

Last updated: December 15, 2026

This policy covers the YapShelf browser extension (formerly Threadkeep), the web workspace at
`/app` on the YapShelf website, folder sync, the YapShelf MCP server that runs on your computer,
and the website itself. The website shows the same policy at `/privacy/`.

## The short version

YapShelf keeps your conversations on your own device. It does not send them, or anything else
about you, to the developer or to anyone else. There is no account, no YapShelf server, no
analytics, no telemetry and no advertising. Data leaves your browser only when you take an action
that sends it somewhere you chose: exporting a file, turning on folder sync, or connecting an AI
client through MCP.

## What YapShelf handles

- **Conversations you choose to save.** When you click Save, press the shortcut, or use a
  right-click entry ("Save selection to YapShelf as a clip", "Save to YapShelf as", "Save this
  message to YapShelf as"), the extension reads that one conversation, message or selection from
  the page you have open on chatgpt.com, chat.openai.com or claude.ai.
- **Files you choose to import.** ChatGPT and Claude data exports, and YapShelf or Threadkeep
  backups, are read in your browser.
- **What you create.** Projects, project memory and its revisions, highlights, notes, decisions
  and other knowledge items, and a short activity log of changes.
- **A few settings.** The extension keeps when you last made a backup (for the popup's reminder)
  and whether the inline Highlight button is shown on chat pages in `chrome.storage.local`. The
  workspace, in the extension and on the website, keeps your theme choice and your last backup
  time in the page's local storage.

The extension does not read pages on any other site, does not read your cookies, passwords or
login tokens, and does not run on its own in the background. It never downloads your
conversation history in bulk from ChatGPT or Claude; it reads only the conversation you have
open, when you ask.

## Where your data is stored

| Part | Where data is kept | Who can read it |
| --- | --- | --- |
| Browser extension | The extension's IndexedDB databases in your browser profile (`threadkeep` for your library, `yapshelf-extension` for the folder you chose for sync) plus the settings above. | Only the extension's own pages and its background worker. Removing the extension deletes them. |
| Web workspace | Separate IndexedDB databases for the website (`yapshelf-web`, `yapshelf-web-settings`), in the browser you use it in. | Only pages on that site, in that browser. It cannot see the extension's library, and the extension cannot see it. |
| Folder sync (optional) | `yapshelf-library.json` and, if an AI client saved something, `yapshelf-inbox.json`, in a folder you choose. Available in the extension and the web workspace in Chromium browsers. | Anyone and any program with access to that folder on your computer. |
| MCP server | Nothing of its own. It reads the library file in your folder, appends suggestions to the inbox file there, and writes `yapshelf-mcp-audit.log` (times, tool names, outcomes and ids, never content). | The AI clients you connect to it on your computer. |

If your browser syncs extension or site data, or you copy your browser profile or the sync
folder (for example into a cloud-synced directory), that is controlled by your browser or file
system, not by YapShelf.

## What leaves your device

By default, nothing. These are the only cases, and each starts with something you do:

- **Saving on claude.ai.** To save the conversation you have open, the extension asks claude.ai
  itself for that conversation, in the same way the page does, using the session you are already
  signed in with. That request goes to claude.ai, not to YapShelf.
- **Exports and backups.** Files you export are saved where you choose. What happens to them
  after that is up to you.
- **AI clients through MCP.** If you connect an AI client to the MCP server, the client reads
  what the server returns and sends it to that client's model provider as part of your chat,
  under that provider's terms. Use `--read-only`, or do not connect a client, if you do not want
  this.
- **Extraction with an AI provider.** Not available in this version: no AI provider can be
  configured, and YapShelf sends no conversation to one. If this is added, it will be off unless
  you configure a provider with your own key, it will send only the conversations you choose, and
  this policy will describe it before it ships.

Links inside saved conversations are never loaded automatically. When you save a chat, the pictures
it contains are downloaded once, by the page you are on, from the same site (chatgpt.com, claude.ai
or images.openai.com) using your own session, and kept on your device with the chat. Nothing else
is contacted, no referrer is sent, and the pictures never leave your device. When you read a saved
chat, pictures are shown from your device; a picture that was not kept is shown as its description
and is never loaded from its link.

## Sharing and selling

YapShelf does not sell, share or transfer your data. The developer receives nothing: there are
no network requests to the developer from the extension, the web workspace or the MCP server.

## The website

The website sets no cookies and runs no analytics. Every script, style sheet, font and image is
served from the site itself; it loads nothing from other servers. The theme you pick is
remembered in your browser's local storage and never sent anywhere. The host that serves the
pages may keep standard access logs, such as IP addresses and the pages requested, as any web
server does; YapShelf adds no tracking of its own.

## Your control

- Delete a single conversation, a project, an item, or everything, at any time.
- Export everything as Markdown and a JSON backup.
- Turn off folder sync ("Disconnect") and delete the sync folder whenever you like.
- Removing the extension, or clearing the website's data in your browser, deletes what each one
  stored.

## Children

YapShelf is not directed at children under 13.

## Changes to this policy

If this policy changes, the new version will be published here and on the website with a new
date. A change that sends data off your device, such as optional cloud sync or extraction with an
AI provider, would require a new version of YapShelf and would be described here before it ships.

## Contact

Questions about this policy: open an issue on the project's GitHub repository. Please do not post
your own conversation content in a public issue. For anything sensitive, use GitHub's private
vulnerability reporting as described in [SECURITY.md](SECURITY.md).
