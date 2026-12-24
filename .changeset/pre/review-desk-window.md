---
'@kneadui/core': patch
---

The ReviewDesk template can now fill a whole window without style overrides. New options: a resizable panel (`panelSize`, `onpanelsize`), a pinned heading (`panelTop`), answers that scroll themselves (`scrollAnswers`), pieces to leave out (`hide`), flush edges (`edges`), the width where the panel goes below (`columnBelow`), `height="fill"`, tools after the thumbnails and in one column (`toolsAfter`, `toolsInColumn`), links (`backHref`, a row's `href`), `rowActions`, `search` and `finishedTop`, plus `--knead-review-*` variables for sizes and colours. `ScrollArea` takes `tabStop`.

Two things change for every ReviewDesk. The thumbnails are one Tab stop: arrows, Home and End choose an item, and those keys no longer reach your own shortcuts from there. Words break only when one can't fit on a line by itself.
