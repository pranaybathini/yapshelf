# YapShelf design

How the workspace, the extension popup and the website look and behave, and why. The values live in
`packages/ui/src/tokens.css`; the workspace layer is `packages/workspace/src/shelf.css`. See the
[workspace screenshots](design/screens/) for examples.

## Direction: a reference-book shelf

YapShelf holds conversations people want to keep and read again, so it borrows from the banded
paperback reference shelf (the Penguin and Pelican tradition) rather than from a SaaS dashboard.

- **Ground:** cool paper (`#f4f2ea`), near-black ink, hairline rules. No gradients, glass or glow.
- **One accent:** Pelican blue (`#2f63ad`; `#7fb0ea` on Midnight) for links, focus and the active place.
- **Colour that means something:** every conversation gets a *spine* in the colour of its source
  (ChatGPT green, Claude orange, Claude Code slate). The same colour marks the assistant's turns in the
  reader. Each kind of knowledge (decision, idea, question…) keeps its own hue.
- **Type:** Fraunces for titles and headings, Source Serif 4 for what you read, Figtree for the
  interface. All three are bundled; nothing loads from a font CDN.

Three other directions were weighed and set aside: a terminal/IDE look (wrong for reading prose), a
magazine layout with large imagery (the product has no imagery), and a dense three-pane mail client
(too heavy for a library of a few hundred chats). The reference sites (Stilltab, Sprite Buddy,
Journey Atlas) contributed the family traits only: the Paper/Light/Dark triad, one accent per
product, hairline borders, a distinct display face, and calm second-person copy.

## What the audit found, and what changed

| Finding | Change |
| --- | --- |
| 11 flat sidebar destinations plus 6 project tabs | Grouped by activity: Home, Library, Projects; *Understand* (Knowledge, Graph, Insights); *Reuse* (Prompts, Export). Connections and Settings sit apart at the bottom. |
| Three search entry points (sidebar box, Home box, Search page) | One launcher, "Search everything" (`⌘K` or `/`), is the way in. It lists commands and conversation titles, and one entry, "Search all text for …", runs the full-text search. The separate Search link is gone. |
| "Highlights" in the sidebar, "Knowledge" on the page and in the URL | Called **Knowledge** everywhere (it holds decisions, questions and tasks as well as highlights). |
| "All conversations" vs "Conversations" | **Library** everywhere. |
| Jargon: "suggestions", "Export Center", "Backup and sync" | "highlights proposed for you to keep or dismiss", "Export", "Safe on this device". |
| Home: about seven competing blocks, one tan tone | Pick up where you left off (the last chat leads), Recently saved, Lines you kept, Still open; a side column for Starred, Projects, Safe on this device and Waiting for you. |
| Insights: six big-number tiles | A ledger of hairline rows. |
| Reader: a left bar on your prompts, the sidebar taking 232px | Your prompts are a fully outlined block; the sidebar folds to a rail while you read (the toggle opens it for that visit). |
| Phone: a scrolling strip of icons that cut off half the destinations | A top bar (brand, search, Menu) and a full sheet with every destination. |
| Initials badges ("GP", "CI") as the only source cue | Source spines, with the source named in text beside them. |

## Information architecture

```
Home             what to pick up, what needs you
Library          every conversation; filters; saved folders
Projects         overview · conversations · knowledge · decisions · memory · context
Understand
  Knowledge      highlights, decisions, questions, tasks; the review queue
  Graph          how conversations relate
  Insights       what the library contains
Reuse
  Prompts        saved prompts
  Export         Markdown, JSON, vault, backup; context packages
Connections      folder sync and MCP (off the main path)
Settings         appearance, backup, import (off the main path)
```

Routes are unchanged (`#/conversations`, `#/knowledge`, …), so bookmarks and links keep working.

## Keyboard

`⌘K` / `Ctrl K` open search and commands. `/` opens search from anywhere. `g` then `h c p k g r i e n ,`
goes to Home, Library, Projects, Knowledge, Graph, Prompts, Insights, Export, Connections, Settings.
`⌘B` / `Ctrl B` collapses the sidebar. In the Library, `X` selects a row; right-click opens its menu.

## Tokens

- **Surfaces:** `--ys-bg`, `--ys-surface`, `--ys-surface-2`, `--ys-surface-3`; hairlines `--ys-border`,
  `--ys-border-strong`; control borders `--ys-control-border` (3:1).
- **Text:** `--ys-text`, `--ys-text-2`, `--ys-text-3` (all 4.5:1 on every surface, in every theme).
- **Accent:** `--ys-accent-base`, derived `--ys-accent`, `--ys-accent-hover`, `--ys-accent-soft`.
- **Sources:** `--ys-src-chatgpt`, `--ys-src-claude`, `--ys-src-claude-code`, `--ys-src-other`.
- **Knowledge types:** `--ys-decision`, `--ys-idea`, `--ys-question`, `--ys-note`, `--ys-learning`,
  `--ys-solution`, `--ys-task`, `--ys-reference`. **Projects:** `--ys-project-*`.
- **Type scale:** 12 / 13 / 15 / 17 / 22 / 32 / 44 / 60 px (`--ys-text-xs` … `--ys-text-4xl`). Reading
  text is 15, 17 or 19 px by density, with a 65–75 character measure.
- **Space:** 4 px grid, `--ys-space-1` … `--ys-space-8`. **Radius:** 4 / 6 / 10 px.
- **Depth:** hairlines first; `--ys-shadow-1` for a control, `--ys-shadow-2` for a floating surface.
- **Motion:** `--ys-ease`, 120 ms and 200 ms. Motion shows state change only (hover lift on the
  first pick-up card, the sidebar folding). All of it is off under `prefers-reduced-motion`.
- **Themes:** Paper (default), Minimal Light, Midnight, Sepia; "System" follows the device.
  `tests/tokens.test.ts` checks contrast for every theme and accent.
- **Breakpoints:** 1320 px (the reader's side panel becomes a drawer), 960 px (single column),
  860 px (phone navigation), 640 px (reader compaction).

## Components and states

Buttons, inputs, selects, tags, menus, dialogs, toasts, tooltips and the command palette are in
`packages/ui`; every one has hover, focus-visible, disabled and (where it applies) loading states.
Source spines (`.ys-spine`), the ledger (`.ys-tiles`) and the phone menu sheet are new.
Empty states say what the screen is for and offer the next real action; nothing implies a feature that
does not exist (there is no semantic search; the search box says "Search every message you have saved").

## Not done in this pass

These screens inherit the new tokens, type, sidebar and header but were not individually redesigned:
Search, Prompts, Graph (node colours are still fixed values, not tokens), Export, Connections,
Settings, and the project sub-tabs. The Knowledge list's filter block is still four stacked selects.
Page-load and screen-to-screen transitions are not animated.
