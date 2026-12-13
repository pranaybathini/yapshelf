# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.2.x (YapShelf, unreleased, `main`) | Yes |
| 0.1.x (Threadkeep) | No. Update to 0.2; existing data is kept. |

Only the latest code on the default branch receives fixes until the first public release.

## Reporting a vulnerability

Please report security problems privately, through GitHub's private vulnerability reporting:
open the repository's **Security** tab and choose **Report a vulnerability**. If that is not
available, contact the maintainer via GitHub and ask for a private channel. Do not open a public
issue, and do not include real conversation content in a report; a small made-up example is
enough.

Please include:

- which part is affected (extension, web workspace, MCP server, folder sync, website),
- the version or commit,
- steps to reproduce, and what an attacker gains,
- any proof-of-concept file (for example a crafted export, backup or inbox file).

The maintainer will acknowledge the report as soon as possible, keep you informed while it is
fixed, and credit you in the release notes unless you ask not to be.

## Scope

In scope:

- **Extension**: the background worker's message handling, the content script on chatgpt.com,
  chat.openai.com and claude.ai, the popup, context menus and the library page; anything that
  lets a web page, another extension or a crafted file read or change the library, run script in
  an extension page, or make the extension send data anywhere.
- **Imports**: ChatGPT and Claude exports and YapShelf/Threadkeep backups (parsing, size limits,
  rendering of their content).
- **Rendering**: Markdown and conversation text in the workspace (HTML injection, script, remote
  image or tracking-pixel loading, unsafe links).
- **Folder sync**: `yapshelf-library.json` and `yapshelf-inbox.json`, including the inbox review
  gate (an inbox entry must only ever create *suggested* items, may only edit items that MCP
  created, and must not change what the user wrote or approved).
- **MCP server** (`apps/mcp`): path handling and symbolic links in the library folder, inbox and
  audit-log writes, size limits, read-only mode, and how library content is labelled for AI
  clients (prompt injection through saved conversations).
- **Website and web workspace** (`apps/web`): the content security policy and anything that loads
  third-party resources.

Out of scope:

- Vulnerabilities in ChatGPT, Claude or other AI providers themselves.
- An attacker who already controls your user account or can write anywhere on your disk; they
  can read the browser profile or the sync folder directly. (Reports that such access can be
  *escalated* through YapShelf are in scope.)
- What an AI client does with data after the MCP server hands it over, beyond how YapShelf labels
  that data.
- Denial of service that needs the user to import a deliberately huge file and only affects
  their own browser tab.

## Design notes

How the current code defends itself, and the risks that remain, are described in
[docs/security/threat-model.md](docs/security/threat-model.md). The extension's permissions are
listed in [docs/permissions.md](docs/permissions.md).
