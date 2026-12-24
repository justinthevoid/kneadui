---
'@kneadui/core': minor
---

**Icon: Lucide still, Moving Icons animated, silent unless labelled.** Core's `Icon` is public, on its own sub-path `@kneadui/core/icon` (`Icon`, `IconProps`) and the root entry. It draws an imported icon component: `@lucide/svelte/icons/<name>` holds still, and `@jis3r/icons/icons/<name>` with `animated` plays on its control's hover and keyboard focus, only while the motion policy is `full`; under `reduced` or `none` its own scoped rule stops every animation inside it, mid-play included. Without a `label` it is hidden from assistive technology; with one it is a single image named by the label, never by the icon's file name. Props: `icon`, `animated`, `label`, `size` (default 20), `strokeWidth` (default 2), `animate`, `class`. Core now depends on `@lucide/svelte` (ISC) and `@jis3r/icons` (MIT); add them to your app to import icons, one file each, never the barrels.

**Dialog, Disclosure and PlayerQueue draw Lucide icons.** Their hand-drawn glyphs are now Lucide's `x`, `chevron-down`, `maximize`, `skip-back`, `play`, `pause`, `skip-forward`, `rotate-ccw` and `text-align-start`, at the same sizes; strokes are Lucide's 2 (were 1.8, and 3 for pause).
