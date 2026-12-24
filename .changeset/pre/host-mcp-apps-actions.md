---
'@kneadui/host': minor
'@kneadui/core': minor
---

The MCP Apps adapter now carries out the host port, not just its context.

**@kneadui/host.** `connectMcpAppsHost()` offers what the host reports once connected (nothing before, or without a host): `callTool` from `serverTools`, `sendMessage` from `message`, `draftMessage` from `message` plus ChatGPT's `experimental["openai/message"]`, `openLink`, `downloadFile`, `updateModelContext`, `requestDisplayMode` when the host and the frame share another mode, `reportSize` always, `viewState` where ChatGPT's `window.openai.setWidgetState` exists, and `floatingPanels` unless the host's name contains "claude". Every action goes through the frame's one ext-apps `App`; a host's `isError` answer to a message, link or download resolves `failed`. The host's tool input (partial and whole), results and cancellations reach `port.on(...)`. ChatGPT's additions are built in: drafts through `_meta["openai/message"]`, widget state through `window.openai`, and the connection's new `toolName` and `deepLink`. In ChatGPT fullscreen the port's `bottomInset` is at least 112 px, because ChatGPT reports 0 while its composer floats over the frame; the `chatgpt` stub now lists fullscreen only, a max 1992 × 996 size and that 112 px inset. Downloads go as MCP resource contents (text or base64 embedded at `file:///<name>`, `data:` URLs decoded, `http(s)` URLs linked; other URLs fail).

**@kneadui/core.** A port made with `createKneadHost` keeps the latest `toolinput`, `toolresult` and `toolcancelled` and hands it once, on a microtask, to a listener added after it arrived, so a part that subscribes late still sees the current tool state.

Nothing to change in apps: parts that check `port.can(...)` start getting the offers.
