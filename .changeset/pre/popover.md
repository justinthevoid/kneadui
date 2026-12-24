---
'@kneadui/core': minor
---

**Popover**, on Bits UI's popover, with its own sub-path `@kneadui/core/popover` (`Popover`, `PopoverProps`) beside the root export. Its trigger is a Knead `Button`. Where the host port offers `floatingPanels` it floats in the Knead root's portal target, kept clear of the host's bottom inset; where the host forbids floating panels or doesn't say, it sits inline after its trigger, in normal flow. Escape, its close button, the trigger and an outside press close it, and focus returns to the trigger. Its entrance plays through core's motion module and holds still under `reduced` or `none`.

**The Knead root's portal target.** The outermost `ThemeProvider` now renders one `<div data-knead="portal">` as its last child (`display: contents`, out of layout); nested providers render none. Portaled content carries its own provider's theme scope, so it keeps that provider's mode, host colours and motion policy. `ThemeProvider`'s props are unchanged.
