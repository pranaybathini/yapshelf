# @yapshelf/ui

The YapShelf design system: tokens, plain-CSS React primitives and a safe Markdown renderer.
Used by `@yapshelf/workspace` and the hosts (extension, web app).

```ts
import '@yapshelf/ui/fonts.css'; // optional: bundled variable fonts
import '@yapshelf/ui/styles.css'; // tokens + component styles
import { Button, Dialog, Markdown } from '@yapshelf/ui';
```

Wrap the app in an element with the `ys-root` class. Set `data-ys-theme="light" | "dark"` on
`<html>` to force a theme; without it the system preference is used.

## Principles

- **A reading tool first.** Transcripts sit in a ~70ch measure (`--ys-reading-width`) with a
  1.65 line height. Lists are compact and scannable. Chrome stays quiet so the text leads.
- **Calm and editorial.** Warm paper neutrals, one shelf-green accent, a serif for display and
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

Added in this version: `control-border`, `mark-tint`, `scrim`, the six `project-*` colours,
`leading`, `leading-reading`, `reading-width`, `sidebar-width`, `list-width`.

### Contrast (WCAG AA, both themes)

`tests/tokens.test.ts` parses the token file and fails if any text, type or project colour
drops below 4.5:1 on `bg`, `surface` or `surface-2`, if control borders drop below 3:1, or if
the dark block and its system-preference copy drift apart. Pairs that were adjusted to pass:

| Token | Before | After |
| --- | --- | --- |
| light `text-3` | `#868076` | `#6b655b` |
| light `idea` | `#a86a12` | `#8a5a0e` |
| light `solution` | `#2f7a4a` | `#2a6e42` |
| light `warn` | `#946200` | `#855800` |
| dark `text-3` | `#878175` | `#9c968a` |
| light `project-sand` (new) | `#8a6d3b` | `#7a5f30` |

Highlight marks use a 20% (light) / 26% (dark) tint of the type colour behind normal text, so
body text keeps its full contrast.

## Fonts

`fonts.css` imports **Source Serif 4** (display, reading headings, italic) and **Inter** (UI)
as variable fonts from `@fontsource-variable/*`, bundled with the app: no CDN, no network
requests at runtime. It is optional; every stack falls back to system fonts
(`ui-serif, Georgia, …` and `system-ui, -apple-system, Segoe UI, …`) so hosts with tight
size budgets can skip it. Code uses the system monospace stack.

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
ignoring case and whitespace, and reports which ones could not be placed.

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
stay in the accessibility tree), `forced-colors` support, reduced motion, and a single-column
layout below 860px. Not yet verified with a screen reader or in a real browser.
