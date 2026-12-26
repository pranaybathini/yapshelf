# What YapShelf can access

The Chrome extension needs three browser permissions. `contextMenus` adds right-click
actions to save clips and highlights. `storage` remembers the backup timestamp and your
preferences for highlighting, slash prompts, automatic saving and project filing.
The
library itself lives in IndexedDB; `unlimitedStorage` keeps the browser from clearing it when the disk
runs low.

## Host access

The extension runs a content script on eight HTTPS hosts. It does not request access to
all websites. Chrome can show site access for these matches even without a required
`host_permissions` entry.

| Sites | What the extension can do |
| --- | --- |
| `chatgpt.com`, `chat.openai.com`, `claude.ai` | Save and highlight the open chat, follow source links and optionally save visible replies automatically. Claude can request the open conversation from Claude using your session. |
| `gemini.google.com`, `grok.com`, `chat.deepseek.com`, `www.perplexity.ai`, `copilot.microsoft.com`, `copilot.com` | Experimental capture of loaded messages, optionally also automatic, clips, highlights and source links. |

In supported editors, typing `/` in an empty composer opens saved prompts. Inserting a
prompt exposes that draft to the site. You still choose when to send. Turn off the launcher,
inline highlighting or automatic saving in **Chat preferences**. Automatic saving starts off.

A save, manual or automatic, can fetch the pictures shown in the conversation.
**Export with images (zip)** can request optional access to `https://images.openai.com/*`,
`https://chatgpt.com/*` and `https://claude.ai/*`. You can decline and export Markdown.

## Files and sharing

You grant access to a folder through the browser picker. Use separate folders for
encrypted copies and the readable MCP mirror. Disconnecting stops updates and leaves
existing files in place. Connected AI clients can share retrieved data with their providers.

See the [privacy policy](../PRIVACY.md) for details. Maintainers should compare the
[manifest reference](../apps/extension/PERMISSIONS.md) with the [store listing](release/store-listing.md)
whenever permissions change.

When a ChatGPT save misses pictures an answer took from the web, **Allow access and save again** in the popup and **Load pictures** on the saved chat request optional access to `https://images.openai.com/*`. While granted, saves (also automatic ones) and **Load pictures** can download those pictures from that host without cookies or a referrer. Reading a saved chat makes no image requests until you choose **Load pictures**.
