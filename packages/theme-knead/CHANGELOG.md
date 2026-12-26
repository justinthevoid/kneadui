# @kneadui/theme-knead

## 1.0.0

### Major Changes

- da6a15a: **Knead UI 1.0.** The parts, templates, tokens and host adapters are now stable.

  From here a renamed name keeps working until the next major version, and only a major version removes one.

  **Coming from a 0.1 preview?** The names kept through the previews are gone. The table under `0.1.0-next.17` in core's changelog lists each one and what to use. From `0.1.0-next.17`, nothing changes.

## 0.1.0-next.17

### Patch Changes

- 7a24a26: **The old names are gone.** They were kept until 1.0, and this is the last step before it. Nothing else changed, so an app that already uses the new names needs no work.

  An old token fails quietly: `var(--knead-bg)` now resolves to nothing. Search your app for the names on the left before you upgrade.

  | Gone                                 | Use                                              |
  | ------------------------------------ | ------------------------------------------------ |
  | `BottomSheet`                        | `Drawer` with `side="bottom"`                    |
  | `Dialog variant="sheet"`             | `Drawer` with `side="bottom"`                    |
  | `Button variant="ghost"`             | `variant="quiet"`                                |
  | `Card elevation="flat"`              | `elevation="resting"`                            |
  | `@kneadui/core/theme.css`            | `@kneadui/core/structure.css`                    |
  | `data-knead="bottom-sheet"`          | `data-knead="drawer"`                            |
  | `--knead-bg`                         | `--knead-surface-desk`                           |
  | `--knead-surface`                    | `--knead-surface-resting`                        |
  | `--knead-elevation-flat`             | `--knead-elevation-resting`                      |
  | `--knead-elevation-flat-surface`     | `--knead-surface-resting`                        |
  | `--knead-elevation-raised-surface`   | `--knead-surface-raised`                         |
  | `--knead-elevation-floating-surface` | `--knead-surface-floating`                       |
  | `--knead-text-muted`                 | `--knead-text-secondary`                         |
  | `--knead-danger`                     | `--knead-tone-danger-text`                       |
  | `--knead-danger-surface`             | `--knead-tone-danger-surface`                    |
  | `--knead-radius-sm`                  | `--knead-radius-element`                         |
  | `--knead-radius-md`                  | `--knead-radius-container`                       |
  | `--knead-radius-lg`                  | `--knead-radius-page`                            |
  | `--knead-radius-pill`                | `--knead-radius-full`                            |
  | `--knead-shadow-sm`                  | `--knead-shadow-resting` (a slightly new shadow) |
  | `--knead-shadow-md`                  | `--knead-shadow-raised` (a slightly new shadow)  |
  | `--knead-duration-normal`            | `--knead-duration-medium`                        |

  `--knead-accent`, `--knead-accent-hover`, `--knead-on-accent` and `--knead-surface-muted` stay.

## 0.1.0-next.16

### Patch Changes

- d211711: **Four names stay in 1.0.** `--knead-accent`, `--knead-accent-hover`, `--knead-on-accent` and `--knead-surface-muted` were listed as old names, but nothing else sets an app's action colour or its quiet opaque fill. They are ordinary tokens now.

  The parts read only the new names. The other old names still work until 1.0, so an app that reads one sees no change; an app that overrides one should set the new name instead. Small shadows and one hairline-shadowed panel now use the house's resting and raised shadows.

## 0.1.0-next.15

### Minor Changes

- aa55e7c: **MIT.** Every `@kneadui` package is now under the MIT license, with the text in `LICENSE`.
- aa55e7c: **The five starter hues have plain names:** `clay`, `rose`, `teal`, `violet` and `moss`, in `KneadStarterHue` and as `--knead-starter-hue-<name>`. Their colours are unchanged. An app that passes its own `hues` to `ThemeProvider` needs no change; one that used an old starter name passes that name and colour in `hues`, or takes a new one.

## 0.1.0-next.14

No changes in this release.

## 0.1.0-next.13

No changes in this release.

## 0.1.0-next.12

No changes in this release.

## 0.1.0-next.11

No changes in this release.

## 0.1.0-next.10

No changes in this release.

## 0.1.0-next.9

No changes in this release.

## 0.1.0-next.8

### Patch Changes

- 8d74b0d: Add `WidgetBoard` and `Widget`, from the root and from `@kneadui/core/widget-board`. The board fills the host's container above its bottom inset with 12 or 8 columns, or stacks on a phone. When room runs out it steps the least pressing widgets down in size, then restores them when room returns. It fits on open, on a layout edit and on a container resize, never on a data change. The app owns the layouts, the widgets' levels and what opening one does. The theme's board gaps are now 24px between columns and 20px between rows. Edit mode is not part of this release.

## 0.1.0-next.7

No changes in this release.

## 0.1.0-next.6

No changes in this release.

## 0.1.0-next.5

### Minor Changes

- 5619742: Drawer: a modal panel docked to the bottom, right or left edge, on Bits UI's Dialog, on `@kneadui/core/drawer` and the root entry. It floats in the Knead root's portal target over a blurred scrim (the theme's new `--knead-scrim-blur`), clear of the host's bottom inset, drags toward its edge to dismiss (springing, fading or jumping by the motion policy), and opens inline as a labelled region where the host forbids floating panels. BottomSheet is now Drawer with `side="bottom"`, keeping its props, close reasons and `data-knead="bottom-sheet"` hook, and gaining the `drag` reason.

  Theme: a new public token, `--knead-scrim-blur` (6px), sets how much the scrim behind a drawer blurs the page.

## 0.1.0-next.4

No changes in this release.

## 0.1.0-next.3

### Minor Changes

- 7bbf29a: **DESIGN.md's colour.** theme-knead's colours become the house look's, in light and dark: one ink in three steps (`--knead-text`, new `--knead-text-secondary` and `--knead-text-tertiary`), hairline `--knead-border` and new `--knead-rule`, `--knead-surface-sunk` and `--knead-scrim`, Astryx Neutral's focus blue, the five tones with the tone colour as both edge and text (danger with its own wash and new `--knead-tone-danger-on`), and new tokens for the weather sky (`--knead-sky-top`), the Live Activity island (`--knead-island-*`) and edit mode (`--knead-edit-guide`). In dark mode the tone headers are washes of their tone. Iris sets the new names and lifts its dark tones to keep 4.5:1 on its lighter floors. Every old colour name keeps resolving (AD-15): `--knead-text-muted` follows `--knead-text-secondary`, `--knead-danger` the danger tone, and the primary button is now ink with desk-coloured letters. Core's host layer derives the new ink steps and lines from a host's text, and forced colours and higher contrast cover the new names. Parts read `--knead-text-secondary` (falling back to `--knead-text-muted`).
- ac09777: **Depth: a lit, grained desk and four elevation layers.** The house theme gains DESIGN.md's four layers in light and dark: `--knead-surface-{desk,resting,raised,floating}`, a two-part drop shadow `--knead-shadow-{resting,raised,floating}`, a top rim of light `--knead-rim-{resting,raised,floating}` (with a bezel in dark), the box-shadow a part reads `--knead-elevation-{resting,raised,floating}` (rim then shadow), a grain strength per layer `--knead-grain-{desk,resting,raised,floating}` with `--knead-grain-blend`, and the desk's light from the top left, `--knead-desk-light`. Core adds one still grain tile (`--knead-grain-tile`, an inline SVG under 1 KB, never animated), a `desk` prop on `ThemeProvider` that paints that provider as the lit, grained desk (use it on the provider that fills the page), and `'resting'` for `KneadElevation`; Card reads the new tokens and carries its layer's grain under its content. Under forced colours every surface is `Canvas` and shadows, rims, grain and the light are off.

  **In a host.** The host's page colour now becomes the raised surface, so a raised card is exactly the host's page; the desk, resting and floating layers keep the house's steps from it in the host's hue (ChatGPT light: desk `#ececec`, resting `#fafafa`, raised and floating `#ffffff`; dark: `#111111`, `#1a1a1a`, `#212121`, `#2a2a2a`). Shadows, rims, grain and the desk light stay the house's.

  **Upgrading.** Reading the old names still works until 1.0: `--knead-bg`, `--knead-surface`, `--knead-elevation-flat`, `--knead-elevation-flat-surface`, `--knead-elevation-raised-surface` and `--knead-elevation-floating-surface` each resolve to their new token, and `elevation="flat"` still works as the old name of `resting`. Writing them no longer does: Card and the desk read the new names first, so an app or theme that overrides an old name must now set the new one instead (`--knead-surface-desk`, `--knead-surface-resting`, `--knead-surface-raised`, `--knead-surface-floating`, `--knead-elevation-resting`, `--knead-elevation-raised`, `--knead-elevation-floating`). Values change too: the house desk is the warm stone `#eceae6` (was `#f1eee8`), dark surfaces are the new greys, and `--knead-elevation-flat` (resting) now has a small shadow. Add `desk` to the provider that fills your page to show the desk.

  **A sheen on each surface, a rail only for tones.** The light now also falls across each surface above the desk: `--knead-sheen-{resting,raised,floating}` (theme-knead) is a faint `linear-gradient(to bottom right, …)` of white over black, a touch lighter at the top left and deeper at the bottom right (about 2 to 3% lightness), that Card, TrendCard, Popover and the showcase's gallery tiles paint over their surface colour, under the grain. Being white over black it stays grey in a host, and a host never sets it; under forced colours it is `none`. A neutral Card has no coloured left stripe any more: its left border is the same 1px border as its other sides, and only the info, success, warning, danger and stale tones keep the 5px rail (stale dashed). TrendCard likewise keeps its rail only when stale. In a host the neutral and stale tones are greys from the host's muted text and raised surface, so nothing on a card is warm.

- 3c1d646: **DESIGN.md's motion, and reduced as quick fades.** theme-knead gains the motion values: `--knead-duration-medium` and `-slow`, `--knead-stagger`, the house `--knead-ease`, the spring (`--knead-spring-duration`, `-bounce`, `-css`), the lift, edit mode's jiggle, long press, drag threshold and reflow dwell; `--knead-duration-normal` follows medium (240ms, was 200ms), and the character variants set the new names. Under `reduced` every movement is now a 120ms opacity fade or an instant change instead of no animation: structure.css keeps only opacity transitions at 120ms, `motion.transition` fades, `play` plays only the opacity, and Motion's `animate` fades opacity and jumps the rest; NumberFlow stays instant. `none` is still. A tightening policy mid-run ends everything at its end state. `useMotion()` gains `fades`, `values()` and `jiggle()` (edit mode's one loop); `readMotionValues`, `houseMotion` and `MotionValues` are exported from `@kneadui/core/motion`. `animate` springs with the house spring when given no duration or type, and NumberFlow rolls over the slow duration.
- d1a9aee: **DESIGN.md's type, corners and spacing.** Core bundles Figtree (OFL-1.1) as one variable Latin woff2, loaded by `structure.css` with no outside request; its licence ships in `licenses/figtree-LICENSE`. theme-knead gains `--knead-font-sans` (Figtree first; `--knead-font-body` follows it), `--knead-font-numeric` (tabular figures), the type roles `--knead-type-<role>-{size,weight,tracking,leading}` on an 18px base at ratio 1.2 (15px at 40rem and narrower), the corner roles `--knead-radius-{inner,element,container,page,full}` (the old `sm`, `md`, `lg` and `pill` follow them), and DESIGN.md's page, card, widget, panel and board spacing (`--knead-space-page-*`, `-section-gap`, `-stack-gap`, `-card-pad-*`, `-widget-pad*`, `-panel-pad`, `--knead-board-*`); the density variants set the new names. Button, Card and Popover take them: buttons are pills labelled at the meta size, cards have container corners, title-size titles and DESIGN.md's card padding, and popovers have page corners. Parts are larger than before.

## 0.1.0-next.2

### Minor Changes

- 5d619e4: **This release.** `@kneadui/host`'s first full release, beside the first parts at the 1.0 standard. Host brings the MCP Apps adapter's actions (tools, messages and drafts, links, downloads, display modes, model context, ChatGPT's widget state), the host's colours, and a stub of each host for tests (`@kneadui/host/stubs`). Core brings Button and Card at 1.0 and the Popover. Every `@kneadui` package ships at this one version, and host's peer on core is this exact version.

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

## 0.1.0-next.1

### Minor Changes

- efd1fdf: The house look moves into its own package, `@kneadui/theme-knead`, and core gains one motion module that drives every animation.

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
