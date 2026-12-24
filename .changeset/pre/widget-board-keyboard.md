---
'@kneadui/core': patch
---

`WidgetBoard`'s edit mode works without dragging. From the keyboard, Space picks a widget up and drops it, the arrow keys move it, S, M and L resize it and Delete hides it. A widget's context menu (right-click, the menu key, Shift+F10, or a mouse held still) offers the same, wherever the board can be edited. Each widget is named with its size and place, and a polite live region says each result once `layouts` shows it. No new props are needed. New: `MenuItem` takes `checked` for a choice in a group, and `Toast` takes `announce={false}` when the app already announces its results.
