---
'@kneadui/core': patch
---

`WidgetBoard` gains edit mode with drag to reorder. Pass `onlayout` to offer it: the board then shows an Edit button, and holding a widget for half a second enters with that widget picked up. A drop sends one `{ kind: 'move', id, layout }` intent; the app saves the layout and sends it back in `layouts`. New optional props are `editing` (bindable), `header` (places the board's Edit and Done controls in the app's own header) and `leadLabel`. The `lead` snippet now receives `{ editing, folded }`; one without an argument still works. Haptics go through the host port and do nothing where the host has none. A board without `onlayout` behaves as before.
