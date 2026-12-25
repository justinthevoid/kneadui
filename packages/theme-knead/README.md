# @kneadui/theme-knead

Knead's house look for `@kneadui/core`: every colour, tone, hue, elevation, radius, spacing, font and motion value, with the dark mode, Iris brand, density and character variants. It is plain CSS, with no build step and no dependencies, and declares only `--knead-*` custom properties, in `@layer knead.theme`.

Give it the same version as `@kneadui/core`. [The theming guide](https://knead.justinthevoid.com/guides/theming/) shows how to change it. The source is in [knead-ui](https://github.com/justinthevoid/kneadui), under the MIT license.

## Use

Import core's structure and this theme once, at the application boundary:

```svelte
<script lang="ts">
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
</script>
```

Every Knead stylesheet opens with the same layer order, so whichever loads first sets it:

```css
@layer knead.structure, knead.theme, knead.host, knead.parts;
```

Core's structure (base wiring, motion policy, accessibility overrides) is lowest, then this theme, then core's host colour mapping, then the parts' own styles. An app's unlayered styles come after all of them, so an app rule wins without raising its specificity, and so do global resets and element rules. Declare your layer order first, before any other stylesheet, and keep resets in a layer ahead of `knead` (Knead's layers nest inside it):

```css
@layer reset, knead;
/* or, with Tailwind v4: */
@layer theme, base, knead, components, utilities;
```

## Elevation, light and grain

Four layers under one light from the top left, in light and dark (the values are the house look's DESIGN.md):

| Layer    | Surface                    | Box-shadow a part reads                     | Grain                    |
| -------- | -------------------------- | ------------------------------------------- | ------------------------ |
| Desk     | `--knead-surface-desk`     | none; the desk carries `--knead-desk-light` | `--knead-grain-desk`     |
| Resting  | `--knead-surface-resting`  | `--knead-elevation-resting`                 | `--knead-grain-resting`  |
| Raised   | `--knead-surface-raised`   | `--knead-elevation-raised`                  | `--knead-grain-raised`   |
| Floating | `--knead-surface-floating` | `--knead-elevation-floating`                | `--knead-grain-floating` |

`--knead-elevation-<layer>` is the rim then the shadow, `var(--knead-rim-<layer>), var(--knead-shadow-<layer>)`: the shadow is the two drop parts (a tight contact shadow and a soft ambient one), the rim the inset top light (and in dark a one-pixel bezel). A grain token is the noise tile's opacity for that layer, strongest on the desk; `--knead-grain-blend` is `multiply` in light and `screen` in dark. The tile itself is core's (`--knead-grain-tile`), and core's `ThemeProvider desk` paints the desk.

The light also falls across each surface above the desk. `--knead-sheen-resting`, `--knead-sheen-raised` and `--knead-sheen-floating` are each a `linear-gradient(to bottom right, <white>, transparent 50%, <black>)` a part paints as its `background-image` over its surface colour: a touch lighter at the top left, a touch deeper at the bottom right, about 2 to 3% lightness corner to corner, sensed rather than seen (the grain dithers it). The surface shows its own colour on the line from the top right corner to the bottom left. Raised carries a little more than resting. Being white over black, it stays grey on any surface, so a host's colours never tint it; like the shadows, a host never sets it. The desk gets no sheen (it has its own light), and under forced colours every sheen is `none`.

The old names keep resolving until 1.0 (AD-15), each following its new token: `--knead-bg` is the desk, `--knead-surface` and `--knead-elevation-flat-surface` the resting surface, `--knead-elevation-flat` the resting shadow, `--knead-elevation-raised-surface` and `--knead-elevation-floating-surface` the raised and floating surfaces. A theme or app that overrides a layer sets the new name, and the old one follows.

## Colour

DESIGN.md's colour, in light and dark. Alpha colours are 8-digit hex, so lines and ink steps take the tint of whatever they sit on.

| Role                                      | Tokens                                                                                                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ink, three steps                          | `--knead-text`, `--knead-text-secondary`, `--knead-text-tertiary`                                                                                                                                          |
| Lines and wells                           | `--knead-border`, `--knead-rule`, `--knead-surface-sunk`, `--knead-scrim`                                                                                                                                  |
| Focus                                     | `--knead-focus` (Astryx Neutral's blue)                                                                                                                                                                    |
| Tones                                     | `--knead-tone-{info,success,warning,danger,neutral}-{edge,text,surface}`; the tone colour is both edge and text. Danger alone has its own wash and `--knead-tone-danger-on`, the letters on a danger pill. |
| Weather                                   | `--knead-sky-top`                                                                                                                                                                                          |
| Live Activity island (dark in both modes) | `--knead-island-surface`, `--knead-island-text`, `--knead-island-text-secondary`, `--knead-island-accent`, `--knead-island-track`                                                                          |
| Edit mode                                 | `--knead-edit-guide`                                                                                                                                                                                       |

Every pair DESIGN.md lists reads at 4.5:1 or more, checked in core's `tests/tones.test.ts`. The old colour names keep resolving until 1.0 (AD-15): `--knead-text-muted` follows `--knead-text-secondary`, `--knead-danger` and `--knead-danger-surface` the danger tone. The primary action is ink with desk-coloured letters: `--knead-accent` is `--knead-text` and `--knead-on-accent` the desk. Set those two and `--knead-accent-hover` to give an app its own action colour, and `--knead-surface-muted` for its quiet opaque fill; these four names stay in 1.0. A host's colours (core's `knead.host` layer) map onto the same names; the new ink steps and lines are drawn from the host's text.

## Type, corners and spacing

DESIGN.md's type in Figtree (OFL-1.1), which `@kneadui/core/structure.css` bundles as one variable Latin file, so no font request leaves the page. `--knead-font-sans` names it first, with the system stack behind it; `--knead-font-body` follows it (AD-15). Each role of DESIGN.md's Typography table has `--knead-type-<role>-size` and `-weight`, plus `-tracking` and `-leading` where DESIGN.md gives them: eyebrow, date, headline, section, title, body, meta, label, number-xl, number-l and number-m. The base is 18px at ratio 1.2; at 40rem wide or narrower (the phone) it is 15px. Numbers and times use `font-variant-numeric: var(--knead-font-numeric)` (tabular figures).

Corners have roles: `--knead-radius-inner` (8px), `-element` (12px), `-container` (20px), `-page` (28px) and `-full` (pills). The old `-sm`, `-md`, `-lg` and `-pill` follow element, container, page and full.

Spacing names DESIGN.md's page and board: `--knead-space-page-top`, `-page-x`, `-page-bottom`, `-composer-inset`, `-section-gap`, `-stack-gap`, `-card-pad-block` and `-inline`, `-widget-pad`, `-widget-pad-compact-block` and `-inline`, `-panel-pad`, and `--knead-board-columns`, `-rows`, `-column-gap` and `-row-gap`, which the layout grid reads. The phone narrows the page, stack and widget values. The general `--knead-space-1` to `-6` scale stays, and the density variants set the new names.

## Motion

DESIGN.md's motion values: `--knead-duration-fast` (120ms: hover, press, quiet fades), `-medium` (240ms: scrims, popovers, closing) and `-slow` (420ms: growing, rolling, settling, reflow), `--knead-stagger` (40ms), `--knead-ease`, the spring (`--knead-spring-duration` 420ms, `--knead-spring-bounce` 0.12, and `--knead-spring-css` for CSS), the lift (`--knead-lift-duration` 160ms to `--knead-lift-scale` 1.04), edit mode's jiggle (`--knead-jiggle-swing` 300ms, `--knead-jiggle-angle` 0.32deg), and the gestures' `--knead-long-press` (500ms), `--knead-drag-threshold` (6px) and `--knead-reflow-dwell` (110ms). `--knead-duration-normal` follows medium (AD-15); the character variants set the new durations and the spring's bounce. Core's `structure.css` turns every duration into the 120ms fade under reduced and into 0ms under none.

The package ships `NOTICE`, the release's `THIRD_PARTY_LICENSES.md` (the same file in every `@kneadui` package) and `CHANGELOG.md`.

## Public surface

The token names and the `.` and `./theme.css` subpaths are public. The recorded surface is in `public-surface.json`, and a test fails when a recorded name disappears.
