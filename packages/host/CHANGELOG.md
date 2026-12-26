# @kneadui/host

## 1.0.0

### Major Changes

- da6a15a: **Knead UI 1.0.** The parts, templates, tokens and host adapters are now stable.

  From here a renamed name keeps working until the next major version, and only a major version removes one.

  **Coming from a 0.1 preview?** The names kept through the previews are gone. The table under `0.1.0-next.17` in core's changelog lists each one and what to use. From `0.1.0-next.17`, nothing changes.

### Patch Changes

- Updated dependencies [da6a15a]
  - @kneadui/core@1.0.0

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

- Updated dependencies [7a24a26]
  - @kneadui/core@0.1.0-next.17

## 0.1.0-next.16

### Patch Changes

- Updated dependencies [d211711]
  - @kneadui/core@0.1.0-next.16

## 0.1.0-next.15

### Minor Changes

- aa55e7c: **MIT.** Every `@kneadui` package is now under the MIT license, with the text in `LICENSE`.

### Patch Changes

- Updated dependencies [aa55e7c]
- Updated dependencies [8ceb6a2]
- Updated dependencies [aa55e7c]
  - @kneadui/core@0.1.0-next.15

## 0.1.0-next.14

### Patch Changes

- Updated dependencies [2233a54]
- Updated dependencies [3f11049]
  - @kneadui/core@0.1.0-next.14

## 0.1.0-next.13

### Patch Changes

- 912bbf1: The widget board says a change is saved only when the app says so. `WidgetBoard` and `Home` take `layoutOutcome`, the shared `Outcome` of the last layout change, and word the reset's toast, a failure's toast and what is heard from it. Default words change: without `layoutOutcome` the toast says "Home reset" with no "Confirmed", and leaving edit mode says "Done editing." with no "Layout saved." A `Toast` record may leave out `outcome` (`ToastNotice`) when nothing was operated on.

  Also: `createWidgetBoardCache` keeps a reset's time and gives it back as `resetAt(form)`; picking a widget up while already editing gives a haptic too; and the host port gains the optional `holdSwipes()`, offered by the Telegram adapter from Bot API 7.7, so a drag can't close the app while the board is edited.

- 72aaf76: An inline card keeps its panels inside, in any host, and never takes its own height for the host's.

  - When the host reports the display mode `inline`, the port doesn't offer `floatingPanels`. Dialogs, sheets, drawers, menus, popovers, toasts and `Home`'s panels open in place in ChatGPT, Codex and other cards, as they did in Claude's. In full screen they float again, and what was open stays open. Claude's full screen still has none.
  - `host.height` is `undefined` in an inline card whose host gives none, where it was the card's own measured height. A list in a `Select` and the details of a `LiveActivity` no longer shrink to a share of the card.
  - The `plain-web` stub reports no display mode, as the plain web has no host to name one. `port.displayMode` still says `inline`.

- Updated dependencies [912bbf1]
- Updated dependencies [e06c4be]
- Updated dependencies [72aaf76]
- Updated dependencies [ca7c881]
- Updated dependencies [07d60de]
  - @kneadui/core@0.1.0-next.13

## 0.1.0-next.12

### Patch Changes

- Updated dependencies [223288f]
  - @kneadui/core@0.1.0-next.12

## 0.1.0-next.11

### Patch Changes

- Updated dependencies [22d955e]
  - @kneadui/core@0.1.0-next.11

## 0.1.0-next.10

### Patch Changes

- Updated dependencies [96c540f]
  - @kneadui/core@0.1.0-next.10

## 0.1.0-next.9

### Patch Changes

- Updated dependencies [a100183]
- Updated dependencies [7e177ab]
- Updated dependencies [5cba700]
- Updated dependencies [8be550a]
- Updated dependencies [6d8567a]
- Updated dependencies [5263f35]
- Updated dependencies [aeb9ac4]
  - @kneadui/core@0.1.0-next.9

## 0.1.0-next.8

### Patch Changes

- Updated dependencies [23b7d5e]
- Updated dependencies [8d74b0d]
  - @kneadui/core@0.1.0-next.8

## 0.1.0-next.7

### Minor Changes

- 3f3649d: Knead runs inside a Telegram Mini App. `connectTelegramHost()`, from `@kneadui/host/telegram` or `@kneadui/host`, maps Telegram's stable height, safe areas, theme and colours, Back button, haptics, links and CloudStorage view state onto the host port. It offers what the user's Telegram version supports, keeps view state in memory where CloudStorage isn't available, and never loads Telegram's script. The connection also gives the signed launch data, the insets on every side and the live height.

  The host port gains the `back` capability and `onBack(handler)`, which takes the host's Back button and returns the release. Only Telegram offers it; every other host reports it unsupported. An adapter may now hold view state in memory (`viewStateInMemory`), where `can('viewState')` stays `false`.

  `@kneadui/host/stubs` gains a `telegram` profile, `back()` on every stub, and `createTelegramStub()`, a stand-in for Telegram itself with its version gates and limits.

- 0c5655a: Tool results from `port.callTool()` and the `toolresult` event now keep the server's `_meta`, the data sent to the frame alone. `port.sendMessage()` takes a `title` with `draft: true`, which ChatGPT shows as the draft's label.

### Patch Changes

- Updated dependencies [9a28901]
- Updated dependencies [2c36f6a]
- Updated dependencies [2c53630]
- Updated dependencies [3f3649d]
- Updated dependencies [0c5655a]
  - @kneadui/core@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- Updated dependencies [863cff2]
- Updated dependencies [a7397d6]
- Updated dependencies [e94d05e]
  - @kneadui/core@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies [f17a0fa]
- Updated dependencies [9babdd4]
- Updated dependencies [3c07ec9]
- Updated dependencies [3adb3ec]
- Updated dependencies [978c254]
- Updated dependencies [160ef3b]
- Updated dependencies [5619742]
- Updated dependencies [25aa1a7]
- Updated dependencies [c15104b]
- Updated dependencies [e68e640]
- Updated dependencies [399e203]
- Updated dependencies [4ef05e6]
- Updated dependencies [c5d67bb]
- Updated dependencies [33b62eb]
- Updated dependencies [1ac9dcf]
  - @kneadui/core@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- Updated dependencies [d706473]
  - @kneadui/core@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- Updated dependencies [7bbf29a]
- Updated dependencies [ac09777]
- Updated dependencies [48b855d]
- Updated dependencies [3c1d646]
- Updated dependencies [d1a9aee]
- Updated dependencies [48ee265]
  - @kneadui/core@0.1.0-next.3

## 0.1.0-next.2

### Minor Changes

- 4f6960e: A widget in a host now takes the host's colours, not Knead's house browns, and keeps Knead's depth.

  **@kneadui/host.** The MCP Apps adapter maps the host's `styles.variables` (which ChatGPT sends, and sends again when the theme changes) onto Knead's colour roles: `--color-background-primary` to the page, `--color-background-secondary` to the muted surface, `--color-text-primary` and `--color-text-secondary` to text, `--color-border-primary` to the border, `--color-background-inverse` and `--color-text-inverse` to the primary button and its label, and `--color-ring-primary` to the focus ring.

  **@kneadui/core.** The host port gains `colors` (`KneadHostColors`, by role from the closed list `kneadHostColors`; `{}` where the host gives none), and an adapter's report may carry `colors`. Only a plain colour or `light-dark()` of two, at most 200 characters, is kept. A `ThemeProvider mode="host"` under an adapter's port now follows the host: its mode falls back to the port's theme when no `hostColorMode` is given, it sets `data-host-colors`, and it writes the colours as `--knead-host-*` for the host mapping. The host mapping (in `structure.css`, colours only) now applies there as well as under `host="chatgpt"`, falls back to neutral greys for any colour the host leaves out (light: page `#ffffff`, ink button `#1a1a1a`; dark: page `#212121`, button `#ececec`), and derives the card surfaces from the page so they step up toward white in both modes. Shadows, elevation, radius, type and motion stay the theme's.

  To check in an app: `host="chatgpt"`'s fallbacks changed (the page is now `#ffffff`, was `#f7f7f8`; the dark surfaces are mixed from `#212121`). On the plain web, `mode="host"` behaves as before.

- bced617: The MCP Apps adapter now carries out the host port, not just its context.

  **@kneadui/host.** `connectMcpAppsHost()` offers what the host reports once connected (nothing before, or without a host): `callTool` from `serverTools`, `sendMessage` from `message`, `draftMessage` from `message` plus ChatGPT's `experimental["openai/message"]`, `openLink`, `downloadFile`, `updateModelContext`, `requestDisplayMode` when the host and the frame share another mode, `reportSize` always, `viewState` where ChatGPT's `window.openai.setWidgetState` exists, and `floatingPanels` unless the host's name contains "claude". Every action goes through the frame's one ext-apps `App`; a host's `isError` answer to a message, link or download resolves `failed`. The host's tool input (partial and whole), results and cancellations reach `port.on(...)`. ChatGPT's additions are built in: drafts through `_meta["openai/message"]`, widget state through `window.openai`, and the connection's new `toolName` and `deepLink`. In ChatGPT fullscreen the port's `bottomInset` is at least 112 px, because ChatGPT reports 0 while its composer floats over the frame; the `chatgpt` stub now lists fullscreen only, a max 1992 × 996 size and that 112 px inset. Downloads go as MCP resource contents (text or base64 embedded at `file:///<name>`, `data:` URLs decoded, `http(s)` URLs linked; other URLs fail).

  **@kneadui/core.** A port made with `createKneadHost` keeps the latest `toolinput`, `toolresult` and `toolcancelled` and hands it once, on a microtask, to a listener added after it arrived, so a part that subscribes late still sees the current tool state.

  Nothing to change in apps: parts that check `port.can(...)` start getting the offers.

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

### Patch Changes

- Updated dependencies [252eed1]
- Updated dependencies [4f6960e]
- Updated dependencies [bced617]
- Updated dependencies [fc39316]
- Updated dependencies [5d619e4]
  - @kneadui/core@0.1.0-next.2

## 0.1.0-next.1

### Patch Changes

- Updated dependencies [efd1fdf]
  - @kneadui/core@0.1.0-next.1
