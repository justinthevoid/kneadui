---
'@kneadui/core': minor
'@kneadui/theme-knead': minor
'@kneadui/host': minor
---

**This release.** `@kneadui/host`'s first full release, beside the first parts at the 1.0 standard. Host brings the MCP Apps adapter's actions (tools, messages and drafts, links, downloads, display modes, model context, ChatGPT's widget state), the host's colours, and a stub of each host for tests (`@kneadui/host/stubs`). Core brings Button and Card at 1.0 and the Popover. Every `@kneadui` package ships at this one version, and host's peer on core is this exact version.

**Upgrading from 0.1.0-next.1.**

1. Move every `@kneadui` package to this same exact version, together:

   ```sh
   bun add @kneadui/core@0.1.0-next.2 @kneadui/theme-knead@0.1.0-next.2
   ```

   An app that already has `@kneadui/host` moves it in the same command: add `@kneadui/host@0.1.0-next.2`.

2. Install `bits-ui`, now a required peer of core:

   ```sh
   bun add bits-ui@^2.21.0
   ```

3. Only for a frame inside an MCP Apps host (ChatGPT, Claude, Codex), add `@kneadui/host` at the same exact version: `bun add @kneadui/host@0.1.0-next.2`. A plain web page doesn't need it.
4. Keep both stylesheets imported (`@kneadui/core/structure.css` and `@kneadui/theme-knead/theme.css`), and keep the app's layer order declared first, before any other stylesheet: `@layer reset, knead;`, or with Tailwind v4 `@layer theme, base, knead, components, utilities;`.
5. Check `host="chatgpt"` screens: its fallback colours changed (the page is now `#ffffff`, was `#f7f7f8`; the dark surfaces are mixed from `#212121`).
