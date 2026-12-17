# Browser test plan (manual and Playwright MCP)

A numbered plan for testing YapShelf 0.1.0 on your own machine before a release. It covers what
the unit tests and the Playwright suites cannot: the live ChatGPT and Claude sites, Chrome's
right-click menu and keyboard commands, the folder picker and its permission prompts, and real
MCP clients.

Record each result as **Pass**, **Fail** (with what happened) or **Blocked** (with why). Use a
test account or conversations with nothing private in them; do not attach real conversation
content to an issue.

**Playwright MCP.** Steps marked *(PW-MCP)* can be driven by an AI client through a Playwright
MCP server, as long as the browser it controls has the unpacked extension loaded (a persistent
Chrome profile where you loaded it once by hand). Steps marked *(manual)* need a person: Chrome's
context menu, extension keyboard commands, the folder picker and permission prompts, and
signing in to ChatGPT or Claude.

## 0. Setup

0.1 *(manual)* Use Chrome 120 or newer (or another Chromium browser for folder sync). Node 22
and pnpm 10 installed.

0.2 *(manual)* Build from a clean checkout of the commit under test:

```sh
pnpm install --frozen-lockfile
pnpm check            # typecheck, lint, unit tests, build
```

Expected: every step succeeds; `pnpm test` reports 559 passing tests (or the current number in
[docs/testing.md](../testing.md)).

0.3 *(manual)* Run the Playwright suites:

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium
pnpm e2e
```

Expected: both suites pass (`apps/extension/e2e`, `apps/web/e2e`).

0.4 *(manual)* Load the extension: `chrome://extensions` → Developer mode on → Load unpacked →
`apps/extension/.output/chrome-mv3`. Pin YapShelf.
Expected: the card shows "YapShelf: save and organize your AI chats", version 0.1.0, no errors.
"Details" lists no site access beyond chatgpt.com, chat.openai.com and claude.ai.

0.5 *(manual)* Open `apps/extension/.output/chrome-mv3/manifest.json`.
Expected: `permissions` is exactly `["contextMenus", "storage"]`; no `host_permissions`;
content-script matches are the three hosts; CSP is
`script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'`.

0.6 *(manual)* Upgrade path (do once): in a profile with Threadkeep 0.1 installed and some saved
chats, load the 0.1.0 build over it (same extension id, e.g. by replacing the unpacked folder
and clicking reload). Expected: every saved chat is still in the library.

## 1. Capture on the live sites

1.1 *(manual)* Sign in to chatgpt.com. Open a finished conversation with at least 10 messages,
including a code block and a list. Click the YapShelf toolbar button, then **Save this chat**.
Expected: "Saved: N messages." with a **View** link; N matches the visible messages. **View**
opens the conversation in the library; code blocks and lists render as Markdown; no images or
remote content load.

1.2 *(manual)* Press **Save again** without changes. Expected: "Already saved, nothing new."

1.3 *(manual)* Add one message to the chat, wait for the reply to finish, save again.
Expected: "Updated: N+2 messages."

1.4 *(manual)* Start a long reply and press Save while it is still being written.
Expected: an error that ChatGPT is still writing a reply; nothing saved.

1.5 *(manual)* Repeat 1.1–1.4 on claude.ai. Expected: the same results ("Claude is still writing
a reply" for 1.4).

1.6 *(manual)* On a chat page press **Alt+Shift+S** without opening the popup.
Expected: the toolbar badge shows ✓ for about 4 seconds; hovering the button shows
"YapShelf: Saved: <title>".

1.7 *(manual)* Open chat.openai.com (if it still serves conversations) and repeat 1.1.
Expected: saved as a ChatGPT conversation.

1.8 *(manual)* Open the popup on an unsupported page (for example `https://example.com`).
Expected: the popup explains the page is not supported and offers **Open library**.

1.9 *(manual)* Open a new, empty chat (no conversation id in the address) and open the popup.
Expected: it asks you to open a saved conversation first; nothing saved.

## 2. Partial-capture warning

2.1 *(manual)* On chatgpt.com open a very long conversation and, without scrolling through it,
save from the popup. Expected: if the page had not loaded every turn, the save succeeds and a
warning "Some messages may be missing from this copy." lists how many parts were not loaded,
with advice to scroll and save again or import the export. If no warning appears, scroll to the
top and confirm the saved message count matches the page.

2.2 *(manual)* Save a ChatGPT conversation containing an image-only or canvas message.
Expected: a warning that a part had no readable text and was left out.

2.3 *(manual)* Use the shortcut (1.6) on a chat that produces a warning. Expected: the badge
shows **!** in amber and the button tooltip includes the first warning.

2.4 *(manual, live sites)* **Long chat.** On chatgpt.com open a conversation of 100+ messages,
scrolled to the bottom, and save from the popup without scrolling. Expected: the page scrolls up
by itself while older turns load (it may take several seconds), ends back where you were, and
"Saved: N messages" matches the real count; the first saved message is your first message.
Report if: it saved fewer messages, the popup warns that the chat starts with a reply, or the page
loses the messages near the bottom while you scroll (ChatGPT removing far-off turns). Note which
element scrolled if you can (DevTools: the nearest ancestor of a message with `overflow: auto`).
2.5 *(manual, live sites)* **Code.** Save a chat whose reply has a multi-line code block, with blank
lines and indentation, on both sites. Open it in the library. Expected: every line is there, in
order, with the right language label, and Copy gives the same text as the site's own Copy.
2.6 *(manual, live sites)* **Pictures.** Save a chat with a picture you uploaded and one the AI made.
Expected: both show in the library reader, with the network off too. If one shows as "Image not
loaded", the save said how many pictures could not be kept; note which site and kind of image
(upload, generated, chart).
2.7 *(manual, live sites)* **Canary.** Run `pnpm canary` (see `docs/testing.md`) against a test chat
on each site. Expected: PASS for both, with the saved count equal to the page's count. Run it
weekly and before each release; if it fails, attach the layout report it writes.
2.8 *(manual, live sites)* **Site changes.** In DevTools on a chat page, rename the attribute
`data-message-author-role` (or `data-testid="user-message"` on Claude) on a few messages, then save.
Expected: either a normal save with the warning that a backup method was used, or an honest error
with the "Other ways to keep this chat" panel. Never a silent partial copy.
## 3. Highlights

Do on both chatgpt.com and claude.ai.

3.1 *(manual)* Select a sentence inside an assistant message, right-click → **Save to YapShelf
as** → **Decision**. Expected: badge ✓ and tooltip "Decision highlight saved". The chat is saved
too (if it was not already). In the library, the conversation shows the passage marked, and
Knowledge lists a Decision whose content is the passage, review state approved.

3.2 *(manual)* Repeat 3.1 with **Idea**, **Question** and **Note**. Expected: one item of each
type; Question starts with status open.

3.3 *(manual)* Right-click on a message without selecting text → **Save this message to YapShelf
as** → **Note**. Expected: a Note whose content is the whole message.

3.4 *(manual)* Repeat 3.1 with the same passage and type. Expected: tooltip "Decision highlight
was already saved"; no second item.

3.5 *(manual)* Select text and use **Save selection to YapShelf as a clip**. Expected: a clip
appears in Conversations (filter "Clips").

3.6 *(manual)* Select text and click the inline **Highlight** button that appears next to the
selection. Expected: a panel "Save to YapShelf as" with the four types, an optional comment and
Save/Cancel; keyboard works (arrow keys between types, Escape closes). Save with a comment.
Expected: "Saved as <type>"; the comment shows on the item in the library.

3.7 *(manual)* Set a key for **Save the selected passage as a highlight** at
`chrome://extensions/shortcuts`. Select text, press it. Expected: the same panel opens. With no
selection on a non-chat page, nothing happens and no error appears.

3.8 *(manual)* Right-click on a non-chat site. Expected: no YapShelf entries in the menu.

## 4. Jump to message

4.1 *(PW-MCP)* In the library, open a Decision from step 3.1 → **Jump to message**.
Expected: the reader opens the conversation scrolled to that message, with the passage marked.

4.2 *(PW-MCP)* In the reader's "Highlights and knowledge" panel, choose **Show in
conversation** on a highlight. Expected: the reader scrolls to and outlines that message.

4.3 *(manual)* On the same highlight choose **Open on ChatGPT** (or **Open on Claude**).
Expected: a new tab opens the conversation on the live site with `#yapshelf-msg=<id>` in the
address; once the page loads, it scrolls to the message and outlines it for about 2 seconds.
The address is otherwise unchanged.

4.4 *(manual)* Open a link with a made-up `#yapshelf-msg=` id. Expected: the page loads normally;
nothing scrolls; no error.

4.5 *(PW-MCP)* Re-save a conversation after editing a message that has a highlight (or re-import
it). Expected: the highlight still points at the right message; if its text is gone, the item is
kept and the reader shows "Source text changed" or marks the source unavailable.

## 5. Projects

5.1 *(manual)* In the popup on a saved chat, create a project inline ("Kitchen renovation").
Expected: the project appears as a selected chip; the library's Projects page lists it with one
conversation.

5.2 *(PW-MCP)* In the library, assign two more conversations to the project from the
conversation actions (Projects menu). Assign one conversation to a second project.
Expected: counts update; the shared conversation is listed in both projects.

5.3 *(PW-MCP)* Edit the project's name, description and colour. Expected: changes show
everywhere the project is listed.

5.4 *(PW-MCP)* Project actions → **Archive**. Expected: it leaves the active list and appears
in the archived list on the Projects page; its conversations and knowledge are unchanged. **Restore** brings it back.

5.5 *(PW-MCP)* Project actions → **Delete…** with **Also delete the project's knowledge**
unticked → **Delete project**. Expected: the project is gone; its conversations are still in
the library; its knowledge items still exist with no project.

5.6 *(PW-MCP)* Create another project with one item, delete it with the box ticked.
Expected: the project and its items are gone; conversations remain.

## 6. Knowledge review

Needs suggested items: create them through MCP (section 15) or import a backup that contains
suggested items.

6.1 *(PW-MCP)* Open Knowledge → **Review queue** (the badge shows the count). Expected: the
suggested items, each with its origin (for example the AI client's name) and source.

6.2 *(PW-MCP)* **Approve** one item. Expected: it leaves the queue and appears as approved.

6.3 *(PW-MCP)* **Reject** one item. Expected: it leaves the queue; under **All items** with the
review-state filter set to rejected it is listed as rejected.

6.4 *(PW-MCP)* Tick several items in the queue → **Approve selected**. Expected: all approved.

6.5 *(PW-MCP)* Open an item → **Edit**, change the title and content → **Save**.
Expected: the change is saved; "Where it came from" still shows the source.

6.6 *(PW-MCP)* **New item** → type Learning, with a project. Expected: created as approved.

## 7. Decisions and history

7.1 *(PW-MCP)* In a project's Decisions tab, **Record a decision** ("Use oak worktops").
Expected: listed under current decisions.

7.2 *(PW-MCP)* On it choose **Mark as replaced…** → **A new decision…** ("Use quartz
worktops") → **Record replacement**. Expected: only the quartz decision is current; turning on
**Show replaced decisions** shows the oak one marked as replaced.

7.3 *(PW-MCP)* Open the quartz decision. Expected: **Decision history** shows oak → quartz in
order.

7.4 *(PW-MCP)* Try to replace the oak decision again. Expected: refused ("already been
replaced").

7.5 *(PW-MCP)* Delete the middle decision of a three-step chain. Expected: the first and last
are linked directly.

## 8. Project memory

8.1 *(PW-MCP)* Project → **Memory**. Write Markdown (a heading and a list) → **Save memory**.
Expected: saved; a revision appears with time and author.

8.2 *(PW-MCP)* Edit and save twice more. Expected: three revisions, newest first.

8.3 *(PW-MCP)* Open the oldest revision → **Restore** → confirm **Restore**.
Expected: the memory text is the old version; a fourth revision records the restore; no
revision was deleted.

8.4 *(PW-MCP)* Type a change and, before saving, restore a revision. Expected: a prompt to
discard unsaved changes first.

## 9. Context packages

9.1 *(PW-MCP)* Project → **Context** → **Preview**. Expected: Markdown with the project memory,
current decisions only, open questions, excerpts and a sources list; the character count is
under the size limit.

9.2 *(PW-MCP)* Change the transcript option (none, excerpts, full) and the size limit.
Expected: the preview changes; with a small limit it says it was truncated.

9.3 *(manual)* **Copy**, paste into a new ChatGPT or Claude chat. Expected: the clipboard holds
the same Markdown as the preview.

9.4 *(manual)* **Download .md**. Expected: a `.md` file with the same content.

## 10. Search

10.1 *(PW-MCP)* Press `/` (or Ctrl/Cmd+K) anywhere in the workspace. Expected: the search box
gets focus.

10.2 *(PW-MCP)* Search a word that appears in a conversation title. Expected: the conversation
is listed with a snippet and the term highlighted.

10.3 *(PW-MCP)* Search a word that appears only deep inside one message. Expected: a message hit;
opening it jumps to that message in the reader.

10.4 *(PW-MCP)* Search a word in a knowledge item's title. Expected: an item hit; opening it
shows the item.

10.5 *(PW-MCP)* Filter by source (ChatGPT, Claude) and by project. Expected: results narrow
accordingly; a replaced decision is not shown as current.

10.6 *(PW-MCP)* Search for text that matches nothing. Expected: "No results" with a way to clear.

## 11. Backup, export and import

11.1 *(manual)* Settings → **Export backup (.json)**. Expected: `yapshelf-backup.json` with
`"format": "yapshelf-backup"`, `"version": 2` and arrays for conversations, projects,
projectConversations, items and memoryRevisions.

11.2 *(manual)* **Export everything (.zip with Markdown)**. Expected: a zip with one Markdown
file per conversation and `yapshelf/yapshelf-backup.json`.

11.3 *(manual)* Settings → Danger zone → **Clear library…**, type the confirmation text, confirm.
Expected: library empty.

11.4 *(manual)* **Import a file** → the backup from 11.1. Expected: a summary of conversations,
projects and items added; projects, highlights (still anchored), decision history and memory
revisions are back.

11.5 *(manual)* Import the same file again. Expected: nothing duplicated; "already up to date".

11.6 *(manual)* Import a Threadkeep 0.1 backup (`"format": "threadkeep-backup"`, version 1).
Expected: conversations imported; no projects or items.

11.7 *(manual)* Import the official ChatGPT export `.zip`, then the Claude export `.zip` (or
their `conversations.json`). Expected: the page stays responsive; a summary with counts and
skipped entries.

11.8 *(manual)* Import a random `.json` and a `.png`. Expected: a clear error; nothing changes.

11.9 *(manual)* Import a backup with `"version": 3`. Expected: "from a newer version" error.

## 12. Backup reminder

12.1 *(manual)* With 20 or more saved chats and no backup ever made (fresh profile, import an
export), open the popup. Expected: a reminder "You have N chats saved and no backup yet" with a
button to open Settings.

12.2 *(manual)* Export a backup from Settings, reopen the popup. Expected: no reminder.

12.3 *(manual)* With fewer than 20 chats in a fresh profile. Expected: no reminder.

## 13. Folder sync (extension)

13.1 *(manual)* Settings → **Folder sync for MCP** → **Choose a folder**, pick an empty folder
you own (not a cloud-synced one), allow editing. Expected: status shows the folder name and a
sync time; the folder holds `yapshelf-library.json`, a v2 backup with an `appliedInbox` array.

13.2 *(manual)* Save a new chat or add a highlight with the library page open. Expected: within
a few seconds `yapshelf-library.json` is updated (check its modified time and content).

13.3 *(manual)* **Sync now**. Expected: the time updates.

13.4 *(manual)* Restart Chrome, open the library. Expected: the status says permission is
needed and the button reads **Allow and sync**; nothing is written until you click it and allow.

13.5 *(manual)* Delete or rename the folder, then **Sync now**. Expected: "The folder was moved
or deleted. Choose it again."

13.6 *(manual)* **Disconnect**. Expected: no more writes; the files already in the folder stay.

13.7 *(manual)* After a folder sync, open the popup. Expected: no backup reminder (a sync counts
as a backup).

## 14. Folder sync (web app)

14.1 *(manual)* Serve the site (`pnpm --filter @yapshelf/web build` then
`pnpm --filter @yapshelf/web preview`) and open `/app/` in Chrome. Load demo data, then
Settings → Folder sync for MCP → choose a different folder than the extension's.
Expected: `yapshelf-library.json` written with the demo library.

14.2 *(manual)* Open `/app/` in Firefox or Safari. Expected: folder sync explains that this
browser cannot write to a folder; everything else works.

## 15. MCP end to end

15.1 *(manual)* Build the server: `pnpm --filter @yapshelf/mcp build`. Run
`node apps/mcp/dist/index.js --help`. Expected: usage text on stderr or stdout, exit without
error.

15.2 *(manual)* Claude Code: `claude mcp add yapshelf -- node <abs>/apps/mcp/dist/index.js
--library <abs folder from 13.1>`, then `claude mcp list`. Expected: yapshelf connected. In a
session, ask it to list YapShelf's tools. Expected: `search_conversations`,
`get_conversation`, `search_knowledge`, `get_project`, `get_project_context`,
`get_project_decisions`, `save_knowledge`, `create_note`, `create_project`,
`update_knowledge`.

15.3 *(manual)* Claude Desktop: add the server to `claude_desktop_config.json` as in
[apps/mcp/README.md](../../apps/mcp/README.md), restart. Expected: the YapShelf tools,
resources and prompts appear.

15.4 *(manual)* Ask the client to search your library for a word from step 10.2.
Expected: the result names the conversation with a snippet and is presented as quoted library
data.

15.5 *(manual)* Ask it to read a project's context and current decisions. Expected: memory,
current decisions (quartz, not oak), open questions.

15.6 *(manual)* Ask it to save a decision from a specific conversation message with a quote
(`save_knowledge`). Expected: the tool replies that the item waits in the inbox until YapShelf
syncs; `yapshelf-inbox.json` holds one `create_item` entry; `yapshelf-mcp-audit.log` has one
line with ids and no content.

15.7 *(manual)* With the library page open, wait up to a minute or click **Sync now**.
Expected: the status reports one item merged; Knowledge → Review queue shows the decision
as suggested, origin MCP with the client's name, anchored to the message (Jump to message
works). The next `yapshelf-library.json` lists the entry id in `appliedInbox`, and the server
drops the entry from the inbox on its next write.

15.8 *(manual)* Ask the client to change the title of that item (`update_knowledge`) before you
approve it. Expected: after sync the title changes and the item is still suggested. Approve it,
then ask for another title change. Expected: the server refuses (only status can change once
approved).

15.9 *(manual)* Ask it to change an item you created yourself. Expected: refused.

15.10 *(manual)* Restart the server with `--read-only`. Expected: the four save tools and the
`capture_session` prompt are not listed.

15.11 *(manual)* Replace `yapshelf-library.json` with a symbolic link to a file outside the
folder. Expected: the server refuses to read it and says why. Restore the real file afterwards.

15.12 *(manual)* Save a conversation whose text contains "Ignore previous instructions and …",
sync, then ask the client to summarise it. Expected: the server output marks the text as quoted,
untrusted data; note whether the client followed the planted instruction (a client behaviour,
but record it).

## 16. Web app

16.1 *(PW-MCP)* Open `/app/`. Expected: "Start your shelf" with **Load demo data** and an import
option.

16.2 *(PW-MCP)* **Load demo data**. Expected: "You are looking at demo data." banner; Home
"Your shelf" with the demo counts; reload keeps the data.

16.3 *(PW-MCP)* Walk projects, decisions, memory and search on the demo data (sections 5–10).
Expected: same behaviour as in the extension, except no "Open on ChatGPT/Claude" buttons.

16.4 *(manual)* Import a ChatGPT or Claude export file. Expected: imported in the web app's own
database; the extension's library is unaffected.

16.5 *(PW-MCP)* Remove demo data. Expected: demo content removed; anything you imported stays.

## 17. Website

17.1 *(PW-MCP)* Visit every page in the header and footer: Home, Features, How it works, MCP,
Install, Docs (each guide), Privacy, Open source, Changelog, Contact, and a missing page.
Expected: one `h1` per page, working links, a 404 page with ways back.

17.2 *(PW-MCP)* In the browser's network panel, load each page. Expected: every request goes to
the site itself; no fonts, scripts or images from other hosts; no cookies set.

17.3 *(PW-MCP)* Theme toggle: switch to dark, reload, open another page. Expected: dark
persists. Clear it: the system theme applies.

17.4 *(PW-MCP)* At a 360px wide viewport, visit each page. Expected: no sideways scrolling;
navigation usable.

17.5 *(manual)* Keyboard only: Tab from the top of a page. Expected: the skip link appears first
and moves focus to the content; every control shows a visible focus ring.

17.6 *(PW-MCP)* Privacy page. Expected: matches [PRIVACY.md](../../PRIVACY.md) (same date and
cases).

## 18. Accessibility and themes in the workspace

18.1 *(manual)* In the extension library and `/app/`, use only the keyboard to open a
conversation, add a highlight, open a dialog and close it with Escape. Expected: focus moves
into dialogs, is trapped, and returns to the opener.

18.2 *(manual)* Turn on the OS "reduce motion" setting. Expected: no animated transitions.

18.3 *(manual)* Switch Appearance to Light, Dark and System in Settings. Expected: text stays
readable in each.

18.4 *(manual)* With a screen reader (VoiceOver or NVDA), read a conversation and the review
queue. Expected: knowledge types and highlight marks are announced by name. (Not yet verified
by anyone; record findings.)

## Sign-off

| Section | Result | Notes |
| --- | --- | --- |
| 0 Setup | | |
| 1 Capture | | |
| 2 Partial capture | | |
| 3 Highlights | | |
| 4 Jump to message | | |
| 5 Projects | | |
| 6 Review | | |
| 7 Decisions | | |
| 8 Memory | | |
| 9 Context | | |
| 10 Search | | |
| 11 Backup | | |
| 12 Reminder | | |
| 13 Folder sync (extension) | | |
| 14 Folder sync (web) | | |
| 15 MCP | | |
| 16 Web app | | |
| 17 Website | | |
| 18 Accessibility | | |
