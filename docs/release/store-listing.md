# Chrome Web Store listing draft

Draft text for the Chrome Web Store Developer Dashboard. Nothing here has been submitted;
submitting is the owner's decision. Keep it in step with the manifest
(`apps/extension/wxt.config.ts`), [docs/permissions.md](../permissions.md) and
[PRIVACY.md](../../PRIVACY.md).

## Store listing

**Name** (from the manifest): YapShelf: a second brain from your AI chats

**Summary** (also from the manifest, 132 of 132 characters):

A second brain from your AI chats. Save ChatGPT, Claude, Gemini and more on your computer, see how they connect and find them again.

**Category:** Workflow & Planning (in the Productivity group)

**Language:** English

**Description:**

YapShelf turns the AI chats you already have into a second brain. It saves them on your own computer, connects the ones that belong together and keeps your notes and diagrams beside them. It is free, open source and works without an account.

SAVE
- Save the chat you have open with one click or press Alt+Shift+S (⌘⇧Y on Mac).
- Turn on automatic saving and the chats you have open keep themselves up to date.
- Import your whole history from the export file of ChatGPT or Claude.
- Pictures your AI makes are saved with the chat.
- Works on ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot. On sites other than ChatGPT and Claude it saves the messages the page has loaded so scroll to the top of a long chat first.

CONNECT AND FIND
- See your chats as a graph, grouped by topic. Choose one to see what it connects to and why.
- Add links and groups of your own.
- Search every chat, note and diagram by word or by meaning.
- See the words you use most and turn your chats into a picture or a video.

WRITE AND DECIDE
- Write Markdown notes and draw diagrams. They stand on their own or link to a chat.
- Highlight a passage as a decision, an idea or a question and jump back to it later.
- Keep prompts with blanks and type / in an empty message box to insert one. YapShelf never sends it for you.
- Compare two answers side by side.

USE IT WITH YOUR AI APPS
- Optional: let Claude, Codex, Cursor and other apps read your library through the YapShelf connector (MCP). They can search it, follow the connections and tidy up when you ask. Every change can be undone, new notes and decisions wait for your approval and nothing can be deleted by an AI app.

KEEP IT
- Choose a backup folder and your library comes back after a reinstall.
- Export to Markdown, PDF, Word, HTML, CSV or JSON.
- Share a library between two computers through your own cloud drive, locked with your passphrase.

There is no YapShelf server, no analytics and no tracking. Your library lives in your browser.

YapShelf is an independent open-source project and is not affiliated with
OpenAI, Anthropic, Google, xAI, DeepSeek, Perplexity or Microsoft.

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
