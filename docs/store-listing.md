# Chrome Web Store listing draft

Draft text for the Chrome Web Store Developer Dashboard. Nothing here has been submitted;
submitting is the owner's decision. Keep it in step with the manifest
(`apps/extension/wxt.config.ts`), [docs/permissions.md](permissions.md) and
[PRIVACY.md](../PRIVACY.md).

## Store listing

**Name** (from the manifest): YapShelf: save and organize your AI chats

**Summary** (132 characters max; this is the manifest description, 123 characters):
Save, search, highlight and organize your ChatGPT and Claude conversations into projects.
Everything stays in your browser.

**Category:** Productivity

**Language:** English

**Description:**

YapShelf keeps your ChatGPT and Claude conversations in one place, on your own device, and turns
them into something you can work from.

- Save the conversation you have open with one click, or press Alt+Shift+S.
- Import your full history from the official ChatGPT or Claude data export.
- Right-click a passage or a message and save it as a decision, idea, question or note. Jump back
  to it later, in YapShelf or on the original site.
- Group conversations from any AI into projects, with a project memory that keeps every
  revision.
- Keep a history of decisions: a replaced decision stays linked to the one that replaced it.
- Search every conversation, message, highlight and note.
- Copy a project's context (memory, current decisions, open questions, excerpts) into a new chat.
- Back up everything to one file, or export Markdown.
- Optional: sync your library to a folder on your computer so AI apps can read it through the
  YapShelf MCP server. Anything an AI app saves waits for your approval.

Private by design: there is no account and no YapShelf server, no analytics and no tracking.
Your library is stored only in your browser. YapShelf reads a page only when you ask it to save
or highlight, and only on chatgpt.com, chat.openai.com and claude.ai.

YapShelf is an independent open-source project and is not affiliated with OpenAI or Anthropic.

**Screenshots (1280x800)**, to capture from the built extension: popup on a Claude conversation
with a project assigned; the workspace Home; a project's Decisions tab with history; a
conversation in the reader with highlights; the Context tab with a package preview.

**Small promo tile (440x280):** to design from `apps/extension/assets/icon.svg`.

## Privacy practices tab

**Single purpose description:**
YapShelf lets people save, organize, search and reuse their own ChatGPT and Claude conversations
in a library stored in their browser.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `contextMenus` | Adds right-click entries on ChatGPT and Claude pages so the user can save a selected passage as a clip, or save a selection or a whole message as a decision, idea, question or note. |
| `storage` | Stores two local settings: the time of the last backup, used for a backup reminder in the popup, and whether the inline Highlight button is shown. Nothing is synced or sent. |
| Content script on `https://chatgpt.com/*`, `https://chat.openai.com/*`, `https://claude.ai/*` | Reads the conversation the user has open, only when the user saves, highlights or follows a link back to a saved message. These are the only sites the extension supports. |

YapShelf does not request host permissions, `tabs`, `activeTab`, `scripting`, `cookies`,
`webRequest`, `downloads` or access to all sites.

**Remote code:** No, I am not using remote code. All code is bundled in the package.

**Data usage:** YapShelf does not collect or transmit user data. Conversation text the user
chooses to save ("Website content") is processed and stored only on the user's device and is
never sent to the developer or any third party. Folder sync writes a file to a folder the user
picks on their own computer; it is off by default.

Certifications to tick in the dashboard (the publisher ticks these, not this draft):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** the website's `/privacy/` page once the site has a public address (the
site address is still the placeholder `https://yapshelf.example`; see `YAPSHELF_SITE_URL` in
`.env.example`).

## Notes for review

- The extension never automates or bypasses the AI services. It reads only a conversation the
  signed-in user already sees, when the user asks.
- Test instructions: open any conversation on claude.ai or chatgpt.com, click the toolbar icon
  and press "Save this chat", then open the library from the popup.

## Before submitting

- Include GPL-3.0-or-later and the required third-party notices in the zip
  ([docs/license-decision.md](license-decision.md)).
- `pnpm --filter @yapshelf/extension zip` from a clean checkout of the release commit.
- The release checks in `.claude/skills/yapshelf-release-review/SKILL.md` pass.
