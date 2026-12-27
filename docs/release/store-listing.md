# Chrome Web Store listing

The text of the [listing](https://chromewebstore.google.com/detail/yapshelf-a-second-brain-f/dbkpjkgpkcojiidblafjkhaadjnliajk)
as entered in the Chrome Web Store Developer Dashboard. Submitting a change is the owner's decision. Keep it in step with the manifest
(`apps/extension/wxt.config.ts`), [docs/permissions.md](../permissions.md) and
[PRIVACY.md](../../PRIVACY.md).

## Store listing

**Name** (from the manifest): YapShelf: a second brain from your AI chats

**Summary** (also from the manifest, 132 of 132 characters):

A second brain from your AI chats. Save ChatGPT, Claude, Gemini and more on your computer, see how they connect and find them again.

**Category:** Workflow & Planning (in the Productivity group)

**Language:** English

**Description:**

<!-- The first submission was rejected for keyword spam because it listed seven sites. Name five sites or apps at most, link to
     the full list and use each keyword fewer than five times. A test in apps/web checks this. -->

YapShelf turns the AI conversations you already have into a second brain. It keeps them on your own computer, connects the ones that belong together and holds your notes and diagrams beside them. It is free, open source and works without an account.

CAPTURE
- Save the conversation you have open with one click or press Alt+Shift+S (⌘⇧Y on Mac).
- Turn on automatic saving if you want new replies kept while you work. It is off until you choose it.
- Bring your earlier history from a ChatGPT or Claude export file.
- Pictures your AI makes are kept too.
- Supported sites: https://yapshelf.pranaybathini.com/docs/extension/#sites
- On some sites only the messages the page has loaded are captured so scroll to the top of a long conversation first.

CONNECT AND FIND
- See everything as a graph, grouped by topic. Choose any point to see what it connects to and why.
- Add links and groups of your own.
- Search by word or by meaning.
- See the words you use most and turn them into a picture or a video.

WRITE AND DECIDE
- Write in Markdown and draw diagrams. They stand on their own or link to a conversation.
- Highlight a passage as a decision, an idea or a question and jump back to it later.
- Keep prompts with blanks and type / in an empty message box to insert one. You always press Send yourself.
- Compare two answers side by side.

USE IT WITH YOUR AI APPS
- Optional: let AI apps on your computer read your library through a local connector (MCP). They can search it, follow the connections and tidy up when you ask. Every change can be undone, new entries wait for your approval and nothing can be deleted by an AI app.

KEEP IT
- Choose a backup folder and your library comes back after a reinstall.
- Export to Markdown, PDF and other common formats.
- Share between two computers through your own cloud drive, locked with your passphrase.

YOUR DATA
The extension reads the conversation you save and stores it in your browser. There is no YapShelf server, no analytics and no tracking.

This is an independent open-source project. It is not affiliated with or endorsed by the companies whose sites it supports.

**Screenshots (1280x800)**, in [store-images](store-images), in this order: the graph, saving a chat from the popup, notes, words and
prompts. All of them show the sample library. `node scripts/store-images.mjs` in `apps/web` makes them again from the screens of the website.

**Small promo tile (440x280):** [small-tile.png](store-images/small-tile.png), made by the same script.

## Privacy practices tab

**Single purpose description:**
YapShelf lets people save, organize, search and reuse their own AI conversations, with their prompts and
notes, in a library stored in their browser.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `contextMenus` | Adds right-click entries on supported chat pages so the user can save a selected passage as a clip or save a selection or a whole message as a decision, idea, question or note. |
| `storage` | Keeps the backup reminder timestamp, inline highlighter, slash prompt launcher, automatic filing and automatic saving preferences in `chrome.storage.local`. |
| `unlimitedStorage` | Keeps the browser from clearing the saved library when disk space runs low. The library is only on the user's device so a cleared one would be lost. |
| Optional access to `https://images.openai.com/*`, `https://chatgpt.com/*`, `https://claude.ai/*` | Requested for **Export with images (zip)** to fetch linked pictures. The first one is also requested by **Load pictures** and **Allow access and save again**, to keep pictures an answer took from the web. Saving and plain Markdown export work if declined. |
| Content script on `https://chatgpt.com/*`, `https://chat.openai.com/*`, `https://claude.ai/*`, `https://gemini.google.com/*`, `https://grok.com/*`, `https://chat.deepseek.com/*`, `https://www.perplexity.ai/*`, `https://copilot.microsoft.com/*`, `https://copilot.com/*` | Reads an open conversation for manual saves, highlights, message links or enabled automatic saves. Also supports inserting prompts into compatible editors. |

YapShelf has no required host permissions and does not request `tabs`, `activeTab`, `scripting`, `cookies`,
`webRequest`, `downloads` or access to all sites.

**Remote code:** No, I am not using remote code. All code is bundled in the package.

**Data usage:** The extension processes website content locally. It does not send chats to
the developer. Claude capture can request the open conversation from Claude. ChatGPT
and Claude saves and optional image exports can request pictures from supported hosts.
Inserting a prompt puts its text in the chosen site's editor. Users can export files, exchange
encrypted copies through their own folder service or create a readable local MCP mirror.
Connected AI clients may send the data they read to their providers.

Certifications to tick in the dashboard (the publisher ticks these, not this draft):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** Verify anonymous access to `https://yapshelf.pranaybathini.com/privacy/`
before submission. If the release build overrides `YAPSHELF_SITE_URL`, use its public address.

## Notes for review

- Use a signed-in test conversation with synthetic content. Automatic saves are off by default.
- Test instructions: open any conversation on claude.ai or chatgpt.com, click the toolbar icon
  and press "Save this chat", then open the library from the popup.

## Before submitting

- Include GPL-3.0-or-later and the required third-party notices in the zip
  ([third-party notices](../licenses/third-party.md)).
- `pnpm --filter @yapshelf/extension zip` from a clean checkout of the release commit.
- The release checks in `.claude/skills/yapshelf-release-review/SKILL.md` pass.
