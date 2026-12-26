---
'@kneadui/core': patch
'@kneadui/host': patch
'@kneadui/theme-knead': patch
---

**The old names are gone.** They were kept until 1.0, and this is the last step before it. Nothing else changed, so an app that already uses the new names needs no work.

An old token fails quietly: `var(--knead-bg)` now resolves to nothing. Search your app for the names on the left before you upgrade.

| Gone                                 | Use                                              |
| ------------------------------------ | ------------------------------------------------ |
| `BottomSheet`                        | `Drawer` with `side="bottom"`                    |
| `Dialog variant="sheet"`             | `Drawer` with `side="bottom"`                    |
| `Button variant="ghost"`             | `variant="quiet"`                                |
| `Card elevation="flat"`              | `elevation="resting"`                            |
| `@kneadui/core/theme.css`            | `@kneadui/core/structure.css`                    |
| `data-knead="bottom-sheet"`          | `data-knead="drawer"`                            |
| `--knead-bg`                         | `--knead-surface-desk`                           |
| `--knead-surface`                    | `--knead-surface-resting`                        |
| `--knead-elevation-flat`             | `--knead-elevation-resting`                      |
| `--knead-elevation-flat-surface`     | `--knead-surface-resting`                        |
| `--knead-elevation-raised-surface`   | `--knead-surface-raised`                         |
| `--knead-elevation-floating-surface` | `--knead-surface-floating`                       |
| `--knead-text-muted`                 | `--knead-text-secondary`                         |
| `--knead-danger`                     | `--knead-tone-danger-text`                       |
| `--knead-danger-surface`             | `--knead-tone-danger-surface`                    |
| `--knead-radius-sm`                  | `--knead-radius-element`                         |
| `--knead-radius-md`                  | `--knead-radius-container`                       |
| `--knead-radius-lg`                  | `--knead-radius-page`                            |
| `--knead-radius-pill`                | `--knead-radius-full`                            |
| `--knead-shadow-sm`                  | `--knead-shadow-resting` (a slightly new shadow) |
| `--knead-shadow-md`                  | `--knead-shadow-raised` (a slightly new shadow)  |
| `--knead-duration-normal`            | `--knead-duration-medium`                        |

`--knead-accent`, `--knead-accent-hover`, `--knead-on-accent` and `--knead-surface-muted` stay.
