---
'@kneadui/core': minor
'@kneadui/theme-knead': minor
---

Drawer: a modal panel docked to the bottom, right or left edge, on Bits UI's Dialog, on `@kneadui/core/drawer` and the root entry. It floats in the Knead root's portal target over a blurred scrim (the theme's new `--knead-scrim-blur`), clear of the host's bottom inset, drags toward its edge to dismiss (springing, fading or jumping by the motion policy), and opens inline as a labelled region where the host forbids floating panels. BottomSheet is now Drawer with `side="bottom"`, keeping its props, close reasons and `data-knead="bottom-sheet"` hook, and gaining the `drag` reason.

Theme: a new public token, `--knead-scrim-blur` (6px), sets how much the scrim behind a drawer blurs the page.
