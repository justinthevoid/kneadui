---
'@kneadui/core': patch
'@kneadui/theme-knead': patch
---

Add `WidgetBoard` and `Widget`, from the root and from `@kneadui/core/widget-board`. The board fills the host's container above its bottom inset with 12 or 8 columns, or stacks on a phone. When room runs out it steps the least pressing widgets down in size, then restores them when room returns. It fits on open, on a layout edit and on a container resize, never on a data change. The app owns the layouts, the widgets' levels and what opening one does. The theme's board gaps are now 24px between columns and 20px between rows. Edit mode is not part of this release.
