# @kneadui/core

Knead's Svelte 5 components, public types, scoped theme provider and structure stylesheet. The house values live in `@kneadui/theme-knead`.

```sh
bun add @kneadui/core @kneadui/theme-knead bits-ui
```

Every part and template has a page with a live example in [the docs](https://knead.justinthevoid.com). The source is in [knead-ui](https://github.com/justinthevoid/kneadui), under the MIT license.

## Use

Import core's structure and a theme once at the application boundary:

```svelte
<script lang="ts">
	import { ThemeProvider, PlayerQueue } from '@kneadui/core';
	import type { PlayerIntent, PlayerQueueState } from '@kneadui/core';
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';

	let {
		state,
		onintent
	}: {
		state: PlayerQueueState;
		onintent: (intent: PlayerIntent) => void;
	} = $props();
</script>

<ThemeProvider brand="linen" mode="light" character="tactile" motion="system">
	<PlayerQueue {state} {onintent} label="Your queue" />
</ThemeProvider>
```

The application adapter supplies the authoritative snapshot and applies commands. Components own local presentation and emit intents; a pressed button, finished transition or local seek preview does not confirm an operation.

Knead's CSS sits in declared cascade layers, `@layer knead.structure, knead.theme, knead.host, knead.parts;`. Every Knead stylesheet and part opens with that statement, so whichever loads first sets the order. `structure.css` holds the base wiring, the motion policy and the accessibility overrides (`!important`, so they beat any theme, host or part), plus the ChatGPT host colour mapping, colours only. Your app's unlayered styles come after every layer and beat every part without raising specificity, global resets and element rules included. Declare your layer order first, before any other stylesheet, and keep resets in a layer ahead of `knead`: `@layer reset, knead;`, or with Tailwind v4 `@layer theme, base, knead, components, utilities;` (Knead's layers nest inside `knead`). `@kneadui/core/theme.css` still resolves, as an alias of `structure.css`, until 1.0. In development the outermost `ThemeProvider` warns once in the console when no theme is loaded (only `structure.css` or that alias imported) and names the import to add; production builds leave the check out.

`svelte` and `bits-ui` are required peer dependencies; install both beside core (`bun add bits-ui`). `bits-ui` has its own required peer, `@internationalized/date`; Bun, pnpm and npm 7+ install it automatically, so add it by hand only if your package manager reports it missing. `motion` and `@number-flow/svelte` are dependencies, reached only through the motion sub-paths below. `@lucide/svelte` is a dependency too, because Dialog, Disclosure and PlayerQueue draw Lucide icons, one file each. `@jis3r/icons` is one so its notice ships with core and apps that draw moving icons get one copy of it (AD-10); core itself imports nothing from it. `THIRD_PARTY_LICENSES.md`, in the package, lists every dependency it pulls in with its license text; `CHANGELOG.md` holds the release notes.

**The desk.** `ThemeProvider desk` paints that provider as the page: `--knead-surface-desk`, the desk light from the top left (`--knead-desk-light`) and the desk's grain, from `structure.css`. Put it on the provider that fills the page; inline cards and islands leave it off, and content portaled out of it never paints a desk. The grain is one still noise tile, an inline SVG under 1 KB, set as `--knead-grain-tile` (structure, `!important`, never themed) and laid under content in an isolated `::before` at each layer's `--knead-grain-*` strength, blended by `--knead-grain-blend`; it never animates. Card carries its layer's surface (`--knead-surface-<layer>`), box-shadow (`--knead-elevation-<layer>`, rim then shadow) and grain, with `elevation` `resting` (`flat` is its old name), `raised` (the default) or `floating`. The theme defines the tokens (`@kneadui/theme-knead`); under forced colours every surface is `Canvas` and shadows, rims, grain and the light are off.

Parts also have their own sub-paths, the same components as the root entry: `@kneadui/core/button` (`Button`, `ButtonProps`) and `@kneadui/core/card` (`Card`, `CardProps` and the tone, tint, hue and elevation types). Neither pulls in a motion engine. Both take `class`, a bindable `ref` to the rendered element and other HTML attributes.

## Icon

`Icon` (`@kneadui/core/icon` with `IconProps`, or the root entry) draws one imported icon component: a [Lucide](https://lucide.dev) icon from `@lucide/svelte/icons/<name>` holds still; a [Moving Icons](https://github.com/jis3r/icons) icon from `@jis3r/icons/icons/<name>` with `animated` moves. Add `@lucide/svelte` and `@jis3r/icons` to your app to import icons, and import each icon on its own, never the package barrels; the `./icon` entry itself imports no icon set, so a build carries only the icons the app imports.

```svelte
<script lang="ts">
	import { Button } from '@kneadui/core/button';
	import { Icon } from '@kneadui/core/icon';
	import Bell from '@jis3r/icons/icons/bell';
	import Pin from '@lucide/svelte/icons/pin';
</script>

<Button variant="ghost"><Icon icon={Bell} animated />Alerts</Button>
<Icon icon={Pin} label="Pinned" />
```

Props: `icon` (the component, required), `animated` (only for a Moving Icons component; Icon passes it `animate`, and a still icon never receives it), `label`, `size` (px, default 20), `strokeWidth` (default 2), `animate` (plays from code, still gated by the policy) and `class`. The wrapper is a `<span data-knead="icon">`, exactly `size` square. Without a `label` (or with only whitespace) it is `aria-hidden` and the control around it carries the name; with one it is `role="img"` named by the label, and the inner icon's own root is hidden, so Moving Icons' built-in name (`"bell"`) is never read.

An animated icon plays on its control's hover and keyboard focus (`:focus-visible`; a pointer click doesn't), where the control is the closest button, link, `summary`, `label`, button-like role or tabbable element, else the icon itself. A play runs until the icon's CSS animations end (an endlessly looping one stops when the pointer and focus leave), and a trigger during a play doesn't restart it. It plays only while the motion policy is `full`; under `reduced` or `none` Icon's own scoped rule stops every animation and transition inside it, at once, mid-play included. Moving Icons' own hover trigger is held back, so Icon alone decides when an icon moves.

## WeatherIcon

`WeatherIcon` (`@kneadui/core/weather`, or the root entry) draws [Meteocons](https://github.com/basmilius/meteocons)' line weather icons, bundled in core: import each condition on its own from `@kneadui/core/weather/icons/<condition>` (Meteocons' names, such as `rain` or `partly-cloudy-day`; `weatherConditions` lists all 186) and pass it as `icon`. It plays three cycles of its slowest loop when it arrives, on its control's hover or keyboard focus and when `icon` changes, then rests on Meteocons' still icon; it never loops, because every loop is bounded at build time. Under `reduced` or `none` it shows the still icon only. Props: `icon` (required), `label` (the condition in words; without one it is hidden), `size` (px, 48 or more, default 48) and `class`. Its page on Knead's docs site has a live example.

## Popover and the portal target

The outermost `ThemeProvider` is the document's Knead root. It renders the one portal target, `<div data-knead="portal">`, as its last child, `display: contents` so it never takes part in layout; nested providers render none and pass the root's target on. Its props are unchanged. Content portaled there carries its own provider's theme scope (`data-knead-theme`, `data-mode`, `data-motion`, `data-host`, `data-brand`, `data-density`, `data-character`, `data-host-colors` and its hue and host-colour style), so a popover opened inside a nested `ThemeProvider mode="dark"` keeps dark tokens and that provider's motion policy wherever it lands.

`Popover` (root entry, or `@kneadui/core/popover` with `PopoverProps`) is built on Bits UI's popover, with a Knead `Button` as its trigger:

```svelte
<Popover label="Show details" title="Order details" bind:open>
	<p>Three items, ready on Thursday.</p>
</Popover>
```

Props: `label` (trigger text; names the popover unless `title` is set), `title`, bindable `open`, `onOpenChange`, the trigger's `variant` (default `secondary`) and `size`, `side` (default `bottom`), `align` (default `start`), `closeLabel` (default `Close`), a `trigger` snippet in place of `label`, `icon` (an imported icon component beside the label), `iconOnly` (shows only `icon` or `trigger`, and `label` becomes the trigger's accessible name), `class` and a bindable `ref` to its root. Escape, the close button, the trigger and an outside press close it, and focus returns to the trigger. Where the host port offers `floatingPanels`, the content floats in the Knead root's portal target (in place when there is none), positioned by Bits UI, clear of the port's `bottomInset`, with Bits UI's focus trap. Where the host forbids floating panels or doesn't say (Claude), it renders inline after its trigger, in normal flow, never wider than its container, and Tab moves into it like a disclosure. Its entrance plays through core's motion module and holds still under `reduced` or `none`; closing is instant.

Floating parts stack in one order, set in `structure.css` (never themed): `--knead-layer-menu` (100), `--knead-layer-popover` (110), `--knead-layer-tooltip` (120), `--knead-layer-toast` (130), `--knead-layer-select` (140), `--knead-layer-drawer` (150) and `--knead-layer-dialog` (160). Each floating part reads its own as its z-index.

## Menu

`Menu` (root entry, or `@kneadui/core/menu` with `MenuItem`, `MenuSeparator` and their props types) is a list of actions behind a Knead `Button`, ported from shadcn-svelte's dropdown-menu (MIT, `licenses/shadcn-svelte-LICENSE`) onto Bits UI's `DropdownMenu`:

```svelte
<Menu label="More actions">
	<MenuItem onSelect={() => rename()}>Rename</MenuItem>
	<MenuItem onSelect={() => duplicate()} disabled>Duplicate</MenuItem>
	<MenuSeparator />
	<MenuItem onSelect={() => remove()} tone="danger">Delete</MenuItem>
</Menu>
```

Menu props: `label` (the trigger's text, which names the menu), bindable `open`, `onOpenChange`, the trigger's `variant` (default `secondary`) and `size`, `side` (default `bottom`), `align` (default `start`), a `trigger` snippet in place of `label` (`label` still names the menu), `class` and a bindable `ref` to its root. MenuItem props: `onSelect` (the intent, fired once when the item is chosen; the menu then closes), `disabled` (skipped by the arrow keys, and choosing it fires nothing), `tone="danger"`, `textValue` (what typeahead matches when the contents aren't plain text), `class` and a bindable `ref`. The menu owns only whether it is open; what an item does is the app's.

The keyboard is Bits UI's menu pattern: Enter, Space or ArrowDown on the trigger opens it with the first item focused, the arrows move (and wrap), Home and End jump, typing a letter moves to the next item starting with it, Enter or Space chooses, Escape closes it with focus back on the trigger, and Tab closes it and moves on. The menu is a `menu` named by its trigger, holding `menuitem`s and `separator`s. It places itself as Popover does: floating in the Knead root's portal target (in place inside a modal `Dialog` or with no target), clear of the port's `bottomInset`, where the host offers `floatingPanels`; inline after its trigger, in normal flow, where it forbids them or doesn't say. Its entrance plays through core's motion module (a 120ms fade under `reduced`, nothing under `none`); closing is instant. Items read their menu through Bits UI's context, so they work in either placement.

## Drawer and BottomSheet

`Drawer` (root entry, or `@kneadui/core/drawer` with `BottomSheet`, `DrawerProps`, `DrawerCloseReason` and `DrawerSide`) is a modal panel docked to an edge, on Bits UI's `Dialog`:

```svelte
<Drawer
	label="Filters"
	title="Filters"
	description="Narrow the list."
	onclose={(reason) => log(reason)}
>
	<p>Show only what needs you.</p>
</Drawer>
```

Props: bindable `open`, `title` (the heading and accessible name), `description`, `side` (`bottom`, the default, `right` or `left`), `dismissible` (default `true`), `closeLabel`, `size` (`sm`, `md`, `lg`), `initialFocus`, `onclose(reason)`, `actions` (a footer snippet), `class`, and, when the app doesn't drive `open` itself, a built-in trigger `Button` from `label` or a `trigger` snippet (with its `variant`). `onclose` gets `escape`, `backdrop`, `close-button`, `programmatic` or `drag`.

Where the host offers `floatingPanels` it floats in the Knead root's portal target at `--knead-layer-drawer` over a blurred scrim (`--knead-scrim`, `--knead-scrim-blur`), on the floating layer, clear of the port's `bottomInset`, with focus moved inside, trapped, and returned to the opener on close; the page doesn't scroll behind it. Inside a modal `Dialog` it stays in that dialog, where it is still usable. Escape, a press on the scrim and the close button dismiss it when `dismissible`. It also drags toward its edge to dismiss: a drag starts on the handle or the header (never in the body, so scrolling never drags), the panel follows the finger, and a release past a quarter of the panel, or a fling, closes it. Under `full` it springs out (or back) with the house spring; under `reduced` it fades out in 120ms or snaps back; under `none` it jumps to its end state. A cancelled pointer or a policy change mid-drag leaves it fully open. Where the host forbids floating panels it opens inline, in place, as a region named by its title: no scrim, portal or focus trap, and its close button still closes it.

`BottomSheet` is `Drawer` with `side="bottom"`, keeping its props and its `data-knead="bottom-sheet"` hook (a drawer's own is `drawer`). A `drag` reason is new; its `onclose` still accepts a handler written for Dialog's reasons.

## Motion

Every Knead animation runs by one policy: `full`, `reduced` or `none`. Under `reduced` every movement becomes a 120ms opacity fade or an instant change (DESIGN.md); under `none` nothing animates. It comes from the nearest `ThemeProvider`, or, for an island with no provider, from the document root, `<html data-knead-theme data-motion="reduced|none">`; `data-motion` counts only beside `data-knead-theme`, the same marker `structure.css` matches. The system's reduced-motion query caps both. Opting the root in this way also applies `structure.css`'s base wiring and your theme's tokens to the whole page (`color-scheme`, text colour, font and accent), not only to the islands. Restrictions only tighten: a parent provider, the root or the system caps every descendant, and nothing forces `full`.

A separately mounted Svelte root (a `mount()` call, an Astro island) inside a provider's element has no provider context, so `motion.policy` and `motion.allowed` read the document root there. `play`, `animate` and the `transition` gate still hold still for an element inside any `[data-knead-theme][data-motion]` that is `reduced` or `none`, the same marker `structure.css` stills, so CSS and JavaScript agree. Neither reaches into a shadow root, so a custom element's shadow content needs its own `ThemeProvider`. The active animation targets and mounted `NumberFlow` elements also observe the actual DOM ceiling, so tightening an ancestor settles affected runs and prevents rolling numbers without settling unrelated roots. A lazily shared observer per document tracks marked-ancestor changes and same-document reparenting; subscriptions are removed when runs finish, components unmount, or an active target remains detached at observer delivery. Detached WAAPI runs stop; Motion runs settle at their latest target. Moving a target within the same mutation batch keeps its run owned. The context getters still describe the component's own policy.

`useMotion()` (from `@kneadui/core/motion` or the root entry; call it during component initialisation) hands the policy to your own animations:

```svelte
<script lang="ts">
	import { fly } from 'svelte/transition';
	import { useMotion } from '@kneadui/core/motion';
	const motion = useMotion();
	const reveal = motion.transition(fly);
</script>

{#if open}<div transition:reveal={{ y: 8 }}>…</div>{/if}
```

- `motion.policy`, `motion.allowed` (`policy === 'full'`) and `motion.fades` (`policy === 'reduced'`).
- `motion.values(element?)` reads the house motion values (DESIGN.md) from the theme's tokens as `element` computes them: `fast`, `medium`, `slow`, `stagger`, `ease`, the spring (`springDuration`, `springBounce`, `springCss`), `liftDuration`, `liftScale`, `jiggleSwing`, `jiggleAngle`, `longPress`, `dragThreshold` and `reflowDwell`. `readMotionValues()` and `houseMotion` (the defaults) are exported too.
- `motion.jiggle(element, index?)` is edit mode's jiggle, the one loop the module offers: ±`jiggleAngle` every `jiggleSwing`, offset per `index`, only under `full`. Stop it when edit mode ends; a tightening policy or unmount stops it too.
- `motion.transition(fn)` gates any `svelte/transition` or `svelte/animate` function: under `reduced` it becomes a 120ms opacity fade, under `none` it returns `{ duration: 0 }`. Svelte's own `introend` and `outroend` events then fire at once; they are Svelte's, not the module's, and never a success signal.
- `motion.play(element, keyframes, timing?)` runs WAAPI that never fills forwards (`fill: 'none'`, or `'backwards'` with a delay so the first keyframe shows during it), so keyframes must end at the CSS resting state; timing defaults to the element's computed `animation-duration` and `animation-timing-function`. Under `reduced` it plays only the keyframes' opacity, over 120ms (nothing when they set no opacity). It plays nothing under `none`, hidden, at a zero or unparsable duration, or with an invalid easing.
- `animate(motion, element, keyframes, options?)` from `@kneadui/core/motion/animate` runs Motion; without a `duration` or `type` it springs with the house spring. Under `reduced` the opacity fades over 120ms and everything else jumps to its target; under `none` everything jumps. `onComplete` and `onUpdate` are dropped, at the top level and in every per-value or `default` transition.
- `NumberFlow` from `@kneadui/core/motion/number-flow` is NumberFlow with `animated` off under `reduced` and `none` (a number changes at once), rolling over the slow duration on the house spring curve otherwise. It renders the formatted number as text on the server and until mounted, because NumberFlow's own server output does not hydrate; that text carries only the attributes you pass. It never forwards `onanimationsstart` or `onanimationsfinish`, and attachments (`{@attach}`) on it are deliberately not forwarded either, since they would reach the element and its animation events.

A new `play` run on an element the same instance already animates replaces the old one once it starts; Motion runs are not replaced, since Motion retargets overlapping properties itself. When the policy tightens mid-run (to `reduced` or `none`), everything the instance started ends at its latest target, and lifting a restriction replays nothing. A Motion run leaves the instance once Motion has finished it, or once later runs have taken over every value it animated, so retargeting on every pointer move holds at most one run per value. On unmount, the instance stops its `play` runs (they show the CSS resting state), completes its Motion runs at their latest target (an element it animated may outlive the component), and finishes the animations of gated Svelte-transition nodes, so Svelte still runs its own end steps; a Motion run started after unmount completes at once. Runs have `stop()` and `complete()` only: no promise, `then`, `finished` or completion callback, because a finished animation never confirms an operation. The root entry imports no engine.

## Public surface

Exports, props, events, `--knead-*` tokens and the `data-knead` / `data-part` attributes are public; class names are private. The recorded surface is in `public-surface.json`, and a test fails when a recorded name disappears.
