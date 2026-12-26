# @kneadui/core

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

### Patch Changes

- 8ceb6a2: Fixes found by running every test in Safari's engine and Firefox. In Safari, arrow keys now go round a segmented control or radio group, move a right-to-left slider the way it looks, and the menu key or Shift+F10 opens a widget's menu; a media frame grows with its fallback words; and a comparison that loses its wipe keeps the focused control on screen. In Firefox, a slider sends the same step again after the app refused it, and a drag called off with Escape stays called off. In every browser, a widget carried quickly to the lead goes back to its place, and Escape closes a widget's menu without leaving edit mode.

## 0.1.0-next.14

### Patch Changes

- 2233a54: The ReviewDesk template can now fill a whole window without style overrides. New options: a resizable panel (`panelSize`, `onpanelsize`), a pinned heading (`panelTop`), answers that scroll themselves (`scrollAnswers`), pieces to leave out (`hide`), flush edges (`edges`), the width where the panel goes below (`columnBelow`), `height="fill"`, tools after the thumbnails and in one column (`toolsAfter`, `toolsInColumn`), links (`backHref`, a row's `href`), `rowActions`, `search` and `finishedTop`, plus `--knead-review-*` variables for sizes and colours. `ScrollArea` takes `tabStop`.

  Two things change for every ReviewDesk. The thumbnails are one Tab stop: arrows, Home and End choose an item, and those keys no longer reach your own shortcuts from there. Words break only when one can't fit on a line by itself.

- 3f11049: While a board is being edited in Telegram, saving no longer lets swipes back on for a moment.

## 0.1.0-next.13

### Patch Changes

- 912bbf1: The widget board says a change is saved only when the app says so. `WidgetBoard` and `Home` take `layoutOutcome`, the shared `Outcome` of the last layout change, and word the reset's toast, a failure's toast and what is heard from it. Default words change: without `layoutOutcome` the toast says "Home reset" with no "Confirmed", and leaving edit mode says "Done editing." with no "Layout saved." A `Toast` record may leave out `outcome` (`ToastNotice`) when nothing was operated on.

  Also: `createWidgetBoardCache` keeps a reset's time and gives it back as `resetAt(form)`; picking a widget up while already editing gives a haptic too; and the host port gains the optional `holdSwipes()`, offered by the Telegram adapter from Bot API 7.7, so a drag can't close the app while the board is edited.

- e06c4be: - The README points to the docs site for `WeatherIcon`. Every part and template now has a page there.
  - The comments on `Card`'s `hueLabel` and `TrendCard`'s `value` no longer name a person or a private app.
- 72aaf76: An inline card keeps its panels inside, in any host, and never takes its own height for the host's.

  - When the host reports the display mode `inline`, the port doesn't offer `floatingPanels`. Dialogs, sheets, drawers, menus, popovers, toasts and `Home`'s panels open in place in ChatGPT, Codex and other cards, as they did in Claude's. In full screen they float again, and what was open stays open. Claude's full screen still has none.
  - `host.height` is `undefined` in an inline card whose host gives none, where it was the card's own measured height. A list in a `Select` and the details of a `LiveActivity` no longer shrink to a share of the card.
  - The `plain-web` stub reports no display mode, as the plain web has no host to name one. `port.displayMode` still says `inline`.

- ca7c881: - The word a critical `Meter` shows, such as "Low", reads at 4.5 to 1 on the desk too. It was 4.4 in light.
  - Links in the header and navigation of `Settings` take the theme's text colour, not the browser's blue.
- 07d60de: Floating toasts keep their whole shadow: the stack clips it only when it is too tall and has to scroll.

## 0.1.0-next.12

### Patch Changes

- 223288f: Close the gaps a real home had to patch. `LiveActivity`'s pill says who, what and the measured count, names an operation that has no count instead of saying "Progress unknown", and shortens long names; its details say each thing once. `HomeLead` takes `action`, a quiet button beside its heading, and `pinned` and `atLeast`, which keep a one-column lead short. `Card` takes `headerLayout="stacked"`, with the project over the title. Quiet buttons sit closer in the lead, so an item's actions keep to one row.

## 0.1.0-next.11

### Patch Changes

- 22d955e: - A selected pill tab in `Tabs` keeps its whole shadow. The list is a scroll box only while its tabs don't fit.
  - A page that uses `ThemeProvider desk` no longer shows a thin white line along its bottom edge in dark on a scaled screen.
  - Entrances played through the motion module no longer hold content back. If the browser stops drawing frames, a widget board's tiles, a dialog, a toast and the rest show their final state shortly after the entrance should have ended.
  - `Select`'s open options sit on their own layer, above a popover or a toast.

## 0.1.0-next.10

### Patch Changes

- 96c540f: Add the `Home` template, from `@kneadui/core/templates`: a header, a lead column, the `WidgetBoard` with its edit mode, and widgets that open into one detail at a time. The detail is a panel that grows from its tile, a bottom drawer on a phone, or a tab where the host forbids floating panels. `openTile` (bindable) lets the app open, close or follow it, and `extras` names other things it can open. `HomeLead` lists what needs attention and folds what doesn't fit into "+ N more". `Tabs` takes `keep`, for tabs whose panel should stay mounted while another is selected.

## 0.1.0-next.9

### Minor Changes

- 5cba700: Controls meet the needs of a rating screen that saves on every change.

  - **RadioGroup** takes `hideLabel`, `hideIndicator` (choices as boxes, without the circle) and `layout="stacked"` (the number above the label). With `activation="manual"` the arrow keys move focus without choosing, and Space or Enter chooses. Every choice's box now has `data-choice-value` with the option's plain value, in named groups too.
  - **Tooltip** passes `aria-pressed` and `buttonClass` to its button. `hideDisabledHint` keeps a disabled button's text out of sight and still speaks it. A button whose `text` only repeats its `label` is no longer described by it.
  - **Chip** takes `hideCheck`.
  - **StatusBadge** takes `class` and `hideState`. It no longer repeats a state the label already gives between separators, as in "Offline · on this device".
  - **SegmentedControl**'s docs show how to keep an app's letter shortcuts working while a segment has focus.

### Patch Changes

- a100183: Add the `Dashboard` template, from `@kneadui/core/templates`: a header and number or table tiles laid out for the host's container and kept clear of its bottom inset. Tiles take a quarter, half or all of a row, pair up in narrow containers and keep their order when their data changes. Opening a tile for its detail is not part of this release.
- 7e177ab: A `Dashboard` tile can open its detail. Give it a `detail` with a `label` and a `content` snippet, and the tile gets a button that opens a side drawer, the bottom drawer on a phone, or a region under the tile's row where the host forbids floating panels. `panel: 'popover'` uses a popover for short details. `openTile` (bindable) and `onOpenTileChange` let the app open, close or follow it, and `closeLabel` names the close button. Tiles without a `detail` are unchanged.
- 8be550a: Add the `ReviewDesk` template, from `@kneadui/core/templates`: a list, an item, a gallery and a finished view for judging pictures or videos one at a time. The app passes its media, rating controls, details and tools as snippets, and its own view, order and save state. The panel stands beside the picture in a wide container and the answers sit under it in a narrow one, with nothing under the host's bottom inset. The template saves nothing and binds no shortcuts, and says "Saved" only when the app does.
- 6d8567a: `WidgetBoard` gains edit mode with drag to reorder. Pass `onlayout` to offer it: the board then shows an Edit button, and holding a widget for half a second enters with that widget picked up. A drop sends one `{ kind: 'move', id, layout }` intent; the app saves the layout and sends it back in `layouts`. New optional props are `editing` (bindable), `header` (places the board's Edit and Done controls in the app's own header) and `leadLabel`. The `lead` snippet now receives `{ editing, folded }`; one without an argument still works. Haptics go through the host port and do nothing where the host has none. A board without `onlayout` behaves as before.
- 5263f35: `WidgetBoard`'s edit mode works without dragging. From the keyboard, Space picks a widget up and drops it, the arrow keys move it, S, M and L resize it and Delete hides it. A widget's context menu (right-click, the menu key, Shift+F10, or a mouse held still) offers the same, wherever the board can be edited. Each widget is named with its size and place, and a polite live region says each result once `layouts` shows it. No new props are needed. New: `MenuItem` takes `checked` for a choice in a group, and `Toast` takes `announce={false}` when the app already announces its results.
- aeb9ac4: `WidgetBoard`'s edit mode gains sizes, hiding, adding and reset. Each widget has an S, M and L control and a hide button; the header controls gain Add widget and Reset, and a reset can be undone for 8 seconds. `onlayout` now also receives the kinds `resize`, `hide`, `add`, `reset` and `undo`. After a reset, `id` is `undefined`; pass it back as `changed` as before. New: `createWidgetBoardCache(host)` and the type `WidgetBoardCache`, which cache the layouts under `knead.home` in the host's view state, or in browser storage on the plain web. Edit mode is no longer offered in a host that keeps no view state, and from an inline card Edit asks for fullscreen first.

## 0.1.0-next.8

### Minor Changes

- 23b7d5e: Controls meet the needs of a phone and a dense form.

  - **Touch targets.** SegmentedControl's segments and TextField's search Clear are at least 44px at touch density and under a coarse pointer. Parts read the new `--knead-target-size` floor from `structure.css`.
  - **Button** has a selected look for `aria-pressed="true"` and `aria-current`, in the look of a selected Chip. An app that already styles these attributes should drop its own rule, or both looks can show.
  - **Popover** takes `icon` and `iconOnly`; `label` becomes the trigger's accessible name.
  - **Fields.** An `error` that appears is announced once in every field, and TextField's border also follows `aria-invalid="true"`. `labelledBy` names TextField, TextArea, NumberInput, Select, Switch, Checkbox and FileInput by the app's own visible label.
  - **Checkbox** takes `layout="inline"`, `onLabel`, `offLabel`, `mixedLabel` and `hideState`.
  - **FileInput** marks a required picker with `aria-required`, opens from the app's button with `open()`, and takes `hidePicker`, `hideSelection` and `selectionLabel`. Its file list is a named group only once it holds files.

### Patch Changes

- 8d74b0d: Add `WidgetBoard` and `Widget`, from the root and from `@kneadui/core/widget-board`. The board fills the host's container above its bottom inset with 12 or 8 columns, or stacks on a phone. When room runs out it steps the least pressing widgets down in size, then restores them when room returns. It fits on open, on a layout edit and on a container resize, never on a data change. The app owns the layouts, the widgets' levels and what opening one does. The theme's board gaps are now 24px between columns and 20px between rows. Edit mode is not part of this release.

## 0.1.0-next.7

### Minor Changes

- 3f3649d: Knead runs inside a Telegram Mini App. `connectTelegramHost()`, from `@kneadui/host/telegram` or `@kneadui/host`, maps Telegram's stable height, safe areas, theme and colours, Back button, haptics, links and CloudStorage view state onto the host port. It offers what the user's Telegram version supports, keeps view state in memory where CloudStorage isn't available, and never loads Telegram's script. The connection also gives the signed launch data, the insets on every side and the live height.

  The host port gains the `back` capability and `onBack(handler)`, which takes the host's Back button and returns the release. Only Telegram offers it; every other host reports it unsupported. An adapter may now hold view state in memory (`viewStateInMemory`), where `can('viewState')` stays `false`.

  `@kneadui/host/stubs` gains a `telegram` profile, `back()` on every stub, and `createTelegramStub()`, a stand-in for Telegram itself with its version gates and limits.

- 0c5655a: Tool results from `port.callTool()` and the `toolresult` event now keep the server's `_meta`, the data sent to the frame alone. `port.sendMessage()` takes a `title` with `draft: true`, which ChatGPT shows as the draft's label.

### Patch Changes

- 9a28901: Add a `page` size to `Dialog`, up to 70rem by 47.5rem above the host's bottom inset, and an optional `origin`: a function returning the element the dialog opens from. A floating dialog grows from its origin on the house spring and returns to it on closing, with focus handed back at once. Reduced motion fades and none is instant. Without an origin, or when it is gone or hidden, Dialog opens and closes as before. Existing sizes, entrances and inline fallback are unchanged.
- 2c36f6a: Serialize view-state patches within one host port, rechecking capability and merging over the latest reported state at dispatch so overlapping whole-state writes cannot lose unrelated keys. Failed reads and writes return the existing failure result without blocking subsequent patches. Preserve literal JSON keys such as **proto** as own data properties. The shallow patch API is unchanged; independent host frames still require separate coordination.
- 2c53630: Release active motion runs when their target is detached even if the owning Svelte component stays mounted. WAAPI stops, Motion settles to its latest value, and same-document reparenting within one mutation batch preserves the run. Targets already detached at registration release after the registration microtask unless reattached or explicitly released first. No public API changes.

## 0.1.0-next.6

### Minor Changes

- 863cff2: Add a responsive Settings layout under `@kneadui/core/templates`. Callers supply section content, navigation, field controls and operation outcomes.
- a7397d6: Add MetadataList and CodeBlock as root exports and dedicated subpaths. Display exact owner-supplied facts and read-only text with explicit caller-owned copy intent.
- e94d05e: Add Toolbar, a named group that wraps caller-rendered actions while preserving native Tab order and stable action identity.

## 0.1.0-next.5

### Minor Changes

- f17a0fa: Extend Button with quiet and danger variants, imported icons and an accessible icon-only type contract. Add explicit caller-reported StatusBadge states and a separate subpath; retain legacy APIs and document Studio UI migration.
- 9babdd4: Rebuild controlled Chip and SegmentedControl on Bits UI, add labelled RadioGroup with numbered and abbreviated options, and expose separate package subpaths. Document Studio UI migration.
- 3c07ec9: Rebuild Tabs on Bits UI with its existing selection API and keyboard behavior, retain native Disclosure through hydration, and add individual package subpaths for both.
- 3adb3ec: Add Tooltip with an independently labelled trigger, scoped floating hints, keyboard and hover behavior, and visible inline fallback.
- 978c254: Qualify existing Meter, ResultReceipt, TaskSteps and ActionNotice for creative operation evidence. Keep legacy inputs, add explicit receipt and step states, preserve unknown progress and evidence boundaries, and export dedicated public part entry points.
- 160ef3b: Rebuild Dialog with Bits UI, shared host-aware presentation and adapter-owned confirmation outcomes; preserve existing props and close reasons.
- 5619742: Drawer: a modal panel docked to the bottom, right or left edge, on Bits UI's Dialog, on `@kneadui/core/drawer` and the root entry. It floats in the Knead root's portal target over a blurred scrim (the theme's new `--knead-scrim-blur`), clear of the host's bottom inset, drags toward its edge to dismiss (springing, fading or jumping by the motion policy), and opens inline as a labelled region where the host forbids floating panels. BottomSheet is now Drawer with `side="bottom"`, keeping its props, close reasons and `data-knead="bottom-sheet"` hook, and gaining the `drag` reason.

  Theme: a new public token, `--knead-scrim-blur` (6px), sets how much the scrim behind a drawer blurs the page.

- 25aa1a7: Add shared field framing, native TextArea, NumberInput and FileInput; owner-controlled Select, Switch and Checkbox; measured Slider and comparison behavior. Preserve existing component APIs, improve forced-color focus, native form and cross-engine compatibility, and qualify packed creative consumer compositions. Keep reported activity outcomes and overlapping link responses source-owned, including focus recovery when the final activity expires.
- c15104b: Add a host-aware Live Activity summary for adapter-owned progress and explicit outcomes, with stable multi-operation ordering, quarter announcements, and a confirmed-only presentation lifetime.
- e68e640: Add neutral MediaFrame and caller-authorized MediaComparison with labelled side-by-side fallback and accessible local reveal.
- 399e203: Add the adapter-owned shared Outcome type and Number component; roll only confirmed values, expose pending and failed states separately, and format through the host locale.
- 4ef05e6: Add a named, axis-aware ScrollArea for bounded detail regions, with Bits UI scrollbars and native keyboard, touch and wheel scrolling. Keep board tiles free of inner scrolling.
- c5d67bb: Add controlled semantic Table with native sorting intents, sticky detail headers, and loading/empty states. Preserve Skeleton and EmptyState props while aligning them with the house tokens and finite motion policy.
- 33b62eb: Add Toast, a controlled outcome-driven notification stack with keyboard actions, per-item lifetimes, persistent announcement channels, and host-aware floating or inline placement.
- 1ac9dcf: Add an outcome-aware Number path to TrendCard without parsing or breaking existing formatted values. Reuse Sparkline with a policy-aware once-per-mount history reveal and provide dedicated part exports.

## 0.1.0-next.4

### Minor Changes

- d706473: **Menu: a list of actions behind a button, by keyboard and screen reader.** `Menu`, `MenuItem` and `MenuSeparator` (root entry, or `@kneadui/core/menu` with `MenuProps`, `MenuItemProps` and `MenuSeparatorProps`) are ported from shadcn-svelte's dropdown-menu (MIT, `licenses/shadcn-svelte-LICENSE`) onto Bits UI's `DropdownMenu`, in the house look at floating elevation. Items emit `onSelect` intents; the menu owns only whether it is open. Enter, Space or ArrowDown opens it on the first item; the arrows move and skip disabled items, Home and End jump, typing finds an item, and Escape closes it with focus back on the trigger. It floats in the Knead root's portal target, clear of the host's bottom inset, where the host allows floating panels, and sits inline after its trigger where it doesn't. Its entrance runs through the motion module: a 120ms fade under `reduced`, nothing under `none`. `structure.css` gains one stacking order for floating parts, `--knead-layer-menu` (100) to `--knead-layer-dialog` (160) in steps of ten, and Popover now takes `--knead-layer-popover`.

## 0.1.0-next.3

### Minor Changes

- 7bbf29a: **DESIGN.md's colour.** theme-knead's colours become the house look's, in light and dark: one ink in three steps (`--knead-text`, new `--knead-text-secondary` and `--knead-text-tertiary`), hairline `--knead-border` and new `--knead-rule`, `--knead-surface-sunk` and `--knead-scrim`, Astryx Neutral's focus blue, the five tones with the tone colour as both edge and text (danger with its own wash and new `--knead-tone-danger-on`), and new tokens for the weather sky (`--knead-sky-top`), the Live Activity island (`--knead-island-*`) and edit mode (`--knead-edit-guide`). In dark mode the tone headers are washes of their tone. Iris sets the new names and lifts its dark tones to keep 4.5:1 on its lighter floors. Every old colour name keeps resolving (AD-15): `--knead-text-muted` follows `--knead-text-secondary`, `--knead-danger` the danger tone, and the primary button is now ink with desk-coloured letters. Core's host layer derives the new ink steps and lines from a host's text, and forced colours and higher contrast cover the new names. Parts read `--knead-text-secondary` (falling back to `--knead-text-muted`).
- ac09777: **Depth: a lit, grained desk and four elevation layers.** The house theme gains DESIGN.md's four layers in light and dark: `--knead-surface-{desk,resting,raised,floating}`, a two-part drop shadow `--knead-shadow-{resting,raised,floating}`, a top rim of light `--knead-rim-{resting,raised,floating}` (with a bezel in dark), the box-shadow a part reads `--knead-elevation-{resting,raised,floating}` (rim then shadow), a grain strength per layer `--knead-grain-{desk,resting,raised,floating}` with `--knead-grain-blend`, and the desk's light from the top left, `--knead-desk-light`. Core adds one still grain tile (`--knead-grain-tile`, an inline SVG under 1 KB, never animated), a `desk` prop on `ThemeProvider` that paints that provider as the lit, grained desk (use it on the provider that fills the page), and `'resting'` for `KneadElevation`; Card reads the new tokens and carries its layer's grain under its content. Under forced colours every surface is `Canvas` and shadows, rims, grain and the light are off.

  **In a host.** The host's page colour now becomes the raised surface, so a raised card is exactly the host's page; the desk, resting and floating layers keep the house's steps from it in the host's hue (ChatGPT light: desk `#ececec`, resting `#fafafa`, raised and floating `#ffffff`; dark: `#111111`, `#1a1a1a`, `#212121`, `#2a2a2a`). Shadows, rims, grain and the desk light stay the house's.

  **Upgrading.** Reading the old names still works until 1.0: `--knead-bg`, `--knead-surface`, `--knead-elevation-flat`, `--knead-elevation-flat-surface`, `--knead-elevation-raised-surface` and `--knead-elevation-floating-surface` each resolve to their new token, and `elevation="flat"` still works as the old name of `resting`. Writing them no longer does: Card and the desk read the new names first, so an app or theme that overrides an old name must now set the new one instead (`--knead-surface-desk`, `--knead-surface-resting`, `--knead-surface-raised`, `--knead-surface-floating`, `--knead-elevation-resting`, `--knead-elevation-raised`, `--knead-elevation-floating`). Values change too: the house desk is the warm stone `#eceae6` (was `#f1eee8`), dark surfaces are the new greys, and `--knead-elevation-flat` (resting) now has a small shadow. Add `desk` to the provider that fills your page to show the desk.

  **A sheen on each surface, a rail only for tones.** The light now also falls across each surface above the desk: `--knead-sheen-{resting,raised,floating}` (theme-knead) is a faint `linear-gradient(to bottom right, …)` of white over black, a touch lighter at the top left and deeper at the bottom right (about 2 to 3% lightness), that Card, TrendCard, Popover and the showcase's gallery tiles paint over their surface colour, under the grain. Being white over black it stays grey in a host, and a host never sets it; under forced colours it is `none`. A neutral Card has no coloured left stripe any more: its left border is the same 1px border as its other sides, and only the info, success, warning, danger and stale tones keep the 5px rail (stale dashed). TrendCard likewise keeps its rail only when stale. In a host the neutral and stale tones are greys from the host's muted text and raised surface, so nothing on a card is warm.

- 48b855d: **Icon: Lucide still, Moving Icons animated, silent unless labelled.** Core's `Icon` is public, on its own sub-path `@kneadui/core/icon` (`Icon`, `IconProps`) and the root entry. It draws an imported icon component: `@lucide/svelte/icons/<name>` holds still, and `@jis3r/icons/icons/<name>` with `animated` plays on its control's hover and keyboard focus, only while the motion policy is `full`; under `reduced` or `none` its own scoped rule stops every animation inside it, mid-play included. Without a `label` it is hidden from assistive technology; with one it is a single image named by the label, never by the icon's file name. Props: `icon`, `animated`, `label`, `size` (default 20), `strokeWidth` (default 2), `animate`, `class`. Core now depends on `@lucide/svelte` (ISC) and `@jis3r/icons` (MIT); add them to your app to import icons, one file each, never the barrels.

  **Dialog, Disclosure and PlayerQueue draw Lucide icons.** Their hand-drawn glyphs are now Lucide's `x`, `chevron-down`, `maximize`, `skip-back`, `play`, `pause`, `skip-forward`, `rotate-ccw` and `text-align-start`, at the same sizes; strokes are Lucide's 2 (were 1.8, and 3 for pause).

- 3c1d646: **DESIGN.md's motion, and reduced as quick fades.** theme-knead gains the motion values: `--knead-duration-medium` and `-slow`, `--knead-stagger`, the house `--knead-ease`, the spring (`--knead-spring-duration`, `-bounce`, `-css`), the lift, edit mode's jiggle, long press, drag threshold and reflow dwell; `--knead-duration-normal` follows medium (240ms, was 200ms), and the character variants set the new names. Under `reduced` every movement is now a 120ms opacity fade or an instant change instead of no animation: structure.css keeps only opacity transitions at 120ms, `motion.transition` fades, `play` plays only the opacity, and Motion's `animate` fades opacity and jumps the rest; NumberFlow stays instant. `none` is still. A tightening policy mid-run ends everything at its end state. `useMotion()` gains `fades`, `values()` and `jiggle()` (edit mode's one loop); `readMotionValues`, `houseMotion` and `MotionValues` are exported from `@kneadui/core/motion`. `animate` springs with the house spring when given no duration or type, and NumberFlow rolls over the slow duration.
- d1a9aee: **DESIGN.md's type, corners and spacing.** Core bundles Figtree (OFL-1.1) as one variable Latin woff2, loaded by `structure.css` with no outside request; its licence ships in `licenses/figtree-LICENSE`. theme-knead gains `--knead-font-sans` (Figtree first; `--knead-font-body` follows it), `--knead-font-numeric` (tabular figures), the type roles `--knead-type-<role>-{size,weight,tracking,leading}` on an 18px base at ratio 1.2 (15px at 40rem and narrower), the corner roles `--knead-radius-{inner,element,container,page,full}` (the old `sm`, `md`, `lg` and `pill` follow them), and DESIGN.md's page, card, widget, panel and board spacing (`--knead-space-page-*`, `-section-gap`, `-stack-gap`, `-card-pad-*`, `-widget-pad*`, `-panel-pad`, `--knead-board-*`); the density variants set the new names. Button, Card and Popover take them: buttons are pills labelled at the meta size, cards have container corners, title-size titles and DESIGN.md's card padding, and popovers have page corners. Parts are larger than before.
- 48ee265: **WeatherIcon: weather that plays three cycles, then rests.** Core bundles 186 of [Meteocons](https://github.com/basmilius/meteocons)' line weather icons (MIT), one module per condition at `@kneadui/core/weather/icons/<condition>`, and draws them with `WeatherIcon` (`@kneadui/core/weather` and the root entry; also `weatherConditions`, `WeatherCondition`, `WeatherIconDefinition`, `WeatherIconProps`). An icon plays three cycles of its slowest loop on arrival, on its control's hover or keyboard focus and when its `icon` changes, then rests on Meteocons' still icon; a trigger during a play doesn't restart it. Meteocons' endless SMIL loops are bounded at build time, so no icon ever loops. Under `reduced` or `none` it shows the still icon only. Without a `label` it is hidden from assistive technology; with one it is a single image named by it. It draws at 48px or more. On a light ground the line style's pale clouds take `--knead-weather-cloud` (default `#64748b`). Core ships Meteocons' license in `licenses/meteocons-LICENSE`.

## 0.1.0-next.2

### Minor Changes

- 252eed1: Button and Card reach the 1.0 standard, with the same look, markup and props as before.

  **Button** is now built on Bits UI's `Button.Root`. It still renders a `<button>` (Bits UI adds `data-button-root` and `tabindex="0"`), keeps every prop and its default `type="button"`, and gains a bindable `ref` to the element. Its prop type is exported as `ButtonProps`.

  **Card** gains `class`, a bindable `ref` to its `<section>`, and passes any other attribute (`id`, `data-testid`, ...) to the section; Card's own attributes, such as `data-knead` and `aria-labelledby`, still win. Its prop type is exported as `CardProps`.

  **Sub-paths.** `@kneadui/core/button` and `@kneadui/core/card` export each part on its own, the same components as the root entry; neither pulls in a motion engine. `@kneadui/core/card` also exports the `KneadCardTint`, `KneadElevation`, `KneadHue` and `KneadTone` types.

  **Upgrading.** `bits-ui` is now a required peer dependency. Install it beside core:

  ```sh
  bun add bits-ui@^2.21.0
  ```

  `bits-ui` 2.21 has its own required peer, `@internationalized/date` (^3.8.1). Bun, pnpm and npm 7+ install it automatically; add it by hand if your package manager reports it missing.

  Nothing else changes; existing `Button` and `Card` imports from `@kneadui/core` keep working.

- 4f6960e: A widget in a host now takes the host's colours, not Knead's house browns, and keeps Knead's depth.

  **@kneadui/host.** The MCP Apps adapter maps the host's `styles.variables` (which ChatGPT sends, and sends again when the theme changes) onto Knead's colour roles: `--color-background-primary` to the page, `--color-background-secondary` to the muted surface, `--color-text-primary` and `--color-text-secondary` to text, `--color-border-primary` to the border, `--color-background-inverse` and `--color-text-inverse` to the primary button and its label, and `--color-ring-primary` to the focus ring.

  **@kneadui/core.** The host port gains `colors` (`KneadHostColors`, by role from the closed list `kneadHostColors`; `{}` where the host gives none), and an adapter's report may carry `colors`. Only a plain colour or `light-dark()` of two, at most 200 characters, is kept. A `ThemeProvider mode="host"` under an adapter's port now follows the host: its mode falls back to the port's theme when no `hostColorMode` is given, it sets `data-host-colors`, and it writes the colours as `--knead-host-*` for the host mapping. The host mapping (in `structure.css`, colours only) now applies there as well as under `host="chatgpt"`, falls back to neutral greys for any colour the host leaves out (light: page `#ffffff`, ink button `#1a1a1a`; dark: page `#212121`, button `#ececec`), and derives the card surfaces from the page so they step up toward white in both modes. Shadows, elevation, radius, type and motion stay the theme's.

  To check in an app: `host="chatgpt"`'s fallbacks changed (the page is now `#ffffff`, was `#f7f7f8`; the dark surfaces are mixed from `#212121`). On the plain web, `mode="host"` behaves as before.

- bced617: The MCP Apps adapter now carries out the host port, not just its context.

  **@kneadui/host.** `connectMcpAppsHost()` offers what the host reports once connected (nothing before, or without a host): `callTool` from `serverTools`, `sendMessage` from `message`, `draftMessage` from `message` plus ChatGPT's `experimental["openai/message"]`, `openLink`, `downloadFile`, `updateModelContext`, `requestDisplayMode` when the host and the frame share another mode, `reportSize` always, `viewState` where ChatGPT's `window.openai.setWidgetState` exists, and `floatingPanels` unless the host's name contains "claude". Every action goes through the frame's one ext-apps `App`; a host's `isError` answer to a message, link or download resolves `failed`. The host's tool input (partial and whole), results and cancellations reach `port.on(...)`. ChatGPT's additions are built in: drafts through `_meta["openai/message"]`, widget state through `window.openai`, and the connection's new `toolName` and `deepLink`. In ChatGPT fullscreen the port's `bottomInset` is at least 112 px, because ChatGPT reports 0 while its composer floats over the frame; the `chatgpt` stub now lists fullscreen only, a max 1992 × 996 size and that 112 px inset. Downloads go as MCP resource contents (text or base64 embedded at `file:///<name>`, `data:` URLs decoded, `http(s)` URLs linked; other URLs fail).

  **@kneadui/core.** A port made with `createKneadHost` keeps the latest `toolinput`, `toolresult` and `toolcancelled` and hands it once, on a microtask, to a listener added after it arrived, so a part that subscribes late still sees the current tool state.

  Nothing to change in apps: parts that check `port.can(...)` start getting the offers.

- fc39316: **Popover**, on Bits UI's popover, with its own sub-path `@kneadui/core/popover` (`Popover`, `PopoverProps`) beside the root export. Its trigger is a Knead `Button`. Where the host port offers `floatingPanels` it floats in the Knead root's portal target, kept clear of the host's bottom inset; where the host forbids floating panels or doesn't say, it sits inline after its trigger, in normal flow. Escape, its close button, the trigger and an outside press close it, and focus returns to the trigger. Its entrance plays through core's motion module and holds still under `reduced` or `none`.

  **The Knead root's portal target.** The outermost `ThemeProvider` now renders one `<div data-knead="portal">` as its last child (`display: contents`, out of layout); nested providers render none. Portaled content carries its own provider's theme scope, so it keeps that provider's mode, host colours and motion policy. `ThemeProvider`'s props are unchanged.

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
