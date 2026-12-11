# Chrome Web Store listing draft

Draft text for the Chrome Web Store Developer Dashboard. Nothing here has been submitted.

## Store listing

**Name:** Threadkeep: save and search your AI chats

**Summary (132 characters max):**
Save, search and export your ChatGPT and Claude conversations as Markdown. Everything stays in your browser.

**Category:** Productivity

**Language:** English

**Description:**

Threadkeep keeps a searchable archive of your own ChatGPT and Claude conversations, right in
your browser.

- Save the conversation you have open with one click, or press Alt+Shift+S.
- Import your full history from the official ChatGPT or Claude data export.
- Right-click any passage on ChatGPT or Claude to save it as a clip.
- Search across everything you saved, and filter by ChatGPT, Claude or clips.
- Export one conversation as Markdown, or everything as a zip of Markdown files with a backup.

Private by design: there is no account and no server. Your conversations are stored only in your
browser, and Threadkeep never sends them anywhere. It only reads a page when you ask it to save,
and only on chatgpt.com, chat.openai.com and claude.ai.

Threadkeep is an independent project and is not affiliated with OpenAI or Anthropic.

**Screenshots (1280x800):** popup on a ChatGPT conversation; library with search results; reader
view with code; import finished notice; export menu. To be captured from the built extension.

**Small promo tile (440x280):** to be designed from `assets/icon.svg`.

## Privacy practices tab

**Single purpose description:**
Threadkeep lets people save, search and export their own ChatGPT and Claude conversations in a
local archive in their browser.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `contextMenus` | Adds one "Save selection to Threadkeep" item on ChatGPT and Claude pages, so the user can save a selected passage as a clip. |
| Content script on `https://chatgpt.com/*`, `https://chat.openai.com/*`, `https://claude.ai/*` | Reads the conversation the user has open, only when the user clicks Save, presses the shortcut or uses the right-click item. These are the only sites the extension supports. |

Threadkeep does not request `tabs`, `storage`, `scripting`, `cookies`, `webRequest`, `downloads`
or access to all sites.

**Remote code:** No, I am not using remote code. All code is bundled in the package.

**Data usage:** Threadkeep does not collect or transmit user data. Conversation text the user
chooses to save ("Website content") is processed and stored only on the user's device and is
never sent to the developer or any third party.

Certifications to tick in the dashboard (the publisher ticks these, not this draft):
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** needs a public URL for `docs/privacy-policy.md` (for example a GitHub
Pages site or a page on the developer's website).

## Notes for review

- The extension never bypasses or automates the AI services. It only reads a conversation the
  signed-in user already sees, when the user asks.
- Test instructions for reviewers: open any conversation on claude.ai or chatgpt.com, click the
  toolbar icon and press Save, then click "Open library".
