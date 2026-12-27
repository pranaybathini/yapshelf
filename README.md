<div align="center">

<img src="apps/extension/assets/icon.svg" alt="" width="72" height="72">

# YapShelf

**A second brain from the AI chats you already have.**

YapShelf is a free Chrome extension that saves your chats from ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot<br>
on your own computer, shows how they connect and lets your AI apps read them.

[![Licence GPL 3.0](https://img.shields.io/badge/licence-GPL--3.0-2457c5)](LICENSE)
[![Chrome 120 or newer](https://img.shields.io/badge/Chrome-120%2B-2457c5?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/yapshelf-a-second-brain-f/dbkpjkgpkcojiidblafjkhaadjnliajk)
[![Works with MCP](https://img.shields.io/badge/MCP-Claude%20%C2%B7%20Codex%20%C2%B7%20Cursor-2457c5)](apps/mcp/README.md)
[![No account](https://img.shields.io/badge/account-none-2457c5)](PRIVACY.md)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-c2255c)](https://github.com/sponsors/pranaybathini)

[**Add to Chrome**](https://chromewebstore.google.com/detail/yapshelf-a-second-brain-f/dbkpjkgpkcojiidblafjkhaadjnliajk) · [Try the demo](https://yapshelf.pranaybathini.com/app/) · [Guides](https://yapshelf.pranaybathini.com/docs/) · [Blog](https://yapshelf.pranaybathini.com/blog/) · [Support the project](#support-the-project)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/shots/graph-dark.webp">
  <img src="apps/web/public/shots/graph-light.webp" alt="The graph of a library. One chat is selected, the chats it connects to are in colour and the rest are grey." width="880">
</picture>

</div>

## Why

You work things out with AI every day and then the chat disappears into a long history that belongs to one app. The next
app knows nothing about it.

YapShelf keeps those chats in one library that is yours. You do not have to file anything or write links. It is useful from the
first import and it gets better while you go on chatting.

## What it does

**Saves your chats.** Click once, press a shortcut or let new chats save themselves. You can also import the whole export file
from ChatGPT or Claude.

**Connects them.** Chats about the same thing find each other in a graph. Choose one to see what it belongs to and why. You can add
links and groups of your own and turn the whole thing into a sphere, a heart or your name.

**Finds the answer again.** Search every chat, note and diagram at once, by word or by meaning. You can also ask a
question and get the passages that answer it.

<table>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/shots/note-dark.webp"><img src="apps/web/public/shots/note-light.webp" alt="A note with links to two chats and a to-do list"></picture></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/shots/words-dark.webp"><img src="apps/web/public/shots/words-light.webp" alt="The words of a library as a cloud"></picture></td>
</tr>
<tr>
<td align="center">Markdown notes and Excalidraw diagrams beside your chats</td>
<td align="center">The words that you and the AI use most</td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/shots/prompt-dark.webp"><img src="apps/web/public/shots/prompt-light.webp" alt="A saved prompt with two blanks filled in"></picture></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/shots/heart-dark.webp"><img src="apps/web/public/shots/heart-light.webp" alt="28 chats arranged as a heart"></picture></td>
</tr>
<tr>
<td align="center">Prompts with blanks that you insert by typing <code>/</code></td>
<td align="center">A year of chats as a picture or a video</td>
</tr>
</table>

There is more, such as projects with a history of decisions, comparing two answers, backups that survive a reinstall and export to
Markdown, PDF or Word. The [guides](https://yapshelf.pranaybathini.com/docs/) and the [blog](https://yapshelf.pranaybathini.com/blog/) show how
each of them works.

## Give your AI apps a memory

YapShelf comes with a small [MCP](https://modelcontextprotocol.io) connector. Claude, Codex, Cursor and other apps can use it to look things up in your
library, follow the connections and tidy up when you ask.

> What did we decide about offline maps and why?

> Put my baking chats in one group.

Every change can be undone, new notes wait for your approval and no AI app can delete a chat. The
[connector guide](apps/mcp/README.md) has the setup for each app.

## Install

Add YapShelf from the [Chrome Web Store](https://chromewebstore.google.com/detail/yapshelf-a-second-brain-f/dbkpjkgpkcojiidblafjkhaadjnliajk), pin it and reload the chat tabs you have open.

Then open **Settings → Backup folder** and choose a folder. Chrome deletes the data of an extension when you remove it and this
folder is how you get your library back.

To look around first, open the [demo](https://yapshelf.pranaybathini.com/app/) and load the 28 sample chats.

### Build it yourself

You need Node 22 and pnpm 10. A copy you build has a library of its own, separate from the one of the store version.

```sh
git clone https://github.com/pranaybathini/yapshelf.git
cd yapshelf
pnpm install --frozen-lockfile
pnpm --filter @yapshelf/extension build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the folder `apps/extension/.output/chrome-mv3`.

## Your chats stay with you

There is no account, no YapShelf server and no tracking. Your library is stored in your browser and in the folder you choose. Neither
of the two is encrypted so keep that folder private. If you connect an AI app then the passages it reads go to the company behind it.

Read the [privacy policy](PRIVACY.md), what each [permission](docs/permissions.md) is for and how to [report a security problem](SECURITY.md).

## Support the project

YapShelf is free and has no paid version. If it is useful to you then a star helps other people find it and a small sponsorship helps me
spend more time on it.

[GitHub Sponsors](https://github.com/sponsors/pranaybathini) · [Ko-fi](https://ko-fi.com/pranaybathini) · [Buy Me a Coffee](https://buymeacoffee.com/pranaybathini)

## Contribute

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and please leave private chats out of issues.

```sh
pnpm --filter @yapshelf/web dev   # the website and the demo
pnpm check                        # types, lint, unit tests and builds
pnpm e2e                          # browser tests
```

| Folder | What is in it |
| --- | --- |
| [`packages/core`](packages/core) | Storage, import and export, search and connections |
| [`packages/ui`](packages/ui) | Design tokens and shared components |
| [`packages/workspace`](packages/workspace) | The screens of the library |
| [`apps/extension`](apps/extension) | The Chrome extension |
| [`apps/mcp`](apps/mcp) | The connector for AI apps |
| [`apps/web`](apps/web) | The website, the guides and the demo |

The [architecture overview](docs/architecture/overview.md) explains how they fit together. What comes next is on the
[roadmap](docs/roadmap.md) and what changed is in the [changelog](CHANGELOG.md).

## Licence

[GPL-3.0-or-later](LICENSE), with [notices](docs/licenses/third-party.md) for the libraries it uses. Made by
[Pranay Bathini](https://pranaybathini.com).
