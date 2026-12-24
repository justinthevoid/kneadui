---
'@kneadui/core': patch
---

A `Dashboard` tile can open its detail. Give it a `detail` with a `label` and a `content` snippet, and the tile gets a button that opens a side drawer, the bottom drawer on a phone, or a region under the tile's row where the host forbids floating panels. `panel: 'popover'` uses a popover for short details. `openTile` (bindable) and `onOpenTileChange` let the app open, close or follow it, and `closeLabel` names the close button. Tiles without a `detail` are unchanged.
