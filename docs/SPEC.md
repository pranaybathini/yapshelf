# Threadkeep v1 spec

> Historical: this is the spec of Threadkeep 0.1, kept for reference. YapShelf (0.2 and later) is
> described in [README.md](../README.md), [architecture/overview.md](architecture/overview.md) and
> [architecture/data-model.md](architecture/data-model.md).

Threadkeep is a Chrome extension that saves, searches and exports your ChatGPT and Claude
conversations. Version 1 is local-first: nothing leaves the browser, and there is no account,
server or analytics.

## Single purpose

Keep a searchable personal archive of your own AI conversations. Every feature serves that
purpose: getting conversations in, finding them, and getting them out as Markdown.

## Scope of v1

| Area | In v1 |
| --- | --- |
| Providers | ChatGPT (`chatgpt.com`, `chat.openai.com`) and Claude (`claude.ai`) |
| Import | Official data exports: the ChatGPT `.zip` or `conversations.json`, the Claude `.zip` or `conversations.json`, and Threadkeep backups |
| Save | The conversation open in the current tab, from the popup or with Alt+Shift+S |
| Clips | Right-click a text selection on a supported site and save it as a clip |
| Library | List, filter by provider or clips, full-text search, read a conversation, delete |
| Export | One conversation as Markdown, copy as Markdown, everything as a `.zip` of Markdown files plus a JSON backup |

Out of v1 (and why):

- Gemini, Perplexity and others: their exports and page data differ; add them as new adapters later.
- Cloud sync, accounts, AI summaries, graphs: no proven demand yet, and they change the privacy story.
- Automatic background capture: every save is started by the user.

## Capture strategy

Each provider adapter tries the most stable source first and never saves a partial chat.

1. **Official export (import).** Parsed in the library page; never touches a live page.
2. **The page's own data for the open chat.** Claude only: the content script asks claude.ai for
   the one conversation the user has open, with the user's existing session, exactly as the page
   does. It never reads cookies or tokens and never lists or bulk-downloads history.
   ChatGPT's equivalent needs a bearer token from the page, so it is not used.
3. **Stable page attributes.** ChatGPT: `data-message-author-role` and `data-message-id`.
   Claude: `data-testid="user-message"` and `data-is-streaming`. Never generated class names.
4. **User selection.** The right-click "Save selection" clip, which needs no selectors at all.

Every capture is validated against the conversation schema (`src/core/schema.ts`). The capture
fails with a clear message, and nothing is saved, when:

- the page shows no saved conversation (no conversation id in the URL),
- a reply is still being written,
- any message comes out empty, or no messages are found.

## Data model

```ts
Conversation {
  id: `${provider}:${sourceId}`   // stable, so saving again updates in place
  provider: 'chatgpt' | 'claude'
  sourceId: string                // the provider's conversation id (or a clip id)
  kind: 'conversation' | 'clip'
  title: string
  url?: string
  createdAt?: number; updatedAt?: number  // epoch ms, from the provider when known
  savedAt: number
  capturedVia: 'export' | 'page-data' | 'page-dom' | 'selection' | 'backup'
  messages: { id, role: 'user' | 'assistant' | 'system' | 'tool' | 'excerpt', content: Markdown, createdAt?, model? }[]
  schemaVersion: 1
}
```

Saving a conversation that already exists replaces it, unless the stored copy is newer
(a later `updatedAt`, or more messages when neither has a date). This keeps an old export from
overwriting a fresher page save.

## Storage and search

- IndexedDB in the extension's own origin (Dexie). Content scripts never touch storage; they send
  the captured conversation to the background worker, which validates it again and saves it.
- Search runs in the library page with MiniSearch over titles and message text, with prefix and
  light fuzzy matching.

## Permissions

- Access only to the three supported sites, through the content script's `matches`.
- `contextMenus` for the "Save selection" clip.
- No `tabs`, `storage`, `scripting`, `downloads`, `cookies`, `webRequest` or `<all_urls>`.

## Quality bar

- Unit tests for every parser, adapter, merge rule, export and the storage layer.
- Real-browser tests with the built extension loaded in Chromium, against recorded fixtures of
  both sites (served through request routing, so tests never hit the real sites).
- CI on pull requests: typecheck, lint, unit tests, build. Browser tests run by hand before a release.
