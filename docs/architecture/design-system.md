# Design system

The design system is the `@yapshelf/ui` package. Its full reference (every token, component and
accessibility check) is [packages/ui/README.md](../../packages/ui/README.md); this page is a
summary for people deciding how a screen should look and behave.

## Principles

- **A reading tool first.** Transcripts use a ~70 character measure (`--ys-reading-width`) and a
  1.65 line height. Lists are compact. Interface chrome stays quiet so the text leads.
- **Calm and editorial.** Warm paper neutrals, one shelf-green accent, a serif (Source Serif 4)
  for display and reading headings and a sans (Inter) for interface text. No gradients, glass,
  glow, decorative 3D or emoji used as icons. Icons come from `lucide-react` and always have a
  text label or an accessible name.
- **Trustworthy.** Destructive actions are red, need confirmation and put focus on Cancel; the
  most destructive (clearing the library) needs typed confirmation. Imported content is never
  rendered as HTML and remote images are never loaded.
- **Colour is never the only signal.** Knowledge types always show their name; highlight marks
  have an accessible label; states use text as well as colour.

## Tokens

CSS custom properties prefixed `--ys-` in `packages/ui/src/tokens.css`: surfaces, text, accent,
status, one colour per knowledge type, six project colours, type scale, spacing, radii, shadows,
layout widths and motion. Light and dark themes; `data-ys-theme="light" | "dark"` on `<html>`
forces one, otherwise the system preference applies. Motion durations become `0ms` under
`prefers-reduced-motion`.

`packages/ui/tests/tokens.test.ts` fails the build if any text, type or project colour drops
below 4.5:1 contrast on the main surfaces, or control borders below 3:1, in either theme.

## Components

Buttons (primary, secondary, ghost, danger), icon buttons with required labels, form fields,
badges and knowledge-type badges, tags, panels and cards, tabs, dialogs and confirm dialogs,
menus, popovers, tooltips, toasts, empty states, skeletons, layout (`AppShell`, `Sidebar`,
`SplitView`, `PageHeader`), a virtualised listbox for thousands of rows, and `Markdown`.

## Markdown rendering

`react-markdown` with `remark-gfm`. Raw HTML in the source becomes literal text. Links keep only
`http`, `https` and `mailto` and open in a new tab with `rel="noopener noreferrer nofollow"`.
Images are shown as their alt text and address, never loaded. Highlight marks are placed inline
across formatting, and marks that cannot be placed are reported so the reader can say so.

## Accessibility

Tested: dialog focus trap and return, menu and tab keyboard behaviour, toast live regions,
virtual list `aria-activedescendant`, Markdown sanitising, token contrast. Built in and checked
by review: visible `:focus-visible` rings, a skip link, `aria-current` navigation, labels on
every field, `forced-colors` support, reduced motion, single-column layout below 860px. Not yet
verified with a screen reader; the manual checks are in
[docs/qa/browser-test-plan.md](../qa/browser-test-plan.md).

## Using it

```ts
import '@yapshelf/ui/fonts.css';   // optional, bundled fonts (no CDN)
import '@yapshelf/ui/styles.css';  // tokens and component styles
import { Button, Dialog, Markdown } from '@yapshelf/ui';
```

Wrap the app in an element with the `ys-root` class. Token names are stable; changing one is a
contract change.
