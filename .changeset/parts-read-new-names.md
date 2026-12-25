---
'@kneadui/core': patch
'@kneadui/theme-knead': patch
---

**Four names stay in 1.0.** `--knead-accent`, `--knead-accent-hover`, `--knead-on-accent` and `--knead-surface-muted` were listed as old names, but nothing else sets an app's action colour or its quiet opaque fill. They are ordinary tokens now.

The parts read only the new names. The other old names still work until 1.0, so an app that reads one sees no change; an app that overrides one should set the new name instead. Small shadows and one hairline-shadowed panel now use the house's resting and raised shadows.
