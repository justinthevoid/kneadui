---
'@kneadui/core': minor
'@kneadui/theme-knead': minor
---

**The five starter hues have plain names:** `clay`, `rose`, `teal`, `violet` and `moss`, in `KneadStarterHue` and as `--knead-starter-hue-<name>`. Their colours are unchanged. An app that passes its own `hues` to `ThemeProvider` needs no change; one that used an old starter name passes that name and colour in `hues`, or takes a new one.
