---
'@kneadui/core': patch
---

`WidgetBoard`'s edit mode gains sizes, hiding, adding and reset. Each widget has an S, M and L control and a hide button; the header controls gain Add widget and Reset, and a reset can be undone for 8 seconds. `onlayout` now also receives the kinds `resize`, `hide`, `add`, `reset` and `undo`. After a reset, `id` is `undefined`; pass it back as `changed` as before. New: `createWidgetBoardCache(host)` and the type `WidgetBoardCache`, which cache the layouts under `knead.home` in the host's view state, or in browser storage on the plain web. Edit mode is no longer offered in a host that keeps no view state, and from an inline card Edit asks for fullscreen first.
