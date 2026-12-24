---
'@kneadui/theme-knead': minor
'@kneadui/core': minor
---

**DESIGN.md's colour.** theme-knead's colours become the house look's, in light and dark: one ink in three steps (`--knead-text`, new `--knead-text-secondary` and `--knead-text-tertiary`), hairline `--knead-border` and new `--knead-rule`, `--knead-surface-sunk` and `--knead-scrim`, Astryx Neutral's focus blue, the five tones with the tone colour as both edge and text (danger with its own wash and new `--knead-tone-danger-on`), and new tokens for the weather sky (`--knead-sky-top`), the Live Activity island (`--knead-island-*`) and edit mode (`--knead-edit-guide`). In dark mode the tone headers are washes of their tone. Iris sets the new names and lifts its dark tones to keep 4.5:1 on its lighter floors. Every old colour name keeps resolving (AD-15): `--knead-text-muted` follows `--knead-text-secondary`, `--knead-danger` the danger tone, and the primary button is now ink with desk-coloured letters. Core's host layer derives the new ink steps and lines from a host's text, and forced colours and higher contrast cover the new names. Parts read `--knead-text-secondary` (falling back to `--knead-text-muted`).
