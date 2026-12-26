# Browser test plan (manual and Playwright MCP)

Record results in the [manual launch checklist](v1-launch-checklist.md).

Start with the [v1 user walkthroughs](#user-walkthroughs) for prompts, manual captures across
seven providers, encrypted folders, Insights, the graph and MCP.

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

Every step must pass. Record the test counts and durations for this build.

0.3 *(manual)* Run the Playwright suites:

```sh
pnpm --filter @yapshelf/extension exec playwright install chromium
pnpm e2e
```

Expected: both suites pass (`apps/extension/e2e`, `apps/web/e2e`).

0.4 *(manual)* Load the extension: `chrome://extensions` → Developer mode on → Load unpacked →
`apps/extension/.output/chrome-mv3`. Pin YapShelf.
Expected: the card shows "YapShelf: a second brain from your AI chats", version 0.1.0, no errors.
Compare site access against the [eight supported hosts](../permissions.md#host-access).

0.5 *(manual)* Open `apps/extension/.output/chrome-mv3/manifest.json`.
Expected: `permissions` is exactly `["contextMenus", "storage", "unlimitedStorage"]`; no `host_permissions`;
content-script matches cover eight hosts, with only the three documented optional image hosts. CSP is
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

1.6 *(manual)* On a chat page press **Alt+Shift+S (⌘⇧Y on Mac)** without opening the popup.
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

13.1 *(manual)* Settings → **Backup folder** → **Choose a folder**, pick an empty folder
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

13.6b *(automated, `reinstall.spec.ts`; the real folder window is manual)* With a folder connected, remove
YapShelf at `chrome://extensions` and install it again. The library is empty. On Home choose **Bring back
my library** and the same folder. Expected: every chat, project, highlight, prompt and picture is back,
and `yapshelf-library.json` still has them. A folder without that file is refused and nothing is written to it.

13.7 *(manual)* After a folder sync, open the popup. Expected: no backup reminder (a sync counts
as a backup).

## 14. Folder sync (web app)

14.1 *(manual)* Serve the site (`pnpm --filter @yapshelf/web build` then
`pnpm --filter @yapshelf/web preview`) and open `/app/` in Chrome. Load demo data, then
Settings → Backup folder → choose a different folder than the extension's.
Expected: `yapshelf-library.json` written with the demo library.

14.2 *(manual)* Open `/app/` in Firefox or Safari. Expected: folder sync explains that this
browser cannot write to a folder; everything else works.

## 15. MCP end to end

15.1 *(manual)* Build the server: `pnpm --filter @yapshelf/mcp build`. Run
`node apps/mcp/dist/index.js --help`. Expected: usage text on stderr or stdout, exit without
error.

15.2 *(manual)* Claude Code: `claude mcp add yapshelf -- node <abs>/apps/mcp/dist/index.js
--library <abs folder from 13.1>`, then `claude mcp list`. Expected: yapshelf connected. In a
session, ask it to list YapShelf's tools. Expected: the 18 tools in
[apps/mcp/README.md](../../apps/mcp/README.md#tools).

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

15.10 *(manual)* Restart the server with `--read-only`. Expected: the eight tools that write and the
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

17.1 *(PW-MCP)* Visit every page in the header and footer: Home, Features, Docs (each guide), MCP,
Blog (each post), Support, Install, Privacy, Terms, Security, Open source, Changelog and a missing page.
The old addresses /how-it-works/ and /contact/ lead to a post and to Support.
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

17.7 *(automated, `interactive.spec.ts`)* On Home, choose another chat in the graph, then **Show all**. Drag the
sphere, choose a topic, find a chat by name and use only the arrow keys, Enter and Escape. Expected: the chosen chat is in
the middle with its connections around it. The sphere turns for a few seconds, rests and follows a drag. With reduced
motion nothing moves by itself.

17.8 *(automated, `interactive.spec.ts`)* In the notes on Home, tick a to-do, write a line and follow a link. On MCP, open
`/mcp/#connector` and pick another AI app. Expected: the tick is in the text, the line is on the page and the link opens
the chat. Only the steps for the app you picked are shown. Without scripts, all of them are.

17.9 *(PW-MCP)* Look at the cards on Home, Blog and Docs and at the link preview of one post. Expected: every post and
guide has a picture of its own.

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

## Additional unreleased checks

Use only synthetic material. Record browser, build and results in the release report.

- On each supported site, confirm no automatic save before opt-in. Enable it, wait for a
  settled reply, switch tabs during a stream, disable it, then navigate between chats. Check
  private windows and verify existing images survive automatic updates.
- On Gemini, save a loaded chat, check the partial warning, highlight a repeated phrase and
  jump to the message. Compare the visible turns with the library. Verify streaming refusal.
- On a device with an installed model, try offline batch extraction and model extraction
  separately. Cancel a batch. Check suggestions, duplicate counts, a rejected item, a
  conflict and a memory draft with unsaved edits. Compare generated citations to original
  passages. Inspect requests to verify no model prompt leaves the browser.
- Use separate test profiles and a private folder. Reject folder access first. Pair A and B,
  edit both libraries, try a wrong passphrase, change the same chat on both sides and check
  Recovery. Restart, reconnect, restore a daily file and verify no paired file is plaintext.
  Stop both sessions and remove the synthetic test files.
- Repeat manual capture, import, backup and shortcut checks in Firefox. Verify the folder
  controls are hidden without a picker and ordinary downloads remain usable.

## User walkthroughs

V1 has no hosted YapShelf cloud or account. Saving a chat keeps it in your browser.
For another device, choose a folder that your own file service already syncs.
The separate MCP folder contains readable files and should stay private and local.

**Fastest useful pass** — Complete Everyday 1–5, Cloud 1–4 and Power 1–3. Then try
each provider you use. Record the browser, site, expected result and actual result
for each problem. Share only synthetic examples or redacted screenshots.

### Set up two clean places to test

- Use a spare Chrome profile. Load the unpacked extension from
  `apps/extension/.output/chrome-mv3`, pin it and reload any already open chat tabs.
  If using the ZIP, extract it and select the directory containing manifest.json.
  Check that the permission prompt lists only the supported chat sites below.
- Use a second profile or web workspace for restores. They have separate libraries.
  Keep your real library and real sync folders out of these tests.
- For power-user tests import [garden-demo.json](fixtures/garden-demo.json) via
  **Settings → Backup and import → Import a file** in an empty workspace.
  Expect 90 synthetic conversations, 180 messages, nine projects, nine tags and one
  reusable prompt. The provider labels are examples. These chats have no live URLs.
  Importing the sample again should leave 90 chats. Run live capture tests separately.

### Everyday users

| # | What to do | What should happen |
| --- | --- | --- |
| 1 | Open the extension on a normal website, then open Library. | The popup explains how to get started. The empty library offers import. No signup is required. |
| 2 | Go to **Prompts → New prompt**. Name it Weekend plan, enter `Plan a {{days}}-day visit to {{city}}. Include one free activity in {{city}}.`, tag it travel and save. | Two fields appear. Enter 2 and Lisbon. The preview uses Lisbon twice. Copy and paste into a blank editor. The template still contains the placeholders. |
| 3 | Star the prompt, search by name and filter by travel. Duplicate it, edit the copy, save and reload. Check version history after editing a saved prompt. | Stars, tags and changes persist. The original stays intact. Empty names and blank prompts cannot be saved. |
| 4 | In an empty supported ChatGPT or Claude composer type `/`, choose Weekend plan, fill the fields and insert. Try Escape, then type a slash inside a sentence. | Insert places the finished text in the editor without submitting. Escape dismisses the picker. A slash in existing text leaves the draft alone. If the editor blocks insertion, copy and paste manually. |
| 5 | Use a non-private test chat with two questions, a numbered list and a code block. Once complete, press **Save** in the popup. Close the provider tab, disconnect from the network and reopen the extension Library. | The chat opens offline with the right title, provider, speaker order and formatting. No account or sync setup is needed. Reconnect before continuing live tests. |
| 6 | Save the same conversation twice. Add a reply and save again with Alt+Shift+S (⌘⇧Y on Mac). | An unchanged conversation is not duplicated. A new turn extends the saved copy. A divergent edit goes to Recovery instead of silently replacing the original. Importing an official export that has the chat too leaves one copy and nothing to review. |
| 7 | Try saving while the provider is writing. Then test a long thread with older messages unloaded. | A recognized streaming state blocks saving. Compare the first, middle and last turns. Flag any missing content reported as complete. |
| 8 | Turn on automatic saves in popup **Chat preferences**. Leave a completed ChatGPT or Claude reply visible for 20 seconds. Switch it off and open a different chat. | The first chat saves locally after settling. The second stays unsaved until requested. Private tabs should never auto-save. Repeat on an experimental site. |
| 9 | Select one sentence and save it as a clip. Highlight another as a decision. Follow its library source and then the live message link. | A clip contains just the selection. The highlight points at its message. The live jump works when the same turn is still loaded. |
| 10 | Star a chat, add a note, tag it travel, bookmark a message and save a filtered view as a folder. Tag a second chat, then archive it. | Notes and bookmarks survive reload. The folder updates without copying chats. Archived chats are accessible using the archive filter. |
| 11 | Search by title, phrase and provider. Save a search, reopen it and try text that has no matches. | The selected result opens the right chat or message. Saved filters return. No results has a clear empty state. |
| 12 | Export a chat as Markdown and PDF. Import a supported history file or a labeled text transcript. Try a broken JSON file. | Exported files open with the correct content. Import reports what was added. A failed import leaves previously saved chats intact. |
| 13 | Turn off the slash picker and inline highlighter in the popup, reload the site and turn them back on. Try keyboard navigation and a narrow window. | Disabled helpers stay hidden. Focus stays visible. Settings, Library and save actions remain reachable. |

#### Provider checklist

Use a real, non-sensitive saved chat on each site. Repeat Everyday 5–7 and 9. Also try a
new blank chat, switch conversations without refreshing and save another reply. Check that
the second chat has its own ID and no unrelated sidebar text, hidden reasoning or controls.

| Site | Saved page to try | Expected capture |
| --- | --- | --- |
| ChatGPT | chatgpt.com/c/… or chat.openai.com | Manual and optional automatic text saves |
| Claude | claude.ai/chat/… | Manual and optional automatic text saves |
| Gemini | gemini.google.com/app/… or /u/0/app/… | Experimental manual capture |
| Grok | grok.com/c/… | Experimental manual capture |
| DeepSeek | chat.deepseek.com/a/chat/s/… | Experimental manual capture |
| Perplexity | www.perplexity.ai/search/… | Experimental manual capture |
| Microsoft Copilot | copilot.microsoft.com/chats/… and copilot.com/chat/conversation/… | Experimental manual capture |

Every experimental save should warn that only loaded turns were captured. Check formatting,
repeated replies and whether the source jump returns to the right occurrence. These adapters
do not fetch image files. If a provider changes its layout, use a labeled Markdown or text
transcript as a fallback. A browser fixture is not proof that the current live site works.

### Backups and your own cloud folder

Use a private, empty folder mirrored by your desktop file service, such as iCloud Drive,
OneDrive, Dropbox or Google Drive. Make it available offline. Use **Settings → Encrypted
copies**, separate from **Backup folder**. Use only synthetic data.

| # | What to do | What should happen |
| --- | --- | --- |
| 1 | Enter a passphrase of at least 12 characters. Download the entire library and use **Open an encrypted file** in a clean second profile. Try a wrong passphrase first. | Wrong credentials leave the target untouched. The right passphrase restores chats, prompts, metadata and projects. Image bytes are excluded. The browser database remains readable locally. |
| 2 | On the first workspace choose **Share with another computer**, then **The first one** and **Choose a folder and start**. Wait for the desktop client to finish copying. | A dated encrypted backup and yapshelf-A.ysafe appear. No plaintext MCP files should appear. |
| 3 | In the second workspace choose **B**, the same passphrase and the corresponding synced folder. Leave both workspaces open in one tab per slot. | A second encrypted file appears. After file transfer and a polling cycle of about a minute, both sides have the same sample chats and prompts. |
| 4 | Create a prompt on A and tag a chat on B. Wait for both changes and restart both browsers. Reconnect using the original slots. | Changes appear in both directions without duplicates. Local data survives restart. Folder sessions must be restarted. |
| 5 | Try the occupied A slot from a fresh profile. Deny folder access or select a file with the wrong passphrase. | The workspace reports the problem. The first writer’s file stays intact. |
| 6 | Change the same transcript differently in both test profiles while disconnected and reconnect. Remove a tag or delete a test chat on only one side. | Divergent transcripts can be reviewed in Recovery. Newer project and item edits win. Deletions and removals can reappear. Avoid relying on deletion sync. |
| 7 | Try **Daily backups only** in a fresh folder. Leave the tab open across a UTC date change. Stop updates, edit a chat and wait. | A copy is made at startup and again on the next UTC day. There are no new scheduled writes after stopping. Existing files remain. |
| 8 | Download a project brief and merge it into a clean workspace. | It creates a detached project with its name, description and current memory. Chats, knowledge items and prior revisions are excluded. Check memory before sharing. |

### Power users

| # | What to do | What should happen |
| --- | --- | --- |
| 1 | Import the garden demo. Open **Insights → Words**. | Garden appears in 90 chats and orchard in 10. Garden is larger. Repeating a word in one conversation counts once. Select orchard to open Search. Compare the totals and provider breakdown. |
| 1b | *(automated, `words.spec.ts`)* In **Insights** choose **Expand**. Choose greenhouse, follow a word from **Often in the same chats**, go back, then open a chat. Switch to **The AI**, one app, **Last 30 days** and **List**. Hide a word and reload. Export PNG and CSV. | 59 words in 90 chats, none on top of another, also at 375 px. Greenhouse is in 10 chats. Back returns to the word. The hidden word stays hidden until **Show 1 hidden word**. The files show the same words. |
| 2 | Open **Graph** from the sidebar or press G then G. | The map shows all 108 sample dots: 90 chats, 9 projects and 9 tags. It settles by itself in a second or two, with a name at each topic. The smaller Home preview is limited to the latest 80 chats. |
| 3 | Drag a dot, drag the map, scroll, and press **Fit**. Choose **Pick chats**, take two chats and link them, then take three and group them. Open **Shapes**, choose a heart, write a word and **Export** the picture. Go back to the graph, open a topic and export it as PNG, SVG and draw.io. Press **Play**, choose **Export** while it plays and save the video. Start it once more and close the window halfway. Switch to **Timeline** and **Heatmap** and export their CSV. Enable reduced motion and reopen Graph. | Linked dots follow the one you drag. The link and the group are still there after a reload and are listed as yours. The dots form the shape and the word, and the picture is a PNG without names. The exported topic has only its own chats, and draw.io opens the file with every line attached. The video lasts 11 seconds, shows the month and the number of chats, and ends with the whole graph. Closing the window saves nothing. The timeline has a row per topic with every chat at its date. The heatmap numbers add up to 90. With reduced motion everything appears in its place at once. |
| 3b | *(automated, `draw.spec.ts`)* Open **Shapes → Draw your own**. Draw a wide line and choose **Rearrange my chats**. Go back, add a high line and rearrange again. With only 5 chats, type a name, make it smaller with its corner, rearrange and export an SVG. | The board fills the window. The dots form what is on it, and the drawing is still there to change. A name fills the window also with 5 chats, and the file has it. |
| 4 | Find Orchard in Graph. Select a project, a tag and a conversation. Follow connections and use Open. Switch off Tags, Projects and Similar subjects in Map filters. | Selection focuses its neighborhood. Links go to the right source. Each filter changes the visible node or edge set. Archived chats remain opt-in. |
| 5 | In **Projects → Orchard → Conversations**, choose **Find knowledge**. Review the included chats and run offline. Repeat the scan. | Suggestions appear in Knowledge. Verify the drip irrigation decision against its source. Repeated scans skip duplicates. Approve one suggestion and reject another. |
| 6 | Record two approved decisions, “Use Postgres for the event store” and “Use SQLite for the event store”. Inspect the warning and mark one as replaced. | Possible conflicts link both decisions. After replacement only the current choice is active. History retains the prior choice. |
| 7 | In project Memory, draft, edit, save, change and restore a revision. Build a context package with only one chat. | Drafting uses approved items and permits review. Unsaved edits block redrafting. Restore creates a revision. Inspect the package before copying and check the transcript scope. |
| 8 | In Search try meaning search with related words, then **Ask library → Show passages** for orchard irrigation. Open the first source and try a follow-up. | Matching passages link back to messages or approved items. No installed model is needed. Closing the dialog clears the thread. |
| 9 | If an on-device model is installed, enable it in Settings. Try a summary, a batch extraction, cancellation and an answer with citations. | The model runs only when chosen. Compare every claim with the original. Suggestions stay pending. If unavailable, rules and passage search still work. |
| 10 | In Studio try Timeline, Compare, Branches, Collections and Duplicates. Compare two versions and try a separate branch. | The timeline and comparison reflect your selections. A branch leaves the original transcript intact. Review possible duplicates before deleting anything. |

#### MCP with a test client

1. Make a separate **local, unsynced** folder. In Settings → Backup folder
   (MCP), choose it. Verify yapshelf-library.json appears. It is readable by other
   programs with access to this folder. An AI client may send results to its provider.
2. Configure the client's local stdio server command as `node` with arguments
   `/absolute/path/to/yapshelf/apps/mcp/dist/index.js`, `--library`, the absolute
   folder path and `--read-only`. Restart the client. See [client setup](../../apps/mcp/README.md).
3. Ask “Find ORCHID-042 in my saved conversations and quote its source.” Expect
   **Orchard · supplies** and a drip irrigation decision. Ask for the Orchard project
   context and check that unrelated chats are excluded. Write tools should be absent.
4. Restart without the read-only flag in the test profile. Ask “Suggest a task in
   Orchard to inspect the irrigation timer.” Click **Sync now**. Verify the task
   appears once in Knowledge pending your review. Sync again, approve it, and verify
   the client cannot silently overwrite your approved text.
5. Disconnect the folder. Verify the mirror stops updating. The old files remain
   readable. Close the client and remove the test copies when finished.

### Finish

Stop both encrypted folder sessions, disconnect MCP and remove synthetic data from the test
profiles only. Check that the original library was untouched. For release sign-off, run the
[detailed manual plan](#sign-off) and record which live sites and browsers you used.
