# YapShelf privacy policy

Experimental manual capture, highlights and message links run on
`https://gemini.google.com/*`, `https://grok.com/*`, `https://chat.deepseek.com/*`,
`https://www.perplexity.ai/*`, `https://copilot.microsoft.com/*` and `https://copilot.com/*`. These adapters read
loaded messages on saved chat pages. They do not call provider APIs or download image files.
Automatic saving is optional, off by default and limited to the chat that is visible on a supported site.
When enabled, it reads settled replies and saves text locally, including via Claude’s existing
same-site conversation request. Turn it off in Chat preferences. Existing saves are retained.
The optional browser model runs locally on selected chats, recap excerpts or matching search results.

Last updated: December 27, 2026

This policy covers the YapShelf browser extension (formerly Threadkeep), the web workspace at
`/app` on the YapShelf website, folder sync, the YapShelf MCP server that runs on your computer
and the website itself. The website shows the same policy at `/privacy/`.

## The short version

YapShelf stores your library in your browser. There is no YapShelf account, hosted sync service,
analytics, telemetry or advertising. The developer receives no saved conversations. You control
which chats to save, where to export files, which sites receive inserted prompts and which
clients can read your library through MCP.

## What YapShelf handles

- **Conversations you choose to save.** When you click Save, press the shortcut or use a
  right-click entry ("Save selection to YapShelf as a clip", "Save to YapShelf as", "Save this
  message to YapShelf as"), the extension reads that one conversation, message or selection from
  the page you have open on chatgpt.com, chat.openai.com, claude.ai, gemini.google.com, grok.com, chat.deepseek.com, www.perplexity.ai, copilot.microsoft.com or copilot.com.
- **Files you choose to import.** ChatGPT and Claude data exports and YapShelf or Threadkeep
  backups, are read in your browser.
- **What you create.** Projects, project memory and its revisions, highlights, notes, diagrams, decisions
  and other knowledge items and a short activity log of changes.
- **Local preferences.** The extension keeps the backup timestamp and preferences for
  highlighting, slash prompts, automatic filing and automatic saving in `chrome.storage.local`.
  The workspace keeps settings such as appearance, on-device model consent and the path you pasted of your
  backup folder in local storage and for a moment what you typed or drew right before you closed the tab.
- **Prompts.** Saved templates stay in the library. Inserting a prompt places the filled text in
  the site's editor where that site can read it. YapShelf does not press Send.

The extension does not read pages on any other site, does not read your cookies, passwords or
login tokens. It never downloads your
conversation history in bulk from ChatGPT or Claude; it reads only the conversation you have
open, manually or with automatic saving enabled.

## Where your data is stored

| Part | Where data is kept | Who can read it |
| --- | --- | --- |
| Browser extension | The extension's IndexedDB databases in your browser profile (`threadkeep` for your library, `yapshelf-extension` for the folder you chose for sync) plus the settings above. | Only the extension's own pages and its background worker. Removing the extension deletes them. |
| Web workspace | Separate IndexedDB databases for the website (`yapshelf-web`, `yapshelf-web-settings`), in the browser you use it in. | Only pages on that site, in that browser. It cannot see the extension's library and the extension cannot see it. |
| Folder sync (optional) | `yapshelf-library.json`, the pictures in `yapshelf-pictures` and, if an AI client saved something, `yapshelf-inbox.json`, in a folder you choose. They stay there when you remove the extension. Available in the extension and the web workspace in Chromium browsers. | Anyone and any program with access to that folder on your computer. |
| MCP server | Nothing of its own. It reads the library file in your folder, appends suggestions and changes you asked for (links, tags, projects, diagrams) to the inbox file there and writes `yapshelf-mcp-audit.log` (times, tool names, outcomes and ids, never content). | The AI clients you connect to it on your computer. |

If your browser syncs extension or site data or you copy your browser profile or the sync
folder (for example into a cloud-synced directory), that is controlled by your browser or file
system, not by YapShelf.

## What leaves your device

The following actions can involve other apps, files and services.

- **Saving on claude.ai.** To save the conversation you have open, the extension asks claude.ai
  itself for that conversation, in the same way the page does, using the session you are already
  signed in with. That request goes to claude.ai, not to YapShelf.
- **Export with images (zip).** With optional permission, the extension can request pictures
  from chatgpt.com, claude.ai and images.openai.com for the ZIP. You can decline and still
  export plain Markdown.
- **Exports and backups.** Files you export are saved where you choose. What happens to them
  after that is up to you.
- **AI clients through MCP.** An AI client can send retrieved text to its model provider under that provider’s terms.
  Read-only mode disables save tools. The client can still retrieve and share your data.
- **On-device model.** Disabled by default. If enabled, you can choose it for a batch of chats
  or a search answer. It receives selected transcript text or up to six matching passages on
  your device. The model preference and a random folder writer ID are stored locally.
- **Encrypted files.** You can download a library or a project brief or start encrypted daily
  backups and two-way updates for this session. A folder service you choose may copy the files
  to another device. The passphrase stays in memory during the session. Browser storage and
  the separate MCP mirror remain unencrypted. Stop updates on both sides before deleting data.

When a ChatGPT save misses pictures an answer took from the web, **Allow access and save again** in the popup and **Load pictures** on the saved chat request optional access to `https://images.openai.com/*`. While granted, saves (also automatic ones) and **Load pictures** can download those pictures from that host without cookies or a referrer. Reading a saved chat makes no image requests until you choose **Load pictures**.

Links inside saved conversations are never loaded automatically. When you save a ChatGPT or Claude chat, yourself or with automatic saving, the pictures
it contains are downloaded once, by the page you are on, from the same site (chatgpt.com, claude.ai
or images.openai.com) using your own session and kept on your device with the chat. Nothing else
is contacted, no referrer is sent and saved pictures can be included in copies you export. When you read a saved
chat, pictures are shown from your device; a picture that was not kept is shown as its description
and is never loaded from its link. On the other sites YapShelf keeps only pictures the page has already shown and downloads nothing.

## Sharing and selling

YapShelf does not sell, share or transfer your data. The developer receives nothing: there are
no network requests to the developer from the extension, the web workspace or the MCP server.

YapShelf’s use of information received from Google APIs adheres to the Chrome Web Store User Data
Policy, including the Limited Use requirements.

## The website

The website sets no cookies and runs no analytics. Every script, style sheet, font and image is
served from the site itself; it loads nothing from other servers. The theme you pick is
remembered in your browser's local storage and never sent anywhere. The host that serves the
pages may keep standard access logs, such as IP addresses and the pages requested, as any web
server does; YapShelf adds no tracking of its own.

## Your control

- Delete a single conversation, a project, an item or everything, at any time.
- Export everything as Markdown and a JSON backup.
- Turn off folder sync ("Disconnect") and delete the sync folder whenever you like.
- Removing the extension or clearing the website's data in your browser, deletes what each one
  stored. Files in a folder you chose for folder sync stay until you delete them and can be brought back.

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
