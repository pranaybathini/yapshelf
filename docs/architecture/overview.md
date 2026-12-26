# YapShelf architecture

YapShelf is local-first. Your library lives in your browser; see the [privacy policy](../../PRIVACY.md) for site requests,
exports, folder updates and connected AI clients.

```
apps/
  extension/   WXT MV3 extension: capture, popup, highlights, hosts the workspace
  web/         Vite + React: marketing site, docs pages, and the workspace in demo/local mode
  mcp/         Node MCP server (stdio) that reads the library mirror and writes an inbox
packages/
  core/        Domain model, storage (Dexie), import/export, search, context, knowledge
  ui/          Design tokens and React primitives
  workspace/   The workspace UI, rendered by both the extension and the web app
```

## Source of truth

- **Extension IndexedDB** (database `threadkeep`, Dexie v8) is the source of truth in local mode.
- **Web app** keeps its own IndexedDB (`yapshelf-web`). It is for trying YapShelf with demo
  data, an export or a backup file; it cannot read the extension's database (browsers isolate
  origins).
- **MCP** reads `yapshelf-library.json`, which folder sync writes to a folder the user picks
  (File System Access API, no new manifest permission). Folder sync lives in
  `packages/workspace/src/sync` and runs in both hosts, so the extension *or* the web app can
  write the MCP folder (each writes its own library; point them at different folders). MCP
  writes go to `yapshelf-inbox.json` and are applied by whichever host syncs that folder, as
  *suggested* items. See `packages/core/src/inbox.ts` and [contracts.md](contracts.md).
  No local HTTP server, no native messaging host, no network listener.

## Data model (v8)

See `packages/core/src/model.ts` and the [data model](data-model.md).

- `conversations`: unchanged from v1.
- `projects` + `projectConversations` (many-to-many).
- `items`: knowledge items. Highlights are items with `origin: 'highlight'` and an `anchor`
  (message id, quote, quote hash, source status). Decisions form a history through
  `supersedes` / `supersededBy`; nothing is overwritten.
- `memoryRevisions`: every version of a project's memory, with its author.
- `activity`: a short log for the Home view and for auditing MCP writes.

Anchors are re-resolved after every re-save or re-import: message id, then exact quote,
then normalized quote. If none matches, the item is kept and marked `unavailable`.

## Shared logic

All business logic is in `@yapshelf/core` as pure functions over `LibrarySnapshot` /
`LibraryView` (search, context packages, extraction, decisions) or as `Repository` methods
(writes). The extension, web app and MCP server never duplicate it.

## Modes and privacy

| Mode | Where data is | What leaves the device |
| --- | --- | --- |
| Local (default) | Browser IndexedDB | Capture can request the open Claude chat or pictures from supported sites. |
| Folder sync | Browser + a folder you choose | Nothing over the network; local AI clients you configure can read the folder through the MCP server (and send what they read to their own model provider) |
| On-device model | Optional installed browser Prompt API | Local processing only |
| Encrypted copies | One download or paired folder | A folder service the user selects may transfer encrypted files |
| Hosted YapShelf cloud | Outside v1 | Users can sync their own folder of encrypted files. |

## From a batch of chats to project memory

1. Select conversations in Library and choose **Find knowledge**. For a whole project,
   open its Conversations tab and use the same button. Expand **Included conversations**
   to check the scope. The reader also has a single-chat rules action.
2. Choose **Find suggestions**. The default rules work offline. The result counts new
   suggestions, duplicates and failed chats. Stopping leaves already saved suggestions in place.
3. Open Knowledge and review each suggestion. A rejected suggestion with the same content,
   type and source stays rejected when the scan runs again.
4. Check **Decisions** for possible conflicts between approved decisions. Follow the two links,
   compare the originals and mark a decision as replaced when appropriate. Similar wording
   can produce false positives. Nothing is replaced automatically.
5. In **Memory**, choose **Draft memory**. This fills the editor from approved items. Save
   or discard any edits first. Check the draft before saving a revision. Discard returns
   to the last saved text. A saved revision can be restored from History.

The tag dialog suggests terms shared by the selected titles and opening questions. Clicking a
suggestion adds it to the input for review. Smart folders update automatically as chats change.
Studio can find overlapping chats and prompts. Review overlaps before you remove anything.

## Search and summaries

Use **Search by meaning** for locally learned term associations. In **Ask library** enter
a question and choose **Show passages**. Provider and project filters apply. Opening a source
takes you to its message or item. Follow-ups use the previous question, and closing the
dialog clears the thread. The reader recap shows the opening question and last reply.
Project Overview shows excerpts from up to five recently updated chats.

In **Settings → Local intelligence**, enable an already installed browser model if the option
is available. The workspace checks the browser Prompt API and never requests model installation.
Each model run requires a choice. Batch extraction limits each transcript to 12,000 characters
of message blocks. Summaries use excerpts of up to eight turns per chat. Search answers use up
to six passages of at most 1,200 characters each. The model has no tools. Outputs can be
incorrect, including citations. Verify them against the originals. There is no API key or
remote fallback. An unavailable or undersized model may fail to process a batch.

## Capture

Manual capture is the default. In the popup, **Chat preferences** can enable automatic
saves for the conversation you are looking at on every supported site, including existing conversations you open.
The extension checks every two seconds and waits for two matching observations of a
completed reply. It skips private tabs. The page is asked only for pictures that are not stored yet.
Use manual saving or official exports for long chats that load only part of their history.
Automatic saves add new messages to the saved copy and never remove any. Changed words in a saved
message need review in Recovery. A page is turned back into Markdown, so its copy can be written
differently than an export (`- One` or `* One`). `packages/core/src/same-words.ts` compares the words,
and the saved text stays when they are the same.

Gemini, Grok, DeepSeek, Perplexity and Microsoft Copilot capture is experimental. Open a saved conversation and save
manually. Check the warning and compare the loaded messages with the original. For Gemini,
Grok, DeepSeek, Perplexity and Copilot, import plain text or Markdown with alternating
speaker labels such as `You:` and `Grok:`. These transcripts appear under Other chats.
Official account archives for those providers are unsupported.

## Encrypted copies

**One file.** Settings offers a download of the full library or of only the brief of one project. A brief includes
the project details and current memory. Check the text before sharing. It excludes transcripts,
items, private annotations and old revisions. The other person uses **Open an encrypted file** with
the same passphrase. A full copy contains the normal backup and Studio data. Images, Recovery
candidates and activity are excluded. The encrypted file limit is 128 MiB. Browser storage,
ordinary downloads and the separate backup folder remain unencrypted.

Use a strong unique passphrase of at least 12 characters and keep a separate recovery copy.
Only open files from a trusted source. Anyone with the passphrase can prepare a valid file.
Existing projects and items merge by update time. A divergent chat goes to Recovery.

### A folder, kept up to date

1. Make separate backups first. Use a dedicated empty folder, not the backup folder. If the
   devices differ, arrange for your own file service to mirror that folder.
2. Open **Settings → Encrypted copies**, enter a passphrase and choose **Share with another computer**. Say that this
   computer is **The first one**, then **Choose a folder and start**. On the other side, use the same folder and
   passphrase and choose **The second one**. Keep just one tab per side. A random local writer ID tells the sides apart.
3. The session saves an encrypted safety copy before the first merge, then daily by UTC date.
   It polls about once a minute while the workspace is open. Background tabs may run less often.
   Start it again with the same choice and passphrase after closing. If you lose local browser data,
   use a new folder and recover an old file through **Open an encrypted file**.
4. Review Recovery on both sides. Deletions and unassignments can come back. **Stop** on both
   sides before removing private data, then start again with a clean folder. Stopping prevents future updates. A merge or disk
   write already in progress can finish. Old files remain on disk until you remove them. A folder service may retain its own copies.

Choose **A backup every day** to save encrypted copies without another computer. A backup is also made at the start.
No folder is needed to download or open an encrypted file by hand.
