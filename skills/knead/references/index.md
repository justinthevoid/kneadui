# Knead's templates, parts and tokens

<!-- Generated from core's public surface by scripts/knead-skill-index.mjs. Don't edit. -->

These are names only. The reference for each one is its types, where the comments say what a prop does. Read that file before you use it:

`node_modules/@kneadui/core/dist/components/<Name>.svelte.d.ts`

Knead's release when this was written: 0.1.0-next.16. A name here that the installed package lacks came in a later release.

The links go to Knead's docs site, where each page has a live example, a keyboard map and what every prop does. If a link doesn't open, the types are enough.

## Guides

- [Install Knead](https://knead.justinthevoid.com/guides/install/): Add the packages to an app and put one part on the page.
- [Theme an app](https://knead.justinthevoid.com/guides/theming/): One provider and one theme package, and how to change colours and sizes.
- [Override styles safely](https://knead.justinthevoid.com/guides/layers/): The order styles apply in, and what your app may change.
- [Run inside a host](https://knead.justinthevoid.com/guides/hosts/): Work in ChatGPT, Claude, Codex, Telegram and on the web, without code for each.
- [Move with care](https://knead.justinthevoid.com/guides/motion/): One motion setting for the whole app, and how to animate your own content.
- [Show what is true](https://knead.justinthevoid.com/guides/outcomes/): Parts ask and your app decides, with one type for waiting, done and failed.
- [Keep the bundle small](https://knead.justinthevoid.com/guides/bundle-size/): Import each part, engine and icon by its own path.

## Templates

Import from `@kneadui/core/templates`.

### Dashboard

- Start here: [the Dashboard recipe](dashboard.md)
- Props: `closeLabel` `header` `height` `onOpenTileChange` `openTile` `reserveBottomInset` `tiles`
- Also exported: `DashboardProps` `DashboardSpan` `DashboardTile` `DashboardTileDetail`
- Page: https://knead.justinthevoid.com/templates/dashboard/

### Home

- Start here: [the Home recipe](home.md)
- Props: `actions` `activity` `changed` `defaults` `detail` `editing` `extras` `eyebrow` `headingLevel` `headline` `layoutOutcome` `layouts` `lead` `leadLabel` `loading` `onOpenTileChange` `onlayout` `openTile` `text` `title` `widget` `widgets`
- Also exported: `HomeExtra` `HomeProps` `HomeText` `homeMore`
- Page: https://knead.justinthevoid.com/templates/home/

### HomeLead

- Start here: its types, `HomeLead.svelte.d.ts`
- Props: `action` `atLeast` `empty` `folded` `headingLevel` `item` `items` `loading` `onmore` `pinned` `summary` `title`
- Also exported: `HomeLeadItem`
- Page: https://knead.justinthevoid.com/templates/home/

### ReviewDesk

- Start here: [the ReviewDesk recipe](review-desk.md)
- Props: `actions` `answers` `backHref` `bulkActions` `canNext` `canPrevious` `canUndo` `columnBelow` `context` `current` `details` `edges` `filter` `filters` `finished` `finishedTop` `groups` `headingLevel` `height` `hide` `items` `notice` `onfilter` `onitem` `onnext` `onnotice` `onopen` `onpanelsize` `onplace` `onprevious` `onretry` `onretrysave` `onselect` `onselecting` `onshortcuts` `onundo` `onview` `panelSize` `panelTop` `phase` `place` `places` `reserveBottomInset` `rowActions` `save` `scrollAnswers` `search` `selected` `selecting` `shortcuts` `shortcutsOn` `stage` `status` `text` `thumb` `title` `tools` `toolsAfter` `toolsInColumn` `view`
- Also exported: `ReviewDeskProps` `ReviewDeskText` `ReviewFilter` `ReviewGroup` `ReviewItem` `ReviewNotice` `ReviewPanelSize` `ReviewPhase` `ReviewPiece` `ReviewPlace` `ReviewRow` `ReviewSave` `ReviewShortcut` `ReviewStatus` `ReviewView`
- Page: https://knead.justinthevoid.com/templates/review-desk/

### Settings

- Start here: its types, `Settings.svelte.d.ts`
- Props: `header` `headingLevel` `navigation` `reserveBottomInset` `sections`
- Also exported: `SettingsProps` `SettingsSection`
- Page: https://knead.justinthevoid.com/templates/settings/

## Parts

Import from the part's own entry, its name in kebab case: `TrendCard` from `@kneadui/core/trend-card`. The list after each name is its props.

- **[ActionNotice](https://knead.justinthevoid.com/parts/action-notice/)**: actions, description, title, tone
- **[Button](https://knead.justinthevoid.com/parts/button/)**: aria-label, aria-labelledby, busy, children, class, disabled, icon, iconOnly, label, ref, size, type, variant
- **[Card](https://knead.justinthevoid.com/parts/card/)**: actions, badge, children, class, elevation, headerLayout, headingLevel, hue, hueLabel, meta, ref, tint, title, tone, toneLabel
- **[Checkbox](https://knead.justinthevoid.com/parts/checkbox/)**: class, describedBy, description, disabled, error, hideLabel, hideState, id, label, labelledBy, layout, mixedLabel, offLabel, onLabel, onchange, outcome, readonly, required
- **[Chip](https://knead.justinthevoid.com/parts/chip/)**: class, disabled, hideCheck, label, marker, onremove, onselect, removeLabel, selected, size
- **[CodeBlock](https://knead.justinthevoid.com/parts/code-block/)**: class, copyLabel, label, maxHeight, oncopy, selectLabel, text
- **[Dialog](https://knead.justinthevoid.com/parts/dialog/)**: actions, cancelLabel, children, class, closeLabel, confirmLabel, description, dismissible, initialFocus, onclose, onconfirm, open, origin, outcome, size, title, variant
- **[Disclosure](https://knead.justinthevoid.com/parts/disclosure/)**: children, class, label, open, summary
- **[Drawer](https://knead.justinthevoid.com/parts/drawer/)**: actions, children, class, closeLabel, description, dismissible, initialFocus, label, onclose, open, side, size, title, trigger, variant
- **[EmptyState](https://knead.justinthevoid.com/parts/empty-state/)**: actions, class, description, icon, kind, title
- **[FileInput](https://knead.justinthevoid.com/parts/file-input/)**: accept, aria-describedby, aria-invalid, capture, chooseLabel, class, description, disabled, dropzone, emptyLabel, entries, error, hideLabel, hidePicker, hideSelection, id, label, labelledBy, multiple, onfiles, onremove, readonly, required, reselect, selectionLabel, thumbnail
- **[Icon](https://knead.justinthevoid.com/parts/icon/)**: animate, animated, class, icon, label, size, strokeWidth
- **[LiveActivity](https://knead.justinthevoid.com/parts/live-activity/)**: inline, label, records
- **[MediaComparison](https://knead.justinthevoid.com/parts/media-comparison/)**: aligned, candidate, candidateLabel, candidateRatio, candidateState, class, description, label, reference, referenceLabel, referenceRatio, referenceState, resetKey
- **[MediaFrame](https://knead.justinthevoid.com/parts/media-frame/)**: children, class, ratio
- **[Menu](https://knead.justinthevoid.com/parts/menu/)**: align, children, class, label, onOpenChange, open, ref, side, size, trigger, variant
- **[MetadataList](https://knead.justinthevoid.com/parts/metadata-list/)**: class, detail, emptyText, oncopy, rows, unknownText
- **[Meter](https://knead.justinthevoid.com/parts/meter/)**: class, description, hideLabel, high, highLabel, kind, label, low, lowLabel, max, min, optimum, size, value, valueText
- **[Number](https://knead.justinthevoid.com/parts/number/)**: format, label, outcome, prefix, size, suffix
- **[NumberInput](https://knead.justinthevoid.com/parts/number-input/)**: aria-describedby, aria-invalid, class, decreaseLabel, description, disabled, error, hideLabel, id, increaseLabel, label, labelledBy, max, min, name, onblur, onchange, oncommit, ondraft, oninput, onkeydown, readonly, required, resetKey, step, stepButtons, unit, value
- **[Popover](https://knead.justinthevoid.com/parts/popover/)**: align, children, class, closeLabel, icon, iconOnly, label, onOpenChange, open, ref, side, size, title, trigger, variant
- **[RadioGroup](https://knead.justinthevoid.com/parts/radio-group/)**: activation, class, disabled, hideIndicator, hideLabel, item, label, layout, name, onchange, options, orientation, value
- **[ResultReceipt](https://knead.justinthevoid.com/parts/result-receipt/)**: actions, class, compact, operationLabel, outcome, report, summary, verification
- **[ScrollArea](https://knead.justinthevoid.com/parts/scroll-area/)**: children, class, dir, label, maxHeight, orientation, ref, tabStop, viewportRef
- **[SegmentedControl](https://knead.justinthevoid.com/parts/segmented-control/)**: class, disabled, hideLabel, item, label, name, onchange, options, size, value
- **[Select](https://knead.justinthevoid.com/parts/select/)**: class, describedBy, description, disabled, error, hideLabel, id, label, labelledBy, onchange, options, outcome, placeholder, readonly, required
- **[Skeleton](https://knead.justinthevoid.com/parts/skeleton/)**: class, height, label, lines, variant, width
- **[Slider](https://knead.justinthevoid.com/parts/slider/)**: busy, class, disabled, formatValue, id, label, max, min, name, oncancel, oncommit, onpreview, resetKey, showLabel, step, value
- **[Sparkline](https://knead.justinthevoid.com/parts/sparkline/)**: animated, class, dashed, label, points
- **[StatusBadge](https://knead.justinthevoid.com/parts/status-badge/)**: class, hideState, label, state, tone
- **[Switch](https://knead.justinthevoid.com/parts/switch/)**: class, describedBy, description, disabled, error, hideLabel, id, label, labelledBy, offLabel, onLabel, onchange, outcome, readonly, required
- **[Table](https://knead.justinthevoid.com/parts/table/)**: caption, cell, class, columns, dir, emptyActions, emptyDescription, emptyTitle, loading, loadingLabel, maxHeight, onSortChange, rowKey, rows, sort
- **[Tabs](https://knead.justinthevoid.com/parts/tabs/)**: activation, class, keep, label, onchange, panel, tab, tabs, value, variant
- **[TaskSteps](https://knead.justinthevoid.com/parts/task-steps/)**: label, operationSteps, steps
- **[TextArea](https://knead.justinthevoid.com/parts/text-area/)**: aria-describedby, aria-invalid, class, description, disabled, error, grow, hideLabel, id, label, labelledBy, maxRows, minRows, placeholder, readonly, required, resize, rows, value, variant, wrap
- **[TextField](https://knead.justinthevoid.com/parts/text-field/)**: aria-describedby, aria-invalid, class, clearLabel, description, disabled, error, hideLabel, id, label, labelledBy, onclear, prefix, readonly, required, suffix, type, value, variant
- **[Toast](https://knead.justinthevoid.com/parts/toast/)**: announce, inline, label, onAction, onDismiss, records
- **[Toolbar](https://knead.justinthevoid.com/parts/toolbar/)**: action, actions, label
- **[Tooltip](https://knead.justinthevoid.com/parts/tooltip/)**: align, aria-pressed, buttonClass, class, delayDuration, disabled, hideDisabledHint, iconOnly, label, onclick, side, size, text, trigger, variant
- **[TrendCard](https://knead.justinthevoid.com/parts/trend-card/)**: change, empty, extra, format, label, layout, outcome, points, pointsLabel, prefix, stale, staleLabel, suffix, value
- **[WidgetBoard](https://knead.justinthevoid.com/parts/widget-board/)**: bottomSpace, changed, class, defaults, editing, header, height, label, layoutOutcome, layouts, lead, leadLabel, loading, onlayout, onopen, ref, widget, widgets

Import these from `@kneadui/core` itself:

- **[BottomSheet](https://knead.justinthevoid.com/parts/bottom-sheet/)**: actions, children, class, closeLabel, description, dismissible, initialFocus, onclose, open, size, title
- **[ContextSources](https://knead.justinthevoid.com/parts/context-sources/)**: disabled, empty, label, onselect, selected, sources
- **[MediaArtwork](https://knead.justinthevoid.com/parts/media-artwork/)**: alt, class, decorative, fallbackLabel, shape, size, src
- **[MediaIdentity](https://knead.justinthevoid.com/parts/media-identity/)**: actions, artworkAlt, artworkFallback, artworkSize, artworkSrc, class, current, currentLabel, heading, onopen, pending, selected, selectedLabel, showArtwork, subtitle, supporting, title, titleId
- **[MenuItem](https://knead.justinthevoid.com/parts/menu/)**: checked, children, class, disabled, onSelect, ref, textValue, tone
- **[MenuSeparator](https://knead.justinthevoid.com/parts/menu/)**: class
- **[PlayerQueue](https://knead.justinthevoid.com/parts/player-queue/)**: class, label, onintent, onpreview, queueHeader, queueOpen, state
- **[SeekControl](https://knead.justinthevoid.com/parts/seek-control/)**: busy, disabled, duration, explanation, formatValue, label, observedPosition, oncancel, oncommit, onpreview, rangeVisible, requestedPosition, requestedThumb, resetKey, unavailableLabel
- **[TaskComposer](https://knead.justinthevoid.com/parts/task-composer/)**: action, busy, canSubmit, children, disabled, hint, label, maxlength, oninput, onsubmit, placeholder, readOnly, value
- **[TaskPanel](https://knead.justinthevoid.com/parts/task-panel/)**: actions, children, description, eyebrow, status, title
- **[ThemeProvider](https://knead.justinthevoid.com/parts/theme-provider/)**: brand, character, children, class, density, desk, host, hostColorMode, hues, mode, motion
- **[WeatherIcon](https://knead.justinthevoid.com/parts/weather-icon/)**: class, icon, label, size
- **[Widget](https://knead.justinthevoid.com/parts/widget/)**: class, large, medium, size, small, strip

## Tokens for your own layout

- `--knead-space-…`: 1, 2, 3, 4, 5, 6, card-pad-block, card-pad-inline, page-x, stack-gap, widget-pad-compact-block, widget-pad-compact-inline
- `--knead-type-…`: body-leading, body-size, body-weight, date-size, date-weight, eyebrow-size, eyebrow-tracking, eyebrow-weight, headline-size, label-size, label-tracking, label-weight, meta-size, meta-weight, number-l-size, number-l-tracking, number-l-weight, number-m-size, number-m-weight, number-xl-size, number-xl-tracking, number-xl-weight, section-size, section-weight, title-leading, title-size, title-weight
- `--knead-font-…`: body, mono, numeric
- `--knead-text` and `--knead-text-…`: secondary, tertiary
- `--knead-surface` and `--knead-surface-…`: desk, floating, raised, resting, sunk
- `--knead-elevation-…`: floating, raised, resting
- `--knead-tone-…`: danger-edge, danger-on, danger-surface, danger-text, info-edge, info-surface, info-text, neutral-edge, neutral-surface, neutral-text, stale-edge, stale-surface, stale-text, success-edge, success-surface, success-text, warning-edge, warning-surface, warning-text
- `--knead-radius-…`: container, element, full, inner, page
- `--knead-border`, `--knead-rule`, `--knead-focus`
