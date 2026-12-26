# Chrome Web Store listing draft

Experimental manual capture, highlights and message links run on
`https://gemini.google.com/*`, `https://grok.com/*`, `https://chat.deepseek.com/*`,
`https://www.perplexity.ai/*`, `https://copilot.microsoft.com/*` and `https://copilot.com/*`. These adapters read
loaded messages on saved chat pages. They do not call provider APIs or download image files.
Automatic saving is optional, off by default and limited to the chat that is visible on a supported site.
When enabled, it reads settled replies and saves text locally, including via Claude’s existing
same-site conversation request. Turn it off in Chat preferences. Existing saves are retained.
The optional browser model runs locally on selected chats or matching search results.

Draft text for the Chrome Web Store Developer Dashboard. Nothing here has been submitted;
submitting is the owner's decision. Keep it in step with the manifest
(`apps/extension/wxt.config.ts`), [docs/permissions.md](../permissions.md) and
[PRIVACY.md](../../PRIVACY.md).

## Store listing

**Name** (from the manifest): YapShelf: save and organize your AI chats

**Summary** (129 of 132 characters):

Save AI chats locally, find them later and reuse prompts across ChatGPT, Claude, Gemini, Grok, DeepSeek, Perplexity and Copilot.

**Category:** Productivity

**Language:** English

**Description:**

YapShelf keeps your saved AI conversations in one place, on your own device and turns
them into something you can work from.

- Save the conversation you have open with one click or press Alt+Shift+S (⌘⇧Y on Mac).
- Save reusable prompts with variables. Type `/` in an empty supported composer to insert a prompt without sending it.
- Import your full history from the official ChatGPT or Claude data export.
- Right-click a passage or a message and save it as a decision, idea, question or note. Jump back
  to it later, in YapShelf or on the original site.
- Group conversations from any AI into projects, with a project memory that keeps every
  revision.
- Keep a history of decisions: a replaced decision stays linked to the one that replaced it.
- Search every conversation, message, highlight and note.
- See how your chats connect in a graph and add links and groups of your own.
- Write notes and draw diagrams. They stand on their own or link to a chat when that helps.
- Copy a project's context (memory, current decisions, open questions, excerpts) into a new chat.
- Export Markdown, download a backup or exchange encrypted copies using a folder you control.
- Optional: keep a copy of your library in a folder on your computer. Choose that folder again after
  a reinstall and everything comes back.
- Optional: let AI apps read that folder through the YapShelf MCP server. They can search your
  chats and follow the connections. Anything an AI app saves waits for your approval.

Private by design: there is no account and no YapShelf server, no analytics and no tracking.
Your primary library lives in your browser. You can save manually on ChatGPT, Claude, Gemini, Grok, DeepSeek, Perplexity and Copilot. Saving is experimental on every site except ChatGPT and Claude. Automatic saving works on all of them and is off until you turn it on.

YapShelf is an independent open-source project and is not affiliated with
OpenAI, Anthropic, Google, xAI, DeepSeek, Perplexity or Microsoft.

**Screenshots (1280x800)**, in [store-images](store-images), taken from the built extension with demo data: popup on a Claude conversation
with a project assigned; one chat in the graph with what it connects to; a note with links and to-dos; a
diagram; a project's Decisions tab with history.

**Small promo tile (440x280):** [small-tile.png](store-images/small-tile.png), made from `apps/extension/assets/icon.svg`.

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
