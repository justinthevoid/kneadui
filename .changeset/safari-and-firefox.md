---
'@kneadui/core': patch
---

Fixes found by running every test in Safari's engine and Firefox. In Safari, arrow keys now go round a segmented control or radio group, move a right-to-left slider the way it looks, and the menu key or Shift+F10 opens a widget's menu; a media frame grows with its fallback words; and a comparison that loses its wipe keeps the focused control on screen. In Firefox, a slider sends the same step again after the app refused it, and a drag called off with Escape stays called off. In every browser, a widget carried quickly to the lead goes back to its place, and Escape closes a widget's menu without leaving edit mode.
