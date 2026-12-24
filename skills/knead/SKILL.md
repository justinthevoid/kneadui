---
name: build-svelte-ui-with-knead
description: Build or change web UI in a Svelte app, a ChatGPT or MCP app, or a new project that has no UI yet. Covers whole screens (dashboard, settings, review queue), a single control, form, table or dialog, and spacing, colour or layout fixes. Read it before writing markup or CSS, whether or not the request names a UI library. Skip it for work that changes no UI, for React, native and other non-Svelte apps, and for a repo with its own design system.
---

# Build UI with Knead

Knead is a Svelte 5 component kit: `@kneadui/core` holds screen templates and parts, `@kneadui/theme-knead` holds the look. Everything on screen comes from it, and the app adds only its data, its wording and the layout between parts.

1. **Set up.** If `@kneadui/core` is missing from `package.json`, or no `ThemeProvider` wraps the app, follow [setup](references/setup.md). A repo with its own design system keeps it: follow that one and leave this skill.
2. **Start from a template.** Open [the index](references/index.md). When the request is a whole screen, use the closest template, read its recipe or types, and fill its snippets. Use your own layout only when no template comes close.
3. **Read each part before using it.** Find it in the index, then read its types at the path given there. This step is done when everything on the screen that a person reads as a surface, a control, a number or a status is a Knead part, or you looked in the index and it has none.
4. **Leave the look to the theme.** It already dresses the page and every part, in light and dark. Your own CSS only places parts, and its gaps, type, colours and corners are `--knead-*` tokens from the index, used at the values the theme gives them. A brand colour, a restyled part or a new value for a theme token is a change to the theme: make it only when the user asks for one.
5. **Reach the host through the port.** For the container's size, its theme, or an action such as sending a message, use `useKneadHost()` from `@kneadui/core/host`. Check `can(name)` first and give a fallback. Only `@kneadui/host`'s adapters touch `window.openai`, the MCP Apps SDK or Telegram.
6. **Let the app decide outcomes.** Parts show an `Outcome` and call back with what the person asked for. Pass `confirmed` once the app's store has answered, `pending` until then, and `failed` with the reason.
7. **Check your files.** Reread every file you changed against the table below and swap what you find. Your CSS is done when it holds no raw colour or size (`#`, `rgb(`, `px` or `rem` in type, gaps and corners), sets no theme token and reaches inside no part.
8. **Build.** Run the repo's type check and build, fix what fails, and deliver that build.

## Swap these for parts

| In your markup or CSS | Part |
| --- | --- |
| `<button>`, a button-like link | `Button`; `Tooltip` for an icon on its own |
| A bordered or shaded box around content | `Card`; `EmptyState` when there is nothing to show |
| A big number with a label, change or trend line | `TrendCard`; `Number` or `Sparkline` alone |
| `<table>`, rows of records in divs or a list | `Table` |
| A coloured dot, pill or word for a state | `StatusBadge`; `Chip` to pick or remove |
| `<progress>`, `<meter>`, a bar sized by a percentage | `Meter` |
| `<input>`, `<textarea>`, `<select>` | `TextField`, `NumberInput`, `TextArea`, `Select`, `Checkbox`, `Switch`, `RadioGroup`, `Slider`, `FileInput` |
| `<dialog>`, `<details>`, a menu or panel that opens | `Dialog`, `Disclosure`, `Menu`, `Popover`, `Drawer` |
| Switching between views or filters | `Tabs`, `SegmentedControl` |
| A label and value list, such as `<dl>` | `MetadataList` |
| Loading blocks, a message after an action | `Skeleton`, `Toast`, `ActionNotice` |
