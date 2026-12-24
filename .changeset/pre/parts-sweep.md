---
'@kneadui/core': patch
---

- A selected pill tab in `Tabs` keeps its whole shadow. The list is a scroll box only while its tabs don't fit.
- A page that uses `ThemeProvider desk` no longer shows a thin white line along its bottom edge in dark on a scaled screen.
- Entrances played through the motion module no longer hold content back. If the browser stops drawing frames, a widget board's tiles, a dialog, a toast and the rest show their final state shortly after the entrance should have ended.
- `Select`'s open options sit on their own layer, above a popover or a toast.
