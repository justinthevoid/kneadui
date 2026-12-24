---
name: Knead house look (Desk Light)
description: The look of @kneadui/theme-knead. A calm, lit desk with four layers of depth, light from the top left, a still film grain and purposeful motion.
colors:
  # Every colour has a light token and a "-dark" twin; light or dark follows the host.
  # Knead names (AD-7) are in the comments. Alpha colours are 8-digit hex.

  # Elevation surfaces
  desk: '#ECEAE6' # --knead-surface-desk: the page, warm stone
  desk-dark: '#111113'
  resting: '#FAF9F7' # --knead-surface-resting
  resting-dark: '#1A1A1D'
  raised: '#FFFFFF' # --knead-surface-raised
  raised-dark: '#222226'
  floating: '#FFFFFF' # --knead-surface-floating
  floating-dark: '#29292E'
  sunk: '#1C19140B' # --knead-surface-sunk: wells inside a surface (mini tiles, all-day row, machine chips)
  sunk-dark: '#FFFFFF0A'
  scrim: '#ECEAE68C' # --knead-scrim: behind a floating panel, with a 6px blur
  scrim-dark: '#08080A8C'

  # Lines
  border: '#1C191412' # --knead-border: hairline on resting surfaces
  border-dark: '#FFFFFF0F'
  rule: '#1C191414' # --knead-rule: dividers, tracks, dashed hour lines
  rule-dark: '#FFFFFF12'

  # Text tiers
  text: '#18181B' # --knead-text: titles, numbers
  text-dark: '#F2F2F3'
  text-secondary: '#18181BB8' # --knead-text-secondary: body
  text-secondary-dark: '#F2F2F3B8'
  text-tertiary: '#18181B9E' # --knead-text-tertiary: meta, times, labels
  text-tertiary-dark: '#F2F2F380'

  # Tones: four levels, each with a meaning
  tone-danger: '#C9303A' # --knead-tone-danger-edge / -text: "Needs you now"
  tone-danger-dark: '#FF705D'
  tone-danger-surface: '#FCE9EA' # --knead-tone-danger-surface: the wash at the top of the urgent card
  tone-danger-surface-dark: '#FF705D1C'
  tone-danger-on: '#FFFFFF' # text on the danger pill and button
  tone-danger-on-dark: '#1A0B08'
  tone-info: '#0068CC' # --knead-tone-info-*: "Your call", rain, the next event, live progress
  tone-info-dark: '#6D9CFE'
  tone-warning: '#9A5F00' # --knead-tone-warning-*: "Worth watching"
  tone-warning-dark: '#F1B467'
  tone-neutral: '#6B6B72' # --knead-tone-neutral-*: "Just so you know", asleep
  tone-neutral-dark: '#9A9AA2'
  tone-success: '#1E7D0A' # --knead-tone-success-*: online, all quiet
  tone-success-dark: '#64AF4C'
  focus: '#0074E2' # --knead-focus: Astryx Neutral's info blue
  focus-dark: '#6D9CFE'

  # The weather sky: the one atmospheric fill (top of the weather tile and panel only)
  sky-top: '#C7D3DE' # --knead-sky-top, fading to transparent by 78% of the tile
  sky-top-dark: '#24303D'

  # Live Activity island: dark in both modes, like the hardware it borrows from
  island: '#141416' # --knead-island-surface
  island-dark: '#050506' # told apart from the dark desk by its rim and shadow, not colour (1.08:1)
  island-text: '#F2F2F3' # --knead-island-text (16.5:1)
  island-text-secondary: '#F2F2F3AD' # --knead-island-text-secondary (8.0:1)
  island-accent: '#86AEFF' # --knead-island-accent: progress ring and count (8.3:1, 9.2:1 dark)
  island-track: '#FFFFFF29' # --knead-island-track: the unfilled part of a ring

  # Edit mode
  edit-guide: '#18181B24' # --knead-edit-guide: dashed grid cells and the drop placeholder
  edit-guide-dark: '#F2F2F324'
typography:
  # Figtree (OFL-1.1, bundled), as Astryx Neutral. Scale: 18px base x 1.2 on desktop, 15px base on the phone.
  # Numbers and times use tabular figures.
  eyebrow: { fontFamily: Figtree, fontSize: 15px, fontWeight: '650', letterSpacing: 0.16em }
  eyebrow-phone: { fontSize: 12.5px }
  date:
    {
      fontFamily: Figtree,
      fontSize: 53.7px,
      fontWeight: '500',
      letterSpacing: -0.01em,
      lineHeight: '1.05'
    }
  date-phone: { fontSize: 28.9px }
  headline: { fontFamily: Figtree, fontSize: 25.9px, fontWeight: '400', lineHeight: '1.3' }
  headline-phone: { fontSize: 18px }
  section: { fontFamily: Figtree, fontSize: 21.6px, fontWeight: '650' }
  section-phone: { fontSize: 18px }
  title: { fontFamily: Figtree, fontSize: 25.9px, fontWeight: '600', lineHeight: '1.2' }
  title-phone: { fontSize: 18px }
  body: { fontFamily: Figtree, fontSize: 18px, fontWeight: '400', lineHeight: '1.45' }
  body-phone: { fontSize: 15px }
  meta: { fontFamily: Figtree, fontSize: 15px, fontWeight: '450' }
  meta-phone: { fontSize: 12.5px }
  label: { fontFamily: Figtree, fontSize: 13.5px, fontWeight: '650', letterSpacing: 0.08em }
  label-phone: { fontSize: 11.4px }
  number-xl: { fontFamily: Figtree, fontSize: 92.9px, fontWeight: '300', letterSpacing: -0.03em }
  number-xl-phone: { fontSize: 49.1px }
  number-l: { fontFamily: Figtree, fontSize: 37.3px, fontWeight: '600', letterSpacing: -0.01em }
  number-l-phone: { fontSize: 24.1px }
  number-m: { fontFamily: Figtree, fontSize: 25.9px, fontWeight: '600' }
  number-m-phone: { fontSize: 21.6px }
rounded:
  inner: 8px # --knead-radius-inner: event blocks, chips inside tiles
  element: 12px # --knead-radius-element: wells, inputs, mini tiles, machine chips
  container: 20px # --knead-radius-container: cards, tiles, widgets
  page: 28px # --knead-radius-page: floating panels, sheets
  full: 9999px # pills: level pill, buttons, the island, the size control
spacing:
  page-top: 60px
  page-x: 96px
  composer-inset: 120px # ChatGPT's composer; the page's bottom padding is 148px
  section-gap: 40px # header to board
  board-columns: 12 # Needs you takes columns 1-4; widgets pack into 5-12
  board-rows: 4 # about 245px each at 2560x1440; the count follows the container height
  board-column-gap: 24px
  board-row-gap: 20px
  stack-gap: 16px # between Needs-you cards
  widget-pad: 28px # L; M and S use 22px 24px
  card-pad: 24px 28px
  panel-pad: 44px
  page-x-phone: 16px
  stack-gap-phone: 14px
  widget-pad-phone: 18px # L; M and S use 16px
components:
  surface-desk:
    {
      background: '{colors.desk}',
      light: 'radial-gradient(1700px 1000px at 16% -10%, #FFFFFFC7, transparent 62%)',
      light-dark: 'radial-gradient(1700px 1000px at 16% -10%, #FFFFFF0E, transparent 60%)',
      grain: '7%',
      grain-dark: '10%',
      grain-blend: multiply,
      grain-blend-dark: screen
    }
  surface-resting:
    {
      background: '{colors.resting}',
      shadow: '0 1px 1px #1C19140A, 0 2px 8px #1C19140D, inset 0 1px 0 #FFFFFFE6',
      shadow-dark: '0 1px 2px #00000066, 0 4px 14px #00000040, inset 0 1px 0 #FFFFFF0F, inset 0 0 0 1px #FFFFFF09',
      grain: '3.5%',
      grain-dark: '5%'
    }
  surface-raised:
    {
      background: '{colors.raised}',
      shadow: '0 2px 4px #1C19140D, 0 12px 32px #1C19141C, inset 0 1px 0 #FFFFFF',
      shadow-dark: '0 2px 4px #00000073, 0 14px 36px #00000073, inset 0 1px 0 #FFFFFF1A, inset 0 0 0 1px #FFFFFF0F',
      grain: '2.5%',
      grain-dark: '4%'
    }
  surface-floating:
    {
      background: '{colors.floating}',
      shadow: '0 8px 16px #1C191414, 0 36px 90px #1C191438, inset 0 1px 0 #FFFFFF',
      shadow-dark: '0 12px 24px #00000080, 0 44px 110px #0000009E, inset 0 1px 0 #FFFFFF21, inset 0 0 0 1px #FFFFFF14',
      grain: '2%',
      grain-dark: '3%'
    }
  motion:
    {
      fast: 120ms,
      medium: 240ms,
      slow: 420ms,
      stagger: 40ms,
      ease: 'cubic-bezier(.2,.8,.2,1)',
      spring: 'Motion spring, visualDuration 0.42s, bounce 0.12',
      spring-css: 'cubic-bezier(.2,.9,.3,1.06)',
      weather-cycles: 3,
      lift: 160ms,
      jiggle: '300ms per swing, 0.32deg, alternating, phase offset per widget',
      long-press: 500ms,
      drag-threshold: 6px,
      reflow-dwell: 110ms
    }
  card-needs:
    {
      surface: '{components.surface-resting}',
      radius: '{rounded.container}',
      padding: '{spacing.card-pad}'
    }
  card-urgent:
    {
      surface: '{components.surface-raised}',
      wash: 'linear-gradient(180deg, {colors.tone-danger-surface}, {colors.raised} 70%)',
      ring: '{colors.tone-danger} at 18%',
      title: '{typography.title} x 1.2'
    }
  card-fyi: { background: transparent, ring: '{colors.rule}', grain: none }
  widget:
    {
      surface: '{components.surface-resting}',
      radius: '{rounded.container}',
      padding: '{spacing.widget-pad}',
      sizes: 'L 4x2, M 4x1, S 2x1 board cells; a header strip only when the container forces it'
    }
  widget-hover: { surface: '{components.surface-raised}' }
  widget-lifted:
    { background: '{colors.raised}', shadow: '{components.surface-floating.shadow}', scale: 1.04 }
  widget-placeholder: { background: transparent, edge: '2px dashed {colors.edit-guide}' }
  widget-size-control:
    {
      surface: '{components.surface-floating}',
      radius: '{rounded.full}',
      selected: '{colors.text} with {colors.desk} letters',
      letters: '{colors.text-secondary}',
      position: 'centred on the bottom edge, half outside'
    }
  widget-hide:
    {
      surface: '{components.surface-floating}',
      size: 30px,
      icon: Lucide minus,
      position: 'top-left corner, 11px outside'
    }
  edit-cells:
    { edge: '1.5px dashed {colors.edit-guide}', radius: '{rounded.container}', span: '2x1' }
  level-pill:
    {
      background: '{colors.tone-danger}',
      text: '{colors.tone-danger-on}',
      radius: '{rounded.full}'
    }
  button-primary: { background: '{colors.text}', text: '{colors.desk}', radius: '{rounded.full}' }
  button-danger:
    {
      background: '{colors.tone-danger}',
      text: '{colors.tone-danger-on}',
      radius: '{rounded.full}'
    }
  button-quiet: { ring: '{colors.rule}', text: '{colors.text-secondary}', radius: '{rounded.full}' }
  island:
    {
      background: '{colors.island}',
      text: '{colors.island-text}',
      radius: '{rounded.full}',
      ring: 30px,
      ring-hole: 20px,
      shadow: '0 2px 4px #1C19141F, 0 10px 28px #1C19143D, inset 0 1px 0 #FFFFFF1A',
      shadow-dark: '0 2px 4px #00000080, 0 12px 30px #00000099, inset 0 0 0 1px #FFFFFF1A, inset 0 1px 0 #FFFFFF24',
      grain: none
    }
  island-mini: { size: 54px, size-phone: 44px }
  panel:
    {
      surface: '{components.surface-floating}',
      radius: '{rounded.page}',
      scrim: '{colors.scrim}',
      scrim-blur: 6px
    }
---

# Knead house look: Desk Light

How Knead looks, and why. `packages/theme-knead/theme.css` holds these values as `--knead-*` tokens, and comments in the code that name DESIGN.md mean this file. The screen it describes most is a personal home in a chat app's sidebar, the first thing Knead was drawn for; the Home and Dashboard templates come from it.

## Brand & Style

Knead's house look is a calm, lit desk. Things rest on it, the one thing that needs the person is raised toward the light, and anything opened floats above the rest. It is Astryx Neutral's look (Figtree, quiet greys, soft corners, the dark-mode rim of light) with Knead's touches: a real elevation scale, light falling from the top left, a still film grain, and motion that only moves when something changed.

Two moods are held together. **Living and glanceable** comes from the weather tile's sky and its animated icon, numbers that roll when they change, a now-line on the calendar, the island's progress ring, and widgets a person can pick up and move. **Precise and calm** comes from neutral surfaces, a strict grid, tabular numbers, and colour kept for meaning.

**Why this direction:**

- It starts from a proven base: the same type family and ratio, corner roles and dark-mode rim as Astryx Neutral, so a part ported from Astryx needs new values, not a rethink.
- It gives depth and hierarchy with four layers that read clearly in both modes, and one raised card per screen.
- It works where Knead has no desk of its own: an inline card in ChatGPT, Claude or Codex is a resting surface with its own grain and rim.
- Colour is kept for meaning, so it still says "look here".

## Colors

- **Surfaces climb toward the light.** Desk is a warm stone grey; resting is a shade off white; raised and floating are pure white in light mode. In dark mode each layer steps up in lightness (`#111113` → `#1A1A1D` → `#222226` → `#29292E`) so higher reads brighter, as if closer to a lamp. Card-to-desk contrast is subtle on purpose (1.14:1 light, 1.09:1 dark); the shadow and rim do the separating.
- **Text tiers.** Three steps of one ink: `{colors.text}` for titles and numbers, `{colors.text-secondary}` for body, `{colors.text-tertiary}` for meta, times and labels.
- **Tones are levels.** Danger for "Needs you now", info for "Your call", warning for "Worth watching", neutral for "Just so you know", success for online and "All quiet". A level always shows its words, never colour alone. Info blue also marks rain chance, the next event and progress, because each is "what's coming".
- **Project hues** are small dots before a project's name, never edges or fills.
- **The sky** (`{colors.sky-top}`) washes only the top of the weather tile and panel, overcast grey-blue in light and night blue in dark. It is the one decorative colour, and it follows the weather.
- **Widgets are not tinted.** Colour appears only where something needs the person, the next thing, progress, and the sky. No iOS-style tinted tiles.
- **The island is the one dark object in light mode.** It stands for the device rather than the desk, so it is near-black in both modes and has no grain; in dark mode its rim and shadow separate it from the desk.
- **Edit mode adds no colour.** Guides, placeholders and the size control are ink at low strength; the selected size is ink with desk-coloured letters, like the primary button.
- **Contrast checked** (WCAG 4.5:1 text, 3:1 graphics): body on resting 6.9:1 light / 8.6:1 dark; tertiary on resting 4.9:1 / 4.8:1 and on the desk 4.6:1 / 4.9:1; danger text on its wash 4.5:1; text on the danger pill 5.3:1 / 7.1:1; info 5.2:1 / 6.5:1; warning 5.0:1 / 9.5:1; neutral 5.0:1 / 6.2:1; success 5.0:1 / 6.4:1. Island text 16.5:1, its secondary 8.0:1, its accent 8.3:1 (9.2:1 dark); size-control letters 7.1:1 / 7.5:1; the danger line on the folded phone rail 5.0:1 / 6.4:1 (it sits on a resting surface because on the bare desk it would be 4.4:1).

## Typography

Figtree for everything, bundled with Knead (OFL-1.1). Astryx Neutral's ratio of 1.2 on an 18px base for the 2560-wide desktop, and a 15px base on the phone. Hierarchy is size first, then weight, then contrast: the date and the temperature are the largest things on the home, titles are semibold, body is regular in secondary ink, meta is small in tertiary ink.

| Role                                       | Desktop | Phone  | Weight                |
| ------------------------------------------ | ------- | ------ | --------------------- |
| Eyebrow ("GARDEN"), caps, wide tracking    | 15px    | 12.5px | 650                   |
| Date                                       | 53.7px  | 28.9px | 500                   |
| Headline sentence                          | 25.9px  | 18px   | 400, key words 600    |
| Section ("Needs you")                      | 21.6px  | 18px   | 650                   |
| Card title (urgent card x 1.2)             | 25.9px  | 18px   | 600                   |
| Body                                       | 18px    | 15px   | 400                   |
| Meta, times, island text                   | 15px    | 12.5px | 450 (island who: 700) |
| Tile label, log kind, caps                 | 13.5px  | 11.4px | 650                   |
| Temperature (L; M is 0.82x)                | 92.9px  | 49.1px | 300                   |
| Big number (S temperature is 1.25x at 400) | 37.3px  | 24.1px | 600                   |
| Detail number                              | 25.9px  | 21.6px | 600                   |
| Size control letters                       | 15px    | 12.5px | 700                   |

Numbers and times use tabular figures.

## Layout & Spacing

**Desktop (ChatGPT sidebar, drawn at 2560x1440).** A header (eyebrow, date, one headline sentence on the left; the Live Activity island centred at the top; "Updated" and the Edit button on the right), then the board. Nothing scrolls; the bottom `{spacing.composer-inset}` stays clear.

**The board** is `{spacing.board-columns}` columns by `{spacing.board-rows}` rows, with a 24px column gap and a 20px row gap. **Needs you** is pinned to columns 1-4 for the full height; it is not a widget. The other five tiles are widgets that pack into the 8x4 area on its right, in reading order, top-left first, with no holes:

| Size         | Cells    | At 2560x1440   | What it shows                                                                                   |
| ------------ | -------- | -------------- | ----------------------------------------------------------------------------------------------- |
| L            | 4 x 2    | 768 x 514      | The full tile                                                                                   |
| M            | 4 x 1    | 768 x 245      | One row: the headline numbers and the next thing                                                |
| S            | 2 x 1    | 368 x 245      | One glance: one number or one line                                                              |
| Header strip | 2 x half | automatic only | Label and count, when the container is too small even for S (Apple Weather's collapsed headers) |

What each widget shows at each size:

| Widget           | L                                                              | M                                                                                   | S                                                           |
| ---------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Weather          | Sky, icon, temperature, condition, rain chip, tonight, 8 hours | Sky, icon, temperature, condition, high and low; rain chip and tonight on the right | Icon, temperature, "Rain from 1 PM", the rain chance        |
| Today (calendar) | All-day row and the 9 AM to 9 PM ruler with the now-line       | All-day row and the next three events as rows, "in 18 min" on the next              | The next event, its time and "in 18 min", "3 more today"    |
| Projects         | Four mini tiles: number, delta, sparkline, status              | Four columns: name, number, status                                                  | Four lines: name and status                                 |
| Machines         | One row per machine with host and disk bar                     | Four chips: icon, name, status, disk                                                | "3 online", the one that isn't, four icons with status dots |
| Earlier today    | Four entries, two lines each                                   | Three entries, one line each, "4 · 1 more"                                          | The latest entry, "3 more since 6 AM"                       |

**Default layout:** Weather L and Projects L across the top; Today L under Weather; Machines M and Earlier today M stacked under Projects. That fills all 32 cells.

**Phone (390x844).** One column that scrolls: header (island on top), Needs you, then the widgets in the phone's own order. L and M span the full width; S is half width, so two sit side by side. Phone default: Weather L, Today L, Projects L, then Machines S beside Earlier today S. Panels become bottom sheets.

ChatGPT's sidebar measured 1748x1014 and 1992x996 on a PC. The board keeps 12 columns at 1360px wide or more and becomes 8 columns from 960 to 1359px (Needs you 4, widgets 4); the row count follows the height, at 168px per row or more.

## Elevation & Depth

Four layers, one light. The light falls from the top left: the desk carries a soft radial highlight there, and every surface above it has a one-pixel top rim of light (inset highlight). Shadows are two-part, a tight contact shadow and a soft ambient one, growing with height.

| Layer    | Used for                                                                           | Light                                                    | Dark                                                  | Grain (light / dark) |
| -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------- | -------------------- |
| Desk     | The page                                                                           | `#ECEAE6` with a top-left light                          | `#111113` with a faint light                          | 7% / 10%             |
| Resting  | Cards and widgets at rest                                                          | `#FAF9F7`, small contact and ambient shadow, white rim   | `#1A1A1D`, darker shadow, 6% white rim and 3.5% bezel | 3.5% / 5%            |
| Raised   | The one thing that needs the person now; a widget under the pointer or focus       | white, 12px/32px ambient shadow                          | `#222226`, 10% rim                                    | 2.5% / 4%            |
| Floating | Opened panels, popovers, sheets, toasts, the edit controls; a widget being dragged | white, 36px/90px ambient shadow over a 6px-blurred scrim | `#29292E`, 13% rim                                    | 2% / 3%              |

A widget being dragged takes the raised fill with the floating shadow and grows to 104%, so it reads as picked up off the desk; the slot it will land in is a dashed placeholder at desk level. The island sits outside the scale: a solid dark pill with its own shadow and no grain.

**Grain** is one static noise tile (an inline SVG turbulence, under 1 KB) laid over each layer: multiplied in light mode, screened in dark. It is strongest on the desk and fades as surfaces rise, so higher things look smoother and nearer. It never animates. **Host colours replace colours only, never elevation or grain** (AD-16).

## Shapes

Astryx's four corner roles, a little softer: `{rounded.inner}` for blocks inside a tile, `{rounded.element}` for wells, chips and mini tiles, `{rounded.container}` for cards, widgets and grid cells, `{rounded.page}` for floating panels and sheets. Pills (`{rounded.full}`) for buttons, the level pill, the island and the size control; the hide button and the island's second activity are circles.

## Components

| Component                   | What it looks like                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Needs-you card**          | Resting surface. Project dot and name top left, level label top right, title, "Since" time, body, then pill buttons.                                                                                                                                                                                                                                                                                                                                                                                        |
| **Urgent card**             | The only raised card: a danger wash fading down from the top, a faint danger ring, the title 1.2x larger, a danger "Since" time and a solid danger pill whose bell rings once when it arrives.                                                                                                                                                                                                                                                                                                              |
| **"Just so you know" card** | Drops to a quiet outline with no fill, title in body size.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Weather widget**          | Resting surface with the sky wash at the top. Tile label with icon; the Meteocons icon (128px at L, 104 at M, 76 at S) beside the temperature; the condition, high and low; a rain chip and tonight's line; an hourly strip of Lucide icons with rain chance in info blue when 40% or more. Raises on hover and opens into the weather panel.                                                                                                                                                               |
| **Today widget**            | All-day row in a sunk well, then a 9 AM to 9 PM ruler with dashed hour lines. Events are info-tinted blocks with a 3px info edge; the next one is a little brighter and says "in 18 min". The now-line is a danger-coloured line and dot with the time.                                                                                                                                                                                                                                                     |
| **Project mini tile**       | Sunk well: dot and name, big number, a small delta with an arrow (never green or red), a sparkline in secondary ink, and the project's status in its level colour.                                                                                                                                                                                                                                                                                                                                          |
| **Machines widget**         | One row per machine: Lucide device icon, name and host, a status dot and line, disk use as a thin bar. At M, four sunk chips.                                                                                                                                                                                                                                                                                                                                                                               |
| **Earlier today widget**    | A log, without colour. Each entry is time, kind (HANDLED, DONE, SNOOZED in small caps, tertiary), title in secondary ink, and the project's dot and name.                                                                                                                                                                                                                                                                                                                                                   |
| **Live Activity island**    | A dark pill centred at the top of the header: a 30px progress ring in the island accent, who (bold), what (secondary) and "14 of 40" in the accent. A second thing running shows as a 54px circle beside it with its own ring, the way the iPhone splits its island. Hidden when nothing runs. On the phone the "what" drops and the circle is 44px.                                                                                                                                                        |
| **Edit chrome**             | Only in edit mode. A floating size control (S, M, L) centred on the widget's bottom edge, half outside it; a 30px floating hide button (minus) on the top-left corner, half outside; a "Shrunk to fit" tag on the top edge when a widget is smaller than the person chose; dashed 2x1 cells on the desk behind the widgets; a "Stays first" tag with a pin beside the Needs-you heading. The header's right side becomes a one-line hint, "Add widget" (only when something is hidden), "Reset" and "Done". |
| **Weather panel**           | Floating, 1520x880, sky wash at the top: big icon and temperature, a one-sentence forecast, a temperature curve with rain bars and hourly icons, four detail wells each with a small picture (wind compass, humidity bar, sunset arc, feels-like marker) and the next five days. On the phone, a bottom sheet.                                                                                                                                                                                              |
| **Buttons**                 | Pills. Primary is ink on the desk colour; danger is the danger tone; quiet is an outline. They press to 97%. The Edit button is quiet, with Lucide's layout-grid icon and the word "Edit" (icon only is not enough on the desktop).                                                                                                                                                                                                                                                                         |

**Icons.** Lucide for UI and Meteocons for weather, both bundled (AD-9).

### Motion

Motion follows Knead's policy (AD-8): one root attribute holds `system`, `reduced` or `none` (AD-14), and `system` follows the operating system.

| Token   | Value                                                   | Used for                                                                                             |
| ------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| fast    | 120ms                                                   | Hover, press, quiet fades; the whole of `reduced`                                                    |
| medium  | 240ms                                                   | Scrim, popovers, closing a panel, edit chrome fading in                                              |
| slow    | 420ms                                                   | Tile grows into a panel, a number rolls, a card settles in, widgets reflow, a dropped widget settles |
| stagger | 40ms                                                    | Cards settling in on first load, once                                                                |
| ease    | `cubic-bezier(.2,.8,.2,1)`                              | Everything that does not spring                                                                      |
| spring  | Motion spring, 0.42s, bounce 0.12                       | Tile to panel, sheet settle, reflow, drop                                                            |
| lift    | 160ms, ease                                             | A widget picked up grows to 104%                                                                     |
| jiggle  | 300ms per swing, ±0.32°, alternating, offset per widget | Widgets while edit mode is on                                                                        |

What moves, and why: cards settle in once on load; a number rolls when its value changes; "Updated" refreshes with one turn of its icon; the island's ring and the now-line follow real time; the urgent bell rings once; a sparkline draws in once; a tile grows into its panel and shrinks back. **The weather icon plays three cycles on arrival, on hover or focus, and when the condition changes, then rests; it never loops, even while it rains.** In edit mode the widgets jiggle, the one loop allowed, because it means "you can move these" and it stops the moment the person taps Done; a picked-up widget lifts, the others slide to their new places with the spring, and a dropped widget settles into its slot. Nothing loops for decoration. Under `reduced`, everything becomes a quick fade or an instant change, the weather shows Meteocons' still set, and edit mode shows a dashed edge instead of the jiggle; under `none`, nothing moves except a dragged widget, which follows the finger because that is the input. An animation finishing never means an operation succeeded.

## Do's and Don'ts

| Do                                                          | Don't                                                                         |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Raise only the one thing that needs the person now          | Raise several cards; raised loses its meaning                                 |
| Let higher layers be lighter and smoother (less grain)      | Add grain to text or animate the grain                                        |
| Keep the light from the top left on every surface           | Mix light directions or drop the rim on one layer                             |
| Use colour for levels, the next thing, progress and the sky | Tint widgets, icons or numbers for decoration                                 |
| Move things only when their data changes or the person acts | Loop anything for decoration (the edit-mode jiggle is a mode, not decoration) |
| Open detail in a panel or sheet                             | Scroll the desktop home                                                       |
| Keep Needs you first and full height in every layout        | Let a rearranged layout push what needs the person down or off the screen     |
| Shrink a widget down the S/M/L ladder to fit                | Let a widget clip, scroll inside, or push the page into scrolling             |
| Let host colours replace Knead colours only                 | Let a host remove elevation, grain or motion                                  |
