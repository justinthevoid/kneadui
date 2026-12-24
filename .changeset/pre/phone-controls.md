---
'@kneadui/core': minor
---

Controls meet the needs of a phone and a dense form.

- **Touch targets.** SegmentedControl's segments and TextField's search Clear are at least 44px at touch density and under a coarse pointer. Parts read the new `--knead-target-size` floor from `structure.css`.
- **Button** has a selected look for `aria-pressed="true"` and `aria-current`, in the look of a selected Chip. An app that already styles these attributes should drop its own rule, or both looks can show.
- **Popover** takes `icon` and `iconOnly`; `label` becomes the trigger's accessible name.
- **Fields.** An `error` that appears is announced once in every field, and TextField's border also follows `aria-invalid="true"`. `labelledBy` names TextField, TextArea, NumberInput, Select, Switch, Checkbox and FileInput by the app's own visible label.
- **Checkbox** takes `layout="inline"`, `onLabel`, `offLabel`, `mixedLabel` and `hideState`.
- **FileInput** marks a required picker with `aria-required`, opens from the app's button with `open()`, and takes `hidePicker`, `hideSelection` and `selectionLabel`. Its file list is a named group only once it holds files.
