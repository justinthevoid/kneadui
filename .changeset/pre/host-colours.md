---
'@kneadui/core': minor
'@kneadui/host': minor
---

A widget in a host now takes the host's colours, not Knead's house browns, and keeps Knead's depth.

**@kneadui/host.** The MCP Apps adapter maps the host's `styles.variables` (which ChatGPT sends, and sends again when the theme changes) onto Knead's colour roles: `--color-background-primary` to the page, `--color-background-secondary` to the muted surface, `--color-text-primary` and `--color-text-secondary` to text, `--color-border-primary` to the border, `--color-background-inverse` and `--color-text-inverse` to the primary button and its label, and `--color-ring-primary` to the focus ring.

**@kneadui/core.** The host port gains `colors` (`KneadHostColors`, by role from the closed list `kneadHostColors`; `{}` where the host gives none), and an adapter's report may carry `colors`. Only a plain colour or `light-dark()` of two, at most 200 characters, is kept. A `ThemeProvider mode="host"` under an adapter's port now follows the host: its mode falls back to the port's theme when no `hostColorMode` is given, it sets `data-host-colors`, and it writes the colours as `--knead-host-*` for the host mapping. The host mapping (in `structure.css`, colours only) now applies there as well as under `host="chatgpt"`, falls back to neutral greys for any colour the host leaves out (light: page `#ffffff`, ink button `#1a1a1a`; dark: page `#212121`, button `#ececec`), and derives the card surfaces from the page so they step up toward white in both modes. Shadows, elevation, radius, type and motion stay the theme's.

To check in an app: `host="chatgpt"`'s fallbacks changed (the page is now `#ffffff`, was `#f7f7f8`; the dark surfaces are mixed from `#212121`). On the plain web, `mode="host"` behaves as before.
