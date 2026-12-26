# Test YapShelf like a user

Do one step at a time. Each step says what to **do** and what you should **see**.

- You see it: tick the box.
- You don't see it: leave the box empty and write it in [My problems](#my-problems). Keep going.

Launch order: **test everything → update the site → submit the extension → make the repo public.**

Do the parts in order. If you run short of time, Parts 1 to 6 and 12 matter most.

| Part | What you play with |
| --- | --- |
| 0 | Get ready |
| 1 | The little popup window |
| 2 | Save a chat from ChatGPT and Claude |
| 3 | Save a chat from the other five sites |
| 4 | Highlight things |
| 5 | Saved prompts and the `/` key |
| 6 | Backup, delete, bring it all back |
| 7 | The library |
| 8 | Projects, decisions, memory, context |
| 9 | Search, Ask library, Graph, Insights, Studio |
| 10 | Export and import |
| 11 | Two computers (pretend) |
| 12 | The website and web app |
| 13 | AI apps (MCP) |
| 14 | Looks and keyboard |
| 15 | Upload to the store |

---

## Already checked by the computer

Run on December 20, 2026: the browser tests (extension 39 of 39, website and web app 26 of 26).
They use the local build and **stand-in chat pages**, not the real sites. The website checks
marked ❌ were made against the live site and repository.

| Mark | Meaning | Steps | What you do |
| --- | --- | --- | --- |
| ✅ Auto | A test did what the step says | 5 | A quick look is enough |
| 🟡 Partly | A test covered some of it | 35, plus 10 table cells | Still do the step |
| ❌ Fails today | Checked and not working | 2 | Fix, then retest |
| no mark | Not checked | 54 | Do the step |

Boxes stay empty on purpose: tick them only when you have seen it yourself.

---

## Part 0: Get ready

Rule: use a **new, empty Chrome profile** and **made-up chats**. Never test on your real stuff.

- [ ] **0.1** Do: click your face at the top right of Chrome, then **Add Chrome profile**. Name it `Test A`.
      See: a new, clean Chrome window.
- [ ] **0.2** Do: find `apps/extension/.output/yapshelfextension-0.1.0-chrome.zip` and unzip it into a new empty folder.
      See: a folder with `manifest.json` inside. This is the same thing you will upload.
- [ ] **0.3** Do: type `chrome://extensions` in the address bar. Turn on **Developer mode**. Click **Load unpacked** and pick that folder.
      See: a YapShelf card, version 0.1.0, with no red **Errors** button.
- [ ] **0.4** Do: click the puzzle piece, then the pin next to YapShelf.
      See: the YapShelf icon stays in the toolbar.
- [ ] **0.5** Do: sign in to ChatGPT and Claude in this profile.

If you change the code later, build a new ZIP (`pnpm --filter @yapshelf/extension zip`) and test that one.

---

## Part 1: The little popup

- [ ] **1.1** Do: go to `example.com`. Click the YapShelf icon.
      See: "Open a saved conversation on a supported chat site." Buttons **Open library**, **Projects**, **Graph**.  
      _🟡 Partly: unsupported-page message shown; buttons not checked._
- [ ] **1.2** Do: click **Open library**.
      See: an empty library. It offers to import. It never asks you to sign up.  
      _🟡 Partly: empty library opens._
- [ ] **1.3** Do: open the popup. Change the theme with the small menu at the top. Close and open the popup.
      See: your theme is still there.  
      _🟡 Partly: theme holds after closing the menu; popup reopen not checked._
- [ ] **1.4** Do: open a brand new, empty ChatGPT chat. Open the popup.
      See: it says to open a saved conversation. There is no save button.

---

## Part 2: Save chats (ChatGPT, then Claude)

Start a new chat on **ChatGPT** and send this:

> Give me 3 reasons to water plants in the morning as a numbered list. Then show a 5-line Python code block with a blank line in it.

Wait for the answer. Then send: `Which reason matters most? Include one link.`

- [ ] **2.1** Do: open the popup, click **Save this chat**.
      See: "Saved: 4 messages." and a **View** link.  
      _🟡 Partly: save and message count._
- [ ] **2.2** Do: click **View**.
      See: both your questions and both answers, in order. The list looks like a list. The code keeps its spaces and blank line.  
      _🟡 Partly: code, tables, links and order kept._
- [ ] **2.3** Do: go back to the chat. Click **Save again**.
      See: "Already saved, nothing new."  
      _🟡 Partly: "Already saved" on a Claude stand-in._
- [ ] **2.4** Do: send one more message, wait for the answer, press **Alt+Shift+S (⌘⇧Y on Mac)**.
      See: a ✓ on the toolbar icon. The library shows 6 messages, and still only **one** copy of the chat.
- [ ] **2.5** Do: ask for `a 900 word story`. While it is still typing, try to save.
      See: it refuses and says a reply is still being written. It never pretends it saved.  
      _🟡 Partly: save refused on a ChatGPT stand-in._
- [ ] **2.6** Do: close the ChatGPT tab. Turn Wi-Fi off. Open the library.
      See: your chat opens anyway. Turn Wi-Fi back on.
- [ ] **2.7** Do: upload any small picture into a chat, get a reply, save.
      See: the picture shows in the library.  
      _🟡 Partly: picture stored and shown from this device._
- [ ] **2.8** Do: open a **very long** chat (100 or more messages). Don't scroll. Save.
      See: the page may scroll up by itself. The first and last messages are both saved, or you get a clear "Some messages may be missing" warning.  
      _🟡 Partly: up to 180 messages kept; a missing turn is reported._
- [ ] **2.9** Do: edit your first question in the chat, wait for the answer, save.
      See: it asks you to review the change (**Review changes**). Your old copy is not silently replaced.  
      _🟡 Partly: edit goes to review and can be accepted._

**Automatic saving**

- [ ] **2.10** Do: start a new chat, send a message, wait 30 seconds. **Do not save.**
      See: it is **not** in the library.
- [ ] **2.11** Do: popup, open **Chat preferences**, tick **Automatically save visible chats…**. Send another message, leave the tab visible for 30 seconds.
      See: the chat appears in the library by itself.  
      _🟡 Partly: auto save with the setting turned on._
- [ ] **2.12** Do: untick it. Start another chat, wait 30 seconds.
      See: that one is not saved.

**Now do 2.1 to 2.12 again on Claude.**

- [ ] All of Part 2 works on Claude.

---

## Part 3: The other five sites (experimental)

On each site: ask two short questions, one with a list. Then save from the popup.

Every time you should see:
1. The chat saves.
2. A warning that only loaded messages were saved.
3. **View** shows both questions and answers in the right order, with no menu or sidebar words mixed in.

Then select one sentence, right-click, **Save to YapShelf as → Note**. It should save.

| Site | Save works | Warning shows | Text is clean | Note works |
| --- | --- | --- | --- | --- |
| gemini.google.com | [ ] 🟡 | [ ] 🟡 | [ ] | [ ] |
| grok.com | [ ] 🟡 | [ ] 🟡 | [ ] | [ ] |
| chat.deepseek.com | [ ] 🟡 | [ ] 🟡 | [ ] | [ ] |
| www.perplexity.ai | [ ] 🟡 | [ ] 🟡 | [ ] | [ ] |
| copilot.com or copilot.microsoft.com | [ ] 🟡 | [ ] 🟡 | [ ] | [ ] |

If a site fails, you must fix it or remove it from the extension and every description **before** upload.

---

## Part 4: Highlight things (on ChatGPT and Claude)

- [ ] **4.1** Do: select one sentence in an answer. Right-click, **Save to YapShelf as → Decision**.
      See: a ✓ on the icon.  
      _🟡 Partly: decision saved through the panel, not the right-click menu._
- [ ] **4.2** Do: the same for **Idea**, **Question** and **Note**.
      See: all four under **Knowledge** in the library.
- [ ] **4.3** Do: select a sentence and click the little **Highlight** button that appears. Add a comment and save.
      See: the comment shows on that item.  
      _🟡 Partly: panel and comment; the Highlight button itself not clicked._
- [ ] **4.4** Do: right-click a message without selecting anything, **Save this message to YapShelf as → Note**.
      See: the whole message is saved.
- [ ] **4.5** Do: select text, right-click, **Save selection to YapShelf as a clip**.
      See: in **Library**, filter by **Clips**. Only your selected words are there.  
      _🟡 Partly: selected text is read; the menu and saved clip not checked._
- [ ] **4.6** Do: open a saved highlight and jump to its message. Then open it on the live site.
      See: both take you to the right sentence.  
      _🟡 Partly: jump inside the library; not the live site._
- [ ] **4.7** Do: popup, **Chat preferences**, untick **Show the Highlight button…**. Reload the chat and select text.
      See: no button. Tick it again.

---

## Part 5: Saved prompts and the `/` key

- [ ] **5.1** Do: library, **Prompts**, **New prompt**. Name: `Weekend plan`. Prompt: `Plan a {{days}}-day visit to {{city}}. Add one free thing in {{city}}.` Tag: `travel`. Save.
      See: two blanks to fill: days and city.  
      _🟡 Partly: prompt with one blank._
- [ ] **5.2** Do: type `2` and `Lisbon`.
      See: Lisbon appears twice. **Copy prompt** and paste somewhere to check.
- [ ] **5.3** Do: star it, search its name, duplicate it, edit the copy, delete the copy.
      See: each works, and the first prompt never changes.
- [ ] **5.4** Do: on ChatGPT, in an **empty** message box, type `/`.
      See: a YapShelf prompt list.  
      _🟡 Partly: list opens on ChatGPT and Claude stand-ins._
- [ ] **5.5** Do: pick `Weekend plan`, fill the blanks, **Insert into chat**.
      See: the text is in the box. It is **not sent**.  
      _🟡 Partly: text inserted on ChatGPT and Claude stand-ins._
- [ ] **5.6** Do: empty the box, type `/`, press **Esc**. Then type `hello / bye`.
      See: Esc closes the list. A `/` inside a sentence does nothing.
- [ ] **5.7** Do: repeat 5.4 and 5.5 on Claude and each other site.
      Write down any site where the list does not appear or insert fails.
- [ ] **5.8** Do: popup, **Chat preferences**, untick **Open saved prompts with /**. Reload, type `/`.
      See: nothing pops up. Tick it again.

---

## Part 6: Backup, delete, bring it back

This is the most important part. People must never lose chats.

- [ ] **6.1** Do: library, **Settings**, **Export backup (.json)**.
      See: a `.json` file downloads.  
      _✅ Auto: backup file downloads._
- [ ] **6.2** Do: note how many chats, projects and highlights you have. Then **Clear library…**, type `delete my library`, confirm.
      See: empty.  
      _🟡 Partly: library clears; counts not compared._
- [ ] **6.3** Do: **Import a file**, pick the backup.
      See: the same counts come back. Highlights still jump to the right place.  
      _🟡 Partly: chats return from the .zip export; .json, projects and highlights not checked._
- [ ] **6.4** Do: import the same file again.
      See: nothing is doubled.  
      _🟡 Partly: re-importing a Claude export adds nothing._
- [ ] **6.5** Do: import a random picture, then a text file renamed to `bad.json` containing `hello{`.
      See: a clear error each time. Your chats are untouched.  
      _🟡 Partly: a text file is rejected._
- [ ] **6.6** Do: **Export everything (.zip with Markdown)**. Unzip it.
      See: folders of readable `.md` files and a backup `.json`.  
      _✅ Auto: zip holds Markdown files and the backup._
- [ ] **6.7** Do: **Settings → Backup folder → Choose a folder**, and pick a new empty folder. Remove YapShelf at `chrome://extensions`, then load it again. On Home choose **Bring back my library** and pick the same folder.
      See: all chats, projects, highlights and pictures are back, and the folder still has them.  
      _🟡 Partly: tested in a browser with a test folder in place of the real folder window._

---

## Part 7: The library

First load the toy data: **Settings → Import a file** → `docs/qa/fixtures/garden-demo.json`. Use a **new** profile `Test C` with the extension loaded, or you won't see the backup reminder in 7.2.

- [ ] **7.1** See: 90 chats. Import it again: still 90.  
      _🟡 Partly: toy data imports with 90 chats; second import not checked here._
- [ ] **7.2** Do: open the popup.
      See: a backup reminder. Click **Back up now**, export a backup, reopen the popup: reminder gone.  
      _🟡 Partly: reminder shows and hides; "Back up now" not clicked._
- [ ] **7.3** Do: filter by source, project and tag. Sort by title.
      See: the list changes each time.  
      _🟡 Partly: source filter and sort._
- [ ] **7.4** Do: star a chat, tag it, add a note, bookmark a message. Reload.
      See: all still there.
- [ ] **7.5** Do: **Save as folder** on a filtered list. Rename it. Delete the folder.
      See: deleting the folder does not delete chats.
- [ ] **7.6** Do: archive a chat, then find it with the archive filter and bring it back.
- [ ] **7.7** Do: open a chat and use **Find in chat**, next and previous.
- [ ] **7.8** Do: select two chats, delete them.
      See: it asks first, and only those two go.  
      _🟡 Partly: deleting one chat._

---

## Part 8: Projects, decisions, memory, context

- [ ] **8.1** Do: **Projects → New project** called `Kitchen`. Add 2 chats. Change its name and colour.
      See: counts and name update everywhere.  
      _🟡 Partly: project created._
- [ ] **8.2** Do: on a saved ChatGPT chat, use the popup to create or pick a project.
      See: the chat is in that project.  
      _✅ Auto: on a stand-in chat._
- [ ] **8.3** Do: tick **Auto-file new chats when a project name matches**. Save a new chat about your kitchen with `Kitchen` in the title.
      See: it lands in Kitchen. An unrelated chat does not.
- [ ] **8.4** Do: project, **Decisions → Record a decision**: `Use oak`. Then **Mark as replaced…** with `Use quartz`.
      See: quartz is current. Oak is still visible in the history.
- [ ] **8.5** Do: project, **Memory**. Write two lines, **Save memory**. Change them, save. **Restore** the first one.
      See: the first text is back and no version was lost.
- [ ] **8.6** Do: click **Draft memory**.
      See: a draft you can read. Nothing is saved until you save it.
- [ ] **8.7** Do: in a project's **Conversations**, choose **Find knowledge…** and run it.
      See: suggestions under **Knowledge**. **Approve** one, **Reject** one. Run again: no duplicates.
- [ ] **8.8** Do: project, **Context**. Untick and tick the boxes. Copy the result and paste into a new chat.
      See: your memory and current decisions, with quartz and not oak.
- [ ] **8.9** Do: **Archive** the project, restore it, then **Delete…** it.
      See: the chats are still in the library.

---

## Part 9: Search and explore (toy data)

- [ ] **9.1** Do: press `/`, type `orchard`.
      See: matching chats. Clicking one opens it at that spot.  
      _🟡 Partly: `/` search opens a result, web app demo data._
- [ ] **9.2** Do: search `zzzqqq`.
      See: "No results".
- [ ] **9.3** Do: **Search by meaning** with a related word. Then **Ask library**, ask about orchard irrigation, **Show passages**.
      See: passages with links that open the right chat.  
      _🟡 Partly: meaning search and Ask library passages._
- [ ] **9.4** Do: save a search and run it again.
- [ ] **9.5** Do: **Insights**, click `orchard` in the word cloud.
      See: 10 chats.  
      _✅ Auto: orchard shows 10 and opens search._
- [ ] **9.6** Do: **Graph**. Drag, zoom, **Fit**, switch to **Timeline** and **Heatmap**, find `Orchard`, click a dot and follow it. Link two chats, group three, and make a shape. Then **Export** a PNG, a draw.io file and an MP4 video.
      See: it moves smoothly, opens the right thing, and your link and group are still there after a reload. The files show the same graph.  
      _✅ Auto: 14 browser tests on the new graph. The exported files were opened with the code of draw.io, Excalidraw and Mermaid, and the video with ffmpeg and the video reader of macOS._
- [ ] **9.7** Do: open **Timeline**, **Compare**, **Branches**, **Collections**, **Duplicates**.
      See: each opens and does its job. Original chats never change.
- [ ] **9.9** Do: **Insights → Expand**. Click `greenhouse`, then a word under **Often in the same chats**, then a chat. Press Back. Try **You**, **The AI**, **List** and **Hide this word**.
      See: no words on top of each other. Greenhouse is in 10 chats. The hidden word stays away until you choose **Show 1 hidden word**.  
      _✅ Auto: all of it, also at phone width and with 2,877 chats._
- [ ] **9.10** Do: **Graph → Shapes → Draw your own**. Write your name with the mouse, press **T** and type a word, add a circle. Press **Rearrange my chats**, then **Edit drawing**, change something, rearrange again and press **Done**.
      See: your chats move into what you drew, and the picture stays on the graph. **Export** saves it.  
      _✅ Auto: by hand, by keyboard, with 5, 90 and 2,877 chats, in two themes and at phone width._
- [ ] **9.8** (Only if your Chrome has an on-device model.) Do: **Settings**, tick **Allow the browser’s on-device model**, try **Answer on device**.
      See: an answer with sources. Without a model, the rest still works.

---

## Part 10: Export and import

- [ ] **10.1** Do: open a chat, export **Markdown**, then **Export in other formats…** and try each one.
      See: every file opens and has the whole chat.  
      _🟡 Partly: Markdown export only._
- [ ] **10.2** Do: **Export with images (zip)** on a chat with a picture. First **deny** the permission, then allow it.
      See: denying breaks nothing. Allowing gives a zip with the picture.
- [ ] **10.3** Do: **Export** page. Try **Whole library**, **A project**, **One provider**.
      See: the files match your choice.
- [ ] **10.4** Do: import your real ChatGPT and Claude data exports **in a separate test profile**.
      See: the page stays usable and shows counts. This uses real data, so delete the profile afterwards.

---

## Part 11: Two computers (pretend)

Make a second Chrome profile `Test B` and load the extension there. Make one empty folder inside iCloud Drive, Dropbox or Google Drive.

- [ ] **11.1** Do (A): **Settings → Encrypted copies**, passphrase `test-passphrase-123`, **Download encrypted file**. In B, **Open an encrypted file…** with a **wrong** passphrase first.
      See: wrong one changes nothing. Right one brings the chats over.
- [ ] **11.2** Do (A): choose **Share with another computer**, then **The first one** and **Choose a folder and start**. In B choose **The second one**, same folder and passphrase.
      See: within a few minutes both have the same chats. Keep both tabs open.
- [ ] **11.3** Do: make a prompt in A and tag a chat in B.
      See: each shows up on the other side, once.
- [ ] **11.4** Do: **Stop** on both. Change something.
      See: nothing new is written to the folder.

---

## Part 12: Website and web app

Do this **after deploying**, in an Incognito window.

- [ ] **12.1** Do: open https://yapshelf.pranaybathini.com and click every top and bottom link.
      See: no broken pages.  
      _🟡 Partly: some links, on the local build._
- [ ] **12.2** Do: open **Privacy**.
      See: "Last updated 26 December 2026".  
      _❌ Fails today: live page is dated December 15; deploy first._
- [ ] **12.3** Do: click the GitHub, bug report, security and license links.
      See: each opens. **Do this after the repo is public**; until then they show "404".  
      _❌ Fails today: the GitHub repo returns 404 signed out. Expected until the last launch step._
- [ ] **12.4** Do: open `/app/`, load the demo data, reload, then remove the demo data.
      See: data stays after reload and goes when removed.  
      _✅ Auto: on the local build._
- [ ] **12.5** Do: import a backup into `/app/`.
      See: it works, and the extension's library is unchanged.  
      _🟡 Partly: a Claude export imports into the web app._
- [ ] **12.6** Do: open the site on your phone.
      See: nothing scrolls sideways, and buttons work.  
      _🟡 Partly: no sideways scroll at 360px; not a real phone._

---

## Part 13: AI apps (MCP)

Skip this if you won't announce MCP yet. It runs from source, not from the store.

- [ ] **13.1** Do: make a new folder that is **not** in a cloud drive. **Settings → Backup folder → Choose a folder**.
      See: `yapshelf-library.json` appears in it.  
      _🟡 Partly: the button is there; the folder picker was not used._
- [ ] **13.2** Do, in the YapShelf folder: `pnpm --filter @yapshelf/mcp build`, then
      `claude mcp add yapshelf -- node "$PWD/apps/mcp/dist/index.js" --library /full/path/to/that/folder`
      Ask: `Find ORCHID-042 in my saved conversations and quote its source.` (toy data loaded)
      See: it finds the Orchard supplies chat.
- [ ] **13.3** Ask: `Suggest a task in Orchard to inspect the irrigation timer.` Click **Sync now**.
      See: it waits under **Knowledge** for your approval.
- [ ] **13.4** Do: **Disconnect**.
      See: the file stops updating.

---

## Part 14: Looks and keyboard

- [ ] **14.1** Do: try every theme in **Settings → Appearance**. Read a chat in each.
      See: all text is readable.
- [ ] **14.2** Do: put the mouse away. Use Tab, Enter and Esc to open a chat and a dialog.
      See: you can always tell where you are.
- [ ] **14.3** Do: zoom the browser to 200% and make the window narrow.
      See: nothing is cut off.
- [ ] **14.4** Do: restart Chrome. Open the library.
      See: everything is still there.

---

## Part 16: Notes, diagrams, words and the tour

New on December 26. Do these before the upload.

- [ ] **16.1** Do: Open the library in a new profile.
      See: a tour starts. **Next**, **Back**, the arrow keys and Esc work, and it does not come back after a reload. **Settings → Show me around** starts it again.
- [ ] **16.2** Do: In the tour, or in **Settings → Backup folder**, choose a folder. Click its name.
      See: the folder opens in a window. With the full path pasted, **Copy path** copies it.
- [ ] **16.3** Do: **Notes → New note**. Write, type `[[` and choose a chat. Reload.
      See: it says Saved, the link opens the chat, the chat lists the note, and everything is still there.
- [ ] **16.4** Do: **Diagrams → New diagram**. Draw, write a word, leave at once, and open it again.
      See: nothing is missing, and Search diagrams finds the word.
- [ ] **16.5** Do: Draw with a finger or a pen on a touch screen.
      See: lines follow your hand.
- [ ] **16.6** Do: **Insights → Words**. Try **Graph**, **Timeline** and **List**.
      See: words that go together, words per month, and all words. No word covers another.
- [ ] **16.7** Do: Ask Claude Code and Codex: `What did I talk about with AI apps from Monday to Sunday last week?`
      See: the right chats, with the app and the day.
- [ ] **16.8** Do: Open `yapshelf.mcpb` in Claude Desktop and choose your folder.
      See: YapShelf is in the list of connectors and answers.
- [ ] **16.9** Do: Ask an AI app: `Put my baking chats in one group and link the flat loaf to the starter chat.` Then open **Connections**.
      See: the group and the link are there, each with **Undo**. Undo takes it back.  
      _✅ Tested: Claude Code and Codex, on made-up chats. An AI app has no way to delete, archive or rewrite a chat._
- [ ] **16.10** Do: Turn on **Chat preferences → Automatically save visible chats**. Chat on Gemini, Grok, Perplexity, DeepSeek or Copilot, then add a message.
      See: the chat is saved on its own, the new message is added, and nothing is there twice.  
      _🟡 Partly: tested on the live Gemini, Grok and Perplexity. DeepSeek and Copilot only on stand-in pages, because they need you to sign in._
- [ ] **16.11** Do: Open a wide diagram in a narrow window.
      See: all of it is in view.  
      _✅ Tested: it used to be cut off (fixed)._
- [ ] **16.12** Do: On the website, switch between light, paper and dark. Open the blog and one post.
      See: the choice stays on every page and in the web workspace.  
      _✅ Tested: every page in three looks at three widths. Local build; repeat after deploying._

---

## Part 15: Upload to the store

- [ ] **15.1** Every failed box is fixed, or the feature is removed from the extension and descriptions.
- [ ] **15.2** The site is deployed and the privacy page opens signed out.
- [ ] **15.3** Take screenshots (1280×800) with toy data only, and make the 440×280 tile.
- [ ] **15.4** Upload the **same ZIP you tested**. Copy the text from [store-listing.md](../release/store-listing.md).
- [ ] **15.5** After approval, install from the store in a new profile and repeat 2.1, 2.2, 5.5 and 6.1.
- [ ] **15.6** Check the repo history for secrets, then make the repo public. Now do 12.3.

---

## My problems

| Step | What I did | What I saw instead | Fixed? |
| --- | --- | --- | --- |
|  |  |  |  |
|  |  |  |  |
|  |  |  |  |
