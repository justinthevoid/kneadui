# @kneadui/host

Host adapters for `@kneadui/core/host`, Knead's host port, and a stub of each host for tests. There are two adapters: MCP Apps (`@modelcontextprotocol/ext-apps` 2), which ChatGPT and other MCP Apps hosts speak, and Telegram Mini Apps. This package is the only frame code that imports ext-apps or touches Telegram's `WebApp` (AD-5); parts read the port, never the SDK or the window.

[The hosts guide](https://knead.justinthevoid.com/guides/hosts/) is the short version of this page. The source is in [knead-ui](https://github.com/justinthevoid/kneadui), under the MIT license.

## Install

Only a frame that runs inside an MCP Apps host (ChatGPT, Claude, Codex) or a Telegram Mini App needs this package; a plain web page uses core alone.

```sh
# <version> is one release version, the same for all three (see CHANGELOG.md)
bun add @kneadui/core@<version> @kneadui/theme-knead@<version> @kneadui/host@<version>
bun add svelte bits-ui@^2.21.0
```

- **One version for every `@kneadui` package.** Host's peer on `@kneadui/core` is the exact release version, never a range, so the app resolves one copy of core (AD-10). Upgrade all three together.
- **Peers:** `svelte` (^5.40.0) for host and core, and core's `bits-ui` (^2.21.0). Host brings its own MCP dependencies (`@modelcontextprotocol/ext-apps` 2 and the MCP client and core it uses, plus `zod`).
- **Stylesheets:** import core's structure and a theme once, at the frame's entry, after declaring the app's layer order first (see [the layers guide](https://knead.justinthevoid.com/guides/layers/)):

```css
@layer reset, knead;
/* or, with Tailwind v4: @layer theme, base, knead, components, utilities; */
```

```ts
import '@kneadui/core/structure.css';
import '@kneadui/theme-knead/theme.css';
```

Host ships no CSS of its own: the host colour mapping is core's (`structure.css`, layer `knead.host`).

Each tarball holds `THIRD_PARTY_LICENSES.md` (the packages host pulls in, ext-apps among them, with their license texts, and the peers the app installs) and `CHANGELOG.md`, the release notes and upgrade steps for each version.

## Public surface

Host's public surface is its three entry points, `@kneadui/host`, `@kneadui/host/telegram` and `@kneadui/host/stubs`, and the names each exports, types included (AD-15). It has no components, tokens or data attributes of its own; the port's events and capability names are core's record. `public-surface.json` records the surface, and `tests/public-surface.test.ts` fails when a recorded name or entry disappears; a new name never fails it. Re-record it only as a deliberate step: `bun run --cwd packages/host surface`.

## The port

The port lives in core (`@kneadui/core/host`). Parts get it with `useKneadHost()`, which falls back to the plain-web default (`plainWebHost`) when no adapter is set; an app sets one with `setKneadHost(port)`. Every adapter, and every stub, builds its port with core's `createKneadHost(adapter)`, so the rules below hold everywhere. It has six parts:

- **Context:** `theme`; `locale` (the browser's when the host gives none, `en` on the server); `displayMode` and `displayModes` (unknown modes are dropped, `inline` when none is known, and the current mode is always listed); `width` and `height`, each `{ kind: 'exact' | 'max' | 'measured', px }` (what the host reports, else the frame's own viewport, measured and following resizes; `undefined` only on the server); one `bottomInset` (the safe area plus the host's message box); `viewState` (`undefined` where nothing keeps any); `colors`, the host's colours by role (below; `{}` where the host gives none).
- **Capabilities:** a closed list, `kneadHostCapabilities`: `callTool`, `sendMessage`, `draftMessage`, `openLink`, `requestDisplayMode`, `updateModelContext`, `downloadFile`, `reportSize`, `viewState` (the host keeps view state between visits), `floatingPanels`, `haptics`, `back` (the host has a Back button the app can take), `holdSwipes` (the host has swipes of its own that it can hold off). `port.can(name)` takes any string; a name outside the list, or one not offered, is `false`, and the part takes its fallback (AD-6).
- **Actions:** `callTool`, `sendMessage(text, { draft, title })` (`title` labels a draft, and is ignored on a sent message), `openLink`, `requestDisplayMode` (resolves to the mode granted, the current one when refused or not offered), `updateModelContext`, `downloadFile`, `reportSize`, `saveViewState(patch)` (merged over the current state, `undefined` removes a key, the whole written) and `haptic`. They never throw: a capability not offered resolves `{ ok: false, reason: 'unsupported' }`, a host that fails resolves `reason: 'failed'` with its message. `reportSize` and `haptic` are no-ops where not offered. An adapter whose host can't keep view state may hold it in memory instead: `viewState` and `saveViewState` then work until the page goes, while `can('viewState')` stays `false`.
- **Inbound events:** `port.on('toolinput' | 'toolresult' | 'toolcancelled', listener)`. Host tool events are one-shot, so the port keeps the latest of each kind and hands it, once and on a microtask, to a listener added after it arrived (unless it unsubscribed by then or a newer one reached it first). Only the latest, never a queue: a part that mounts late sees the current tool state, not its history. `close()` drops them.
- **Back:** `port.onBack(handler)` takes the host's Back button and returns the release. The button shows while anyone holds it, and a press reaches only the latest holder, so a panel opened over a view closes first. Take it in an `$effect` while there is somewhere to go back to. Where `back` isn't offered it does nothing, so keep a way back on the page.
- **Swipes:** `port.holdSwipes?.()` keeps the host's own vertical swipes, which close or minimize the frame, off until its release is called, and until every holder has released. Take it while something on the page is dragged. A no-op where not offered, and absent on a port from an older core. On Telegram it leaves alone swipes the app turned off itself before the hold; an app that changes that setting during one should hold the port instead. Swipes on Telegram's header still work.
- **Change events:** `port.on('change', listener)` gets `{ keys }`, the context keys (and `capabilities`) that changed, once per change. Every `on` returns its unsubscribe.

**Inline cards.** When the adapter reports the mode `inline`, the frame is a card in a conversation, as tall as its content (ChatGPT's and Claude's guidelines both say cards fit their content and don't scroll inside). So `floatingPanels` isn't offered there, whatever the adapter says, and `height` is `undefined` unless the host gave one. An adapter with no host around it leaves `displayMode` out: the port then says `inline` too, but measures the page and lets panels float.

The plain web offers `openLink` (a new tab, `noopener,noreferrer`), `downloadFile` (a temporary `<a download>`) and `floatingPanels`, and nothing else.

## MCP Apps

Connect once per frame, at the app's entry, and hand the port to the component tree:

```ts
import { mount } from 'svelte';
import { connectMcpAppsHost } from '@kneadui/host';
import App from './App.svelte';

const connection = connectMcpAppsHost({
	appInfo: { name: 'My widget', version: '1.0.0' },
	displayModes: ['fullscreen']
});
mount(App, { target: document.body, props: { connection } });
```

```svelte
<script lang="ts">
	import { ThemeProvider } from '@kneadui/core';
	import { setKneadHost } from '@kneadui/core/host';
	import type { McpAppsConnection } from '@kneadui/host';

	let { connection }: { connection: McpAppsConnection } = $props();
	setKneadHost(connection.port);
</script>

<ThemeProvider mode="host">...</ThemeProvider>
```

A `ThemeProvider mode="host"` under an adapter's port follows the host: its mode is `hostColorMode` when given, else the port's `theme`, and it writes the host's colours (below). `hostColorMode` still works as before; on the plain web (no adapter set) `mode="host"` follows the system, as it always has.

`connectMcpAppsHost()` returns:

- `port`: the host port, live (below).
- `reported`: the host context exactly as the host sent it, merged over its changes.
- `hostInfo`: the host's name and version once connected.
- `toolName`: the tool whose call opened the frame (`toolInfo.tool.name` in the host context), or `undefined`; live.
- `deepLink`: ChatGPT's deep link for the frame (`hostContext["openai/deepLink"].url`), only a path starting with `/` (not `//`), or `undefined`; live.
- `ready`: resolves `true` once connected, `false` with no host around the page or a host that didn't answer (logged once). It never rejects.
- `close()`: closes the connection and stops following `window.openai`.

A second call in the same frame returns the same connection: one `App` per frame, one `ui/initialize` (AD-13).

### Context

`theme`, `locale`, `displayMode`, `displayModes`, `width` and `height` (`exact` from `containerDimensions.width`/`height`, `max` from `maxWidth`/`maxHeight`, else measured) and `bottomInset` (the bottom safe area: MCP Apps carries no separate message-box height; in ChatGPT fullscreen, at least the composer clearance, below). `viewState` is ChatGPT's widget state (below).

### Colours

ChatGPT and other MCP Apps hosts send their colours as `hostContext.styles.variables` and send them again when the theme changes. The adapter maps these onto Knead's colour roles (`kneadHostColors` in `@kneadui/core/host`), passing strings on as given (`colorsOf` in `src/lib/map.ts`):

| Role            | From                           | Knead token                                                                               |
| --------------- | ------------------------------ | ----------------------------------------------------------------------------------------- |
| `bg`            | `--color-background-primary`   | `--knead-surface-raised` (the host's page colour; the desk and other layers step from it) |
| `surface-muted` | `--color-background-secondary` | `--knead-surface-muted`                                                                   |
| `text`          | `--color-text-primary`         | `--knead-text`                                                                            |
| `text-muted`    | `--color-text-secondary`       | `--knead-text-secondary`                                                                  |
| `border`        | `--color-border-primary`       | `--knead-border`                                                                          |
| `accent`        | `--color-background-inverse`   | `--knead-accent` (the primary button)                                                     |
| `on-accent`     | `--color-text-inverse`         | `--knead-on-accent`                                                                       |
| `focus`         | `--color-ring-primary`         | `--knead-focus`                                                                           |

Core's port keeps a value only if it is a plain colour (hex, a colour function with simple arguments, a named colour) or `light-dark(<plain>, <plain>)`, at most 200 characters; anything else is dropped. `port.colors` holds what is left, and a change to it alone fires one `change` naming `colors`. A provider following the host sets `data-host-colors` and writes each as `--knead-host-<role>` on its root, `light-dark()` resolved for its mode; core's host mapping (`structure.css`, layer `knead.host`) turns them into the tokens above. It changes colours only: shadows, elevation, radius, type and motion stay the theme's (AD-16). Tones and danger stay the theme's too.

What the host leaves out takes a neutral grey, never the house browns:

|                        | light                 | dark                  |
| ---------------------- | --------------------- | --------------------- |
| page (`bg`)            | `#ffffff`             | `#212121`             |
| `surface-muted`        | `#f2f2f2`             | `#2f2f2f`             |
| `text` / `text-muted`  | `#1a1a1a` / `#5e5e5e` | `#ececec` / `#b4b4b4` |
| `border`               | `#d9d9d9`             | `#4a4a4a`             |
| `accent` / `on-accent` | `#1a1a1a` / `#ffffff` | `#ececec` / `#1a1a1a` |
| `focus`                | `#0b63c9`             | `#6d9cfe`             |

With no `text-muted`, `--knead-text-secondary` is the host's `text` at 72%, and the greys above colour only the neutral and stale tones.

Hosts send one page colour, and it becomes the raised surface (`--knead-surface-raised`), the one the host's own content sits on, so a raised card reads as part of the host. The other layers keep the house's steps from it, in the host's hue: in light the floating surface is the same, resting mixes in 2% black and the desk 7.5%; in dark floating mixes in 4% white, resting 22% black and the desk 47%. Against ChatGPT's white and `#212121` that gives `#ececec` / `#fafafa` / `#ffffff` / `#ffffff` and `#111111` / `#1a1a1a` / `#212121` / `#2a2a2a` (desk, resting, raised, floating): the house's lightness steps in ChatGPT's greys. A host `surface` colour, when one is sent, is the resting surface. The steps are elevation, so they stay the house's (AD-16); so do the shadows, rims, grain, the sheen and the desk light (the sheen is white over black, so it stays grey on the host's surface). The neutral and stale tones take the host's greys as well, so nothing on a card is warm: their edge and text are the muted text (`--knead-text-secondary`), and their surface is a step off the raised surface (light: 4% and 6% black; dark: 6% and 4% white). `--knead-accent-hover` mixes 16% of the host's page colour (`--knead-surface-raised`) into the accent. The old `host="chatgpt"` prop applies the same mapping, with the fallbacks unless something sets `--knead-host-*`.

### What it offers

Nothing until connected: a frame with no host, or one whose host didn't answer, offers nothing, so every action resolves `unsupported` (a page with no host at all can use `plainWebHost`). Once connected, each offer comes from what the host reported:

| Capability           | Offered when                                                                                              | Carried out by                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `callTool`           | `hostCapabilities.serverTools`                                                                            | `app.callServerTool`; a tool's `isError` result is still `ok`                                                                                                                                                  |
| `sendMessage`        | `hostCapabilities.message`                                                                                | `app.sendMessage({ role: 'user', content: [{ type: 'text', text }] })`                                                                                                                                         |
| `draftMessage`       | `message` and `experimental["openai/message"]` (ChatGPT)                                                  | the same, plus `_meta: { "openai/message": { target: 'active', send: false } }`                                                                                                                                |
| `openLink`           | `hostCapabilities.openLinks`                                                                              | `app.openLink`                                                                                                                                                                                                 |
| `requestDisplayMode` | the host's `availableDisplayModes` and the frame's `displayModes` share a mode other than the current one | `app.requestDisplayMode`; the granted mode shows in the port at once. A mode the frame didn't declare resolves the current one without asking                                                                  |
| `updateModelContext` | `hostCapabilities.updateModelContext`                                                                     | `app.updateModelContext`                                                                                                                                                                                       |
| `downloadFile`       | `hostCapabilities.downloadFile`                                                                           | `app.downloadFile` with MCP resource contents: text, or a Blob as base64, embedded at `file:///<encoded name>`; a `data:` URL decoded and embedded; an `http(s)` URL as a `resource_link`; any other URL fails |
| `reportSize`         | always                                                                                                    | ext-apps' size-changed notification (`app.sendSizeChanged`)                                                                                                                                                    |
| `viewState`          | `window.openai.setWidgetState` is a function (ChatGPT)                                                    | `window.openai.setWidgetState(state)`                                                                                                                                                                          |
| `floatingPanels`     | not inline, nor in Claude                                                                                 | (no action)                                                                                                                                                                                                    |
| `haptics`            | never                                                                                                     |                                                                                                                                                                                                                |

A message, link or download the host answers with `isError: true`, or a request that fails, resolves `{ ok: false, reason: 'failed' }`; nothing throws.

Two rules go by the host's name, because ext-apps has no field for either:

- **Floating panels in full screen:** a host whose `hostInfo.name` contains "claude" (any case) forbids them (Claude's guidelines: "No floating panels" in full screen, which its side panel reports too). Other hosts keep them, as no ban is documented for them. No host has them in an inline card, by core's own rule below.
- **ChatGPT's composer clearance:** ChatGPT reports a bottom inset of 0 while its message box floats over a fullscreen frame (measured 2026-11-15). So when the name contains "chatgpt" (any case) and the display mode is fullscreen (a granted one too), the port's `bottomInset` is `max(reported bottom safe area, 112)` (`chatgptComposerClearance` in `src/lib/map.ts`: the desktop composer's ~90 px plus its margin, rounded up; it also clears the iPhone app's corner chat button). Inline ChatGPT frames keep the reported inset. Parts need no clearance of their own; story 9 measures the real composer.

### ChatGPT's additions

Written here, from what ChatGPT gives every MCP Apps frame, so no frame code needs OpenAI's own SDK (nothing imports `@openai/mcp-extensions/app`; a repo test fails if anything does):

- **Drafts:** `port.sendMessage(text, { draft: true })` puts the text in ChatGPT's message box, unsent, through `_meta["openai/message"]`. Add `title` to label it there (`openai/title` on the text).
- **Tool results:** `callTool` and `toolresult` carry the server's `_meta`, which ChatGPT gives the frame and not the model. It may hold one-use tokens, so keep it out of view state, messages and model context.
- **Widget state:** `port.viewState` reads `window.openai.widgetState` and follows ChatGPT's `openai:set_globals` events and the frame's own writes; `port.saveViewState(patch)` merges and writes the whole through `window.openai.setWidgetState`.
- **The opening tool and deep link:** `connection.toolName` and `connection.deepLink`.

### Inbound tool events

ext-apps' `toolinputpartial` (as `toolinput` with `partial: true`), `toolinput` (`partial: false`), `toolresult` and `toolcancelled` reach `port.on(...)`. Every listener on the `App` goes on before it connects, and the port replays the latest of each kind to listeners added later, so a tool result the host sends at initialize still reaches a part that mounts afterwards.

## Telegram

Connect once, at the Mini App's entry, and hand the port to the component tree with `setKneadHost(connection.port)`, as above:

```ts
import { mount } from 'svelte';
import { connectTelegramHost } from '@kneadui/host/telegram';
import App from './App.svelte';

const connection = connectTelegramHost();
await connection.ready; // the saved view state is there
mount(App, { target: document.body, props: { connection } });
```

`@kneadui/host/telegram` is this adapter alone; `@kneadui/host` exports it too, beside the MCP one.

**It loads nothing.** Where the page includes Telegram's script, the adapter reads its `window.Telegram.WebApp`. Without the script it uses the launch data in the page's URL and Telegram's own events, so a single-file Mini App needs nothing from the network. Connect before a router rewrites the URL's fragment. Knead never adds the script itself.

`connectTelegramHost()` tells Telegram the app is ready and opens it to its full height (`{ expand: false }` leaves the height alone). A second call returns the same connection; `close()` ends it. Outside Telegram (in a browser, even one with Telegram's script) the port keeps the plain-web context and offers nothing, `ready` resolves `false`, and that is logged once. Beside the port, the connection has:

- `hostInfo`: the Telegram app (`ios`, `android`, `tdesktop`, `web`…) and the Bot API version it supports.
- `initData`: the signed launch data, for the app's server to check. It signs the user in, so keep it out of parts and view state.
- `insets`: what to keep clear on every side, live. The port has only the bottom; the top matters once the Mini App is in Telegram's own fullscreen.
- `viewportHeight`: the height right now, live, while the user drags. The port's `height` is the stable one.

### Context

| Port                         | From Telegram                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| `theme`                      | `colorScheme`                                                                                    |
| `locale`                     | the user's `language_code` in the launch data                                                    |
| `displayMode`                | always `fullscreen`: a Mini App is a page of its own, not a card in a conversation               |
| `height`                     | `viewportStableHeight`, exact, so nothing refits during a drag; measured until Telegram says one |
| `width`                      | measured (Telegram gives none)                                                                   |
| `bottomInset`                | the bottom of `safeAreaInset` plus `contentSafeAreaInset` (8.0 and later; 0 before)              |
| `viewState`                  | CloudStorage, or memory (below)                                                                  |
| `colors.bg`                  | `section_bg_color`, else `bg_color`                                                              |
| `colors['surface-muted']`    | `secondary_bg_color`                                                                             |
| `colors.text`, `text-muted`  | `text_color`; `subtitle_text_color`, else `hint_color`                                           |
| `colors.border`              | `section_separator_color`                                                                        |
| `colors.accent`, `on-accent` | `button_color`, `button_text_color`                                                              |
| `colors.focus`               | `accent_text_color`, else `link_color`                                                           |

### What it offers

By the client's own version, so an old Telegram reports what it lacks instead of throwing:

| Capability       | Offered from                                | Carried out by                                                             |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| `openLink`       | Bot API 6.1                                 | `openLink`, for `http(s)` links in answer to a tap; any other scheme fails |
| `haptics`        | Bot API 6.1                                 | `HapticFeedback`: an impact, a notification or a selection change          |
| `back`           | Bot API 6.1                                 | `BackButton`                                                               |
| `viewState`      | Bot API 6.9, once CloudStorage has answered | `CloudStorage.setItem`, one JSON value under the key `knead-view-state`    |
| `holdSwipes`     | Bot API 7.7                                 | `disableVerticalSwipes`, then `enableVerticalSwipes`                       |
| `floatingPanels` | always                                      | (no action)                                                                |
| anything else    | never                                       |                                                                            |

**View state.** Telegram keeps it per user and bot, so it follows the user to their other devices, read when the Mini App opens. One value holds at most 4096 characters: a save past that resolves `failed` and the last state stays. Keep a record in the app's own server, and only what the user was looking at here. Until `ready`, saves resolve `unsupported`, so they can't overwrite a state not yet read. On a client before 6.9, or if CloudStorage fails or doesn't answer within 8 seconds, view state stays in memory for the visit.

The limits and versions are from [Telegram's Mini Apps documentation](https://core.telegram.org/bots/webapps), read 2026-12-21.

## Stubs

`@kneadui/host/stubs` stands in for each host Knead targets, so a test can run a part against every host without one: `kneadHostStubNames` is `chatgpt`, `claude-inline`, `claude-fullscreen`, `codex`, `telegram` and `plain-web`, and `kneadHostStubProfiles` holds what each reports and offers (some values are placeholders until the hosts are measured). It imports no host SDK.

```ts
import { setKneadHost } from '@kneadui/core/host';
import { createHostStub } from '@kneadui/host/stubs';

const stub = createHostStub('claude-fullscreen');
setKneadHost(stub.port); // during component setup
```

A stub records every action the port carries out in `stub.calls` (actions it doesn't offer never reach it) and lets the test drive it: `update(reportPatch)` changes the context live (`undefined` drops a field), `setCapabilities(patch)` changes the offers, `toolInput(args, partial?)`, `toolResult(result)` and `toolCancelled(reason?)` send the inbound events, `back()` presses the host's Back button, `respond(action, answer | Error)` sets what an action answers or makes it fail, and `close()` stops its events. `createHostStub(name, { report, capabilities })` lays overrides over the profile.

The showcase's plain-web site runs a test part through each stub at `/consumer/host?host=<name>` (`?host=none` for the plain-web default); its browser tests are `apps/showcase/tests/web/host-port.e2e.ts`.

`createTelegramStub()` stands in for Telegram itself, to run an app on the real adapter. `install()` it before the app connects; it puts a `WebApp` at `window.Telegram` that has Telegram's version gates and CloudStorage limits:

```ts
import { createTelegramStub } from '@kneadui/host/stubs';

const telegram = createTelegramStub({ version: '6.8', storage: sessionStorage });
const uninstall = telegram.install();
```

Then play Telegram's side: `setTheme(theme, params?)`, `setHeight(px, { stable })`, `setInsets({ safe, content })`, `pressBack()`, `setCloud('works' | 'fails' | 'silent')`; `calls` and `backShown` hold what the app asked for. The showcase runs the adapter over it at `/consumer/telegram` (`?version=6.0`, `?cloud=fails`, `?stub=none`); its browser tests, `apps/showcase/tests/web/telegram.e2e.ts`, also run the adapter over Telegram's events with no script.

The MCP Apps adapter itself is tested against ext-apps' `AppBridge` standing in for ChatGPT, Claude (inline and fullscreen), Codex and a bare host: `apps/showcase/tests/adapter.e2e.ts`, through the showcase's stub host page (`tests/harness`, `?host=bare|chatgpt|claude|codex&frame=probe`).
