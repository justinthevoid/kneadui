---
'@kneadui/theme-knead': minor
'@kneadui/core': minor
---

**DESIGN.md's type, corners and spacing.** Core bundles Figtree (OFL-1.1) as one variable Latin woff2, loaded by `structure.css` with no outside request; its licence ships in `licenses/figtree-LICENSE`. theme-knead gains `--knead-font-sans` (Figtree first; `--knead-font-body` follows it), `--knead-font-numeric` (tabular figures), the type roles `--knead-type-<role>-{size,weight,tracking,leading}` on an 18px base at ratio 1.2 (15px at 40rem and narrower), the corner roles `--knead-radius-{inner,element,container,page,full}` (the old `sm`, `md`, `lg` and `pill` follow them), and DESIGN.md's page, card, widget, panel and board spacing (`--knead-space-page-*`, `-section-gap`, `-stack-gap`, `-card-pad-*`, `-widget-pad*`, `-panel-pad`, `--knead-board-*`); the density variants set the new names. Button, Card and Popover take them: buttons are pills labelled at the meta size, cards have container corners, title-size titles and DESIGN.md's card padding, and popovers have page corners. Parts are larger than before.
