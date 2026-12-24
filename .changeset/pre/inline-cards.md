---
'@kneadui/core': patch
'@kneadui/host': patch
---

An inline card keeps its panels inside, in any host, and never takes its own height for the host's.

- When the host reports the display mode `inline`, the port doesn't offer `floatingPanels`. Dialogs, sheets, drawers, menus, popovers, toasts and `Home`'s panels open in place in ChatGPT, Codex and other cards, as they did in Claude's. In full screen they float again, and what was open stays open. Claude's full screen still has none.
- `host.height` is `undefined` in an inline card whose host gives none, where it was the card's own measured height. A list in a `Select` and the details of a `LiveActivity` no longer shrink to a share of the card.
- The `plain-web` stub reports no display mode, as the plain web has no host to name one. `port.displayMode` still says `inline`.
