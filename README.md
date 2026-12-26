# YapShelf

A second brain from the chats you already have. YapShelf is a free Chrome extension that saves your chats from ChatGPT, Claude, Gemini, Grok, Perplexity,
DeepSeek and Copilot in one library on your own device. See how they connect, add your own notes and diagrams and let any AI app pick up where you left off.
YapShelf works without an account and your library stays on your device unless you choose to share or export it.

[Try the web workspace](https://yapshelf.pranaybathini.com/app/) · [Install from source](#install-from-source) · [Privacy](PRIVACY.md) · [Blog](https://yapshelf.pranaybathini.com/blog/) · [Roadmap](docs/roadmap.md)

![The graph of a sample library: chats as dots in the colours of their topics, with lines between those that belong together](apps/web/public/shots/graph-light.webp)

## Try it

Open the web workspace and load the demo: 28 sample chats with projects, notes, diagrams and decisions. Look at the
graph, search for a phrase or save a passage as a decision. The web workspace has its own browser storage. To capture an open chat, use the
extension.

| Task | Where to start |
| --- | --- |
| Reuse a prompt | In **Prompts**, save a template such as `Plan a {{days}}-day visit to {{city}}`. Type `/` in an empty supported composer to fill and insert it. You decide when to send. |
| Save a conversation | Click **Save this chat** in the popup or press **Alt+Shift+S (⌘⇧Y on Mac)**. Reopen it offline in **Library**. |
| Organize a project | Highlight a passage, review suggested decisions and build a Markdown brief with sources. |
| Write and draw | **Notes** and **Diagrams** stand on their own. Type `[[` in a note to link to a chat, another note or a diagram, when that helps. |
| Explore the library | In **Graph**, choose a chat to see what it connects to and why and add links and groups of your own. **Insights** shows your words. **Export** saves a chart as a picture, a video, a diagram or data. |
| Give it to your AI | Under **Connections**, set up the local [MCP server](apps/mcp/README.md) for Claude, Codex, Cursor and others. They can search the library and follow its connections and link, tag, group and draw when you ask. Every such step can be undone. |
| Keep a backup | In **Settings → Backup and import**, export JSON. Store it privately. For encrypted files, use **Encrypted copies**. |

![A note with links to two chats and a diagram and a to-do list](apps/web/public/shots/note-light.webp)

## Supported sources

| Provider | Capture from an open chat | Import |
| --- | --- | --- |
| ChatGPT and Claude | Saved by you or automatically if you turn that on; with pictures | Official exports or labeled transcripts |
| Gemini, Grok, Perplexity, DeepSeek and Microsoft Copilot | Saved by you or automatically if you turn that on: the messages the page has loaded (newer) | Labeled transcripts |

The extension supports clips, highlights and links back to messages. Site layouts can change.
Check long conversations for missing turns. If capture fails, import a supported file and
report the problem with a synthetic example. Claude Code session files also import as JSONL.

## Install from source

The extension is not in the Chrome Web Store yet. With Node 22 and pnpm 10 installed, run these commands
from the root of your checkout.

```sh
pnpm install --frozen-lockfile
pnpm --filter @yapshelf/extension build
```

In Chrome 120 or later, open `chrome://extensions`, enable **Developer mode**, click
**Load unpacked** and select `apps/extension/.output/chrome-mv3`. Pin YapShelf and reload any
open chat tabs. To update, back up your library, rebuild in the same directory and click
**Reload** on the existing extension. Removing it erases the library in the browser so choose a
folder under **Settings → Backup folder** first; **Bring back my library** takes it from there.

## Storage and integrations

- **Two computers.** There is no hosted YapShelf cloud. **Encrypted copies → Share with another computer** uses a private
  folder that your own cloud drive syncs ([how it works](docs/architecture/overview.md#encrypted-copies)).
  Keep YapShelf open on both. Deletions can reappear after a merge. Image bytes are excluded.
- **Local intelligence.** Search and extraction work offline. An installed browser model is
  optional. [Review suggestions and sources](docs/architecture/overview.md#search-and-summaries)
  before using an answer.
- **MCP.** The [local stdio server](apps/mcp/README.md) reads your backup folder.
  That folder and the browser database are readable in plaintext. Connected AI clients can send
  retrieved data to their providers even in read-only mode.

See [permissions](docs/permissions.md) and the [privacy policy](PRIVACY.md) for site access,
image requests and what happens when you insert a prompt or export data.

## Development

```sh
pnpm --filter @yapshelf/web dev
pnpm check
pnpm e2e
```

The first command starts the website. Run the checks in another terminal. Browser tests need
Chromium. See [Contributing](CONTRIBUTING.md), [Testing](docs/testing.md) and the
[launch checklist](docs/qa/v1-launch-checklist.md).

Start with the [architecture](docs/architecture/overview.md), [data model](docs/architecture/data-model.md)
and [package contracts](docs/architecture/contracts.md). The [UI guide](packages/ui/README.md)
covers components and accessibility. See the [changelog](CHANGELOG.md) for release history.

Follow the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities [privately](SECURITY.md).
Keep personal conversation content out of issues and pull requests.

## License

[GPL-3.0-or-later](LICENSE) · [Third-party notices](docs/licenses/third-party.md)
