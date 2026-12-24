# Set up Knead in an app

1. **Install** with the repo's package manager. Give every `@kneadui` package the same version, and add `bits-ui`, which core needs beside it.

   ```sh
   bun add @kneadui/core @kneadui/theme-knead bits-ui
   ```

   Add `@kneadui/host` at that version only for an app that runs inside ChatGPT, Claude or Telegram. If the install fails, tell the user and stop; parts written by hand would have to be thrown away.

   A new project needs Svelte 5 with Vite and TypeScript first.

2. **Wrap the app once**, in its root component or layout:

   ```svelte
   <script lang="ts">
   	import '@kneadui/core/structure.css';
   	import '@kneadui/theme-knead/theme.css';
   	import { ThemeProvider } from '@kneadui/core';
   </script>

   <ThemeProvider desk mode="system">
   	<!-- the app -->
   </ThemeProvider>
   ```

   `desk` paints the page's background; leave it off when the app is a card inside a host, and pass `mode="host"` there.

3. **Layer the app's global CSS.** Unlayered rules beat every part, so a starter's `button { … }` or `h1 { … }` would restyle Knead. Delete starter styles that Knead replaces, and put any reset you keep under `@layer reset`, with `@layer reset, knead;` on the first line of the first stylesheet. With Tailwind 4 that line is `@layer theme, base, knead, components, utilities;`. The page itself needs only `body { margin: 0; }`.
