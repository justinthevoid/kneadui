---
'@kneadui/core': minor
---

Button and Card reach the 1.0 standard, with the same look, markup and props as before.

**Button** is now built on Bits UI's `Button.Root`. It still renders a `<button>` (Bits UI adds `data-button-root` and `tabindex="0"`), keeps every prop and its default `type="button"`, and gains a bindable `ref` to the element. Its prop type is exported as `ButtonProps`.

**Card** gains `class`, a bindable `ref` to its `<section>`, and passes any other attribute (`id`, `data-testid`, ...) to the section; Card's own attributes, such as `data-knead` and `aria-labelledby`, still win. Its prop type is exported as `CardProps`.

**Sub-paths.** `@kneadui/core/button` and `@kneadui/core/card` export each part on its own, the same components as the root entry; neither pulls in a motion engine. `@kneadui/core/card` also exports the `KneadCardTint`, `KneadElevation`, `KneadHue` and `KneadTone` types.

**Upgrading.** `bits-ui` is now a required peer dependency. Install it beside core:

```sh
bun add bits-ui@^2.21.0
```

`bits-ui` 2.21 has its own required peer, `@internationalized/date` (^3.8.1). Bun, pnpm and npm 7+ install it automatically; add it by hand if your package manager reports it missing.

Nothing else changes; existing `Button` and `Card` imports from `@kneadui/core` keep working.
