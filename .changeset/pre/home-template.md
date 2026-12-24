---
'@kneadui/core': patch
---

Add the `Home` template, from `@kneadui/core/templates`: a header, a lead column, the `WidgetBoard` with its edit mode, and widgets that open into one detail at a time. The detail is a panel that grows from its tile, a bottom drawer on a phone, or a tab where the host forbids floating panels. `openTile` (bindable) lets the app open, close or follow it, and `extras` names other things it can open. `HomeLead` lists what needs attention and folds what doesn't fit into "+ N more". `Tabs` takes `keep`, for tabs whose panel should stay mounted while another is selected.
