---
'@kneadui/core': minor
---

Controls meet the needs of a rating screen that saves on every change.

- **RadioGroup** takes `hideLabel`, `hideIndicator` (choices as boxes, without the circle) and `layout="stacked"` (the number above the label). With `activation="manual"` the arrow keys move focus without choosing, and Space or Enter chooses. Every choice's box now has `data-choice-value` with the option's plain value, in named groups too.
- **Tooltip** passes `aria-pressed` and `buttonClass` to its button. `hideDisabledHint` keeps a disabled button's text out of sight and still speaks it. A button whose `text` only repeats its `label` is no longer described by it.
- **Chip** takes `hideCheck`.
- **StatusBadge** takes `class` and `hideState`. It no longer repeats a state the label already gives between separators, as in "Offline · on this device".
- **SegmentedControl**'s docs show how to keep an app's letter shortcuts working while a segment has focus.
