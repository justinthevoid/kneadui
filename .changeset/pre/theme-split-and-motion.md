---
'@kneadui/core': minor
'@kneadui/theme-knead': minor
---

The house look moves into its own package, `@kneadui/theme-knead`, and core gains one motion module that drives every animation.

**Theme package.** `@kneadui/theme-knead` holds every `--knead-*` token value (colour, tone, hue, elevation, radius, spacing, font, motion; dark mode, the Iris brand, density and character variants) in `@layer knead.theme`. It is plain CSS with no dependencies and ships at the same version as core. Core keeps `@kneadui/core/structure.css`: base wiring, the motion policy and the accessibility overrides in `knead.structure`, and the ChatGPT colour mapping, colours only, in `knead.host`. Every part's style now sits in `knead.parts`. In development the outermost `ThemeProvider` warns once in the console when no theme is loaded.

**Motion module.** Every Knead animation runs by one policy, `full`, `reduced` or `none`, from the nearest `ThemeProvider` or `<html data-knead-theme data-motion="…">`, capped by the system's reduced-motion setting. `useMotion()` (from `@kneadui/core/motion`) gates Svelte transitions with `motion.transition(fn)` and plays WAAPI with `motion.play(...)`. Motion and NumberFlow are reached only through `@kneadui/core/motion/animate` and `@kneadui/core/motion/number-flow`; the root entry imports no engine. `motion`, `@number-flow/svelte` and `esm-env` are now dependencies of core.

**Licenses.** Each package now ships `THIRD_PARTY_LICENSES.md`, naming every dependency it pulls in with its license text, and a `CHANGELOG.md`.

**Upgrading from 0.1.0-next.0.**

1. Install both packages at this version and import both stylesheets once, at the application boundary:

   ```js
   import '@kneadui/core/structure.css'; // or its alias, @kneadui/core/theme.css, until 1.0
   import '@kneadui/theme-knead/theme.css';
   ```

   Importing only core's stylesheet, as 0.1.0-next.0 needed, now leaves the parts without the house values.

2. Declare your layer order first, before any other stylesheet, because unlayered app styles now beat every Knead part:

   ```css
   @layer reset, knead;
   ```

   With Tailwind v4, put Knead between `base` and `components`:

   ```css
   @layer theme, base, knead, components, utilities;
   ```

   Knead's own layers (`knead.structure`, `knead.theme`, `knead.host`, `knead.parts`) nest inside `knead`. An app rule outside any layer wins over all of them without raising its specificity, so a global reset or element rule that Knead used to override now overrides Knead: put it in a layer declared before `knead` (`reset` above, or Tailwind's `base`).
