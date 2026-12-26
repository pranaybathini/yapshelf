# @yapshelf/ui

The YapShelf design system: tokens, plain-CSS React primitives and a safe Markdown renderer.
Used by `@yapshelf/workspace` and the hosts (extension, web app).

```ts
import '@yapshelf/ui/fonts.css'; // optional: bundled variable fonts
import '@yapshelf/ui/styles.css'; // tokens + component styles
import { Button, Dialog, Markdown } from '@yapshelf/ui';
```

Wrap the app in an element with the `ys-root` class. Set `data-ys-theme="paper" | "light" | "midnight" | "sepia"` on
`<html>` to force a theme; without it the system preference is used.

## Principles

- **A reading tool first.** Transcripts sit in a ~70ch measure (`--ys-reading-width`) with a
  1.65 line height. Lists are compact and scannable. Chrome stays quiet so the text leads.
- **Calm and editorial.** Warm paper neutrals, a theme-aware accent, a serif for display and
  reading headings, a neutral sans for interface text. No gradients, glass, glow, decorative 3D
  or emoji as icons. Icons come from `lucide-react` and are always paired with a text label or
  an accessible name.
- **Trustworthy.** Destructive actions are red, need confirmation and default focus to Cancel.
  Imported content is untrusted: it is never rendered as HTML and remote images are never loaded.
- **Colour is never the only signal.** Knowledge types always carry their name; marks carry
  an accessible label; states use text as well as tone.

## Tokens (`src/tokens.css`)

All names are prefixed `--ys-`. Existing names are stable; additions are listed below.

| Group | Tokens |
| --- | --- |
| Surfaces | `bg`, `surface`, `surface-2`, `surface-3`, `border`, `border-strong`, `control-border`, `scrim` |
| Text | `text`, `text-2`, `text-3` |
| Accent | `accent`, `accent-hover`, `accent-soft`, `accent-text`, `focus` |
| Status | `danger`, `danger-soft`, `warn`, `warn-soft`, `ok` |
| Knowledge types | `decision`, `idea`, `question`, `note`, `learning`, `solution`, `task`, `reference`; `mark`, `mark-tint` |
| Project colours | `project-ink`, `project-moss`, `project-clay`, `project-sky`, `project-plum`, `project-sand` |
| Type | `font-display`, `font`, `mono`, `text-xs`…`text-4xl`, `leading`, `leading-reading` |
| Layout | `space-1`…`space-8`, `radius-sm`, `radius`, `radius-lg`, `shadow-1`, `shadow-2`, `reading-width`, `sidebar-width`, `list-width` |
| Motion | `dur-fast`, `dur`, `ease`; durations become `0ms` under `prefers-reduced-motion` |

### Contrast and fonts

Run `pnpm --filter @yapshelf/ui test` to check token contrast and the system dark theme.
Use `--ys-mark-tint` for highlights so each theme sets its own intensity.

The optional `fonts.css` bundles Figtree for the interface, Fraunces for display,
Source Serif 4 for reading and JetBrains Mono for code. Inter and Geist are also available.
Hosts can omit the font import and use the system fallbacks in `tokens.css`.

## Components

`Button` (primary, secondary, ghost, danger; sm, md, lg; `busy`), `IconButton` (required
`label`, tooltip), `Input`, `Textarea`, `Select` (native), `Checkbox`, `Badge`,
`KnowledgeTypeBadge`, `Tag`, `Panel`, `Card`, `Tabs`, `Dialog`, `ConfirmDialog` (optional
typed confirmation), `Menu`, `Popover`, `Tooltip`, `ToastProvider` / `useToast`, `EmptyState`,
`Skeleton`, `Kbd`, `Avatar` (text monogram), `VisuallyHidden`, `AppShell`, `Sidebar`,
`SplitView`, `PageHeader`, `VirtualListbox`, `Markdown`.

### Markdown

`react-markdown` + `remark-gfm`. Raw HTML in the source is turned into literal text, never
parsed. Links keep only `http`, `https` and `mailto`, open in a new tab with
`rel="noopener noreferrer nofollow"`. Images are shown as their alt text and address, not
loaded. Code blocks get a copy button; there is no syntax highlighting (it adds weight and
colour noise to a reading view). `marks` places highlight passages inline, across formatting,
ignoring case and whitespace and reports which ones could not be placed.

## Accessibility checks

Covered by tests (`pnpm --filter @yapshelf/ui test`):

- Dialog: focus moves in, Tab is trapped, Escape closes, focus returns to the opener.
- Menu: arrow keys, Home/End, type-ahead, Escape returns focus, checkbox items stay open.
- Tabs: roving tabindex, arrow keys and Home/End, `aria-selected` / `aria-controls`.
- Toasts: polite `status` and assertive `alert` regions.
- VirtualListbox: `aria-activedescendant`, only visible rows rendered for thousands of rows.
- Markdown safety: scripts, event handlers and `javascript:` / `data:` links are neutralised.
- Token contrast as above.

Built in, checked by review rather than tests: visible `:focus-visible` rings on every control,
a skip link in `AppShell`, `aria-current` in navigation, labels on every field (hidden labels
stay in the accessibility tree), `forced-colors` support, reduced motion and a single-column
layout below 860px. Not yet verified with a screen reader or in a real browser.

## Workspace patterns

See [workspace screenshots](../../docs/design/screens/) for layout examples.

### Information architecture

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

Routes are unchanged (`#/conversations`, `#/knowledge`, …) so bookmarks and links keep working.

### Keyboard

`⌘K` / `Ctrl K` open search and commands. `/` opens search from anywhere. `g` then `h c p k g r i e n ,`
goes to Home, Library, Projects, Knowledge, Graph, Prompts, Insights, Export, Connections, Settings.
`⌘B` / `Ctrl B` collapses the sidebar. In the Library, `X` selects a row; right-click opens its menu.

### Dropdowns

Use `Select` for a single value and `Menu` for actions. Library filters pair a small icon with
the selected text. Keep the label available to screen readers even when it is visually hidden.
The popup theme picker shares `packages/ui/src/pickers.css` with the workspace. Browsers with
customizable selects show a check and accent tint on the current option. Other browsers use their
system picker. Both keep native keyboard selection. Action menus move above the trigger when
space is tight and stay within the viewport.
