# The rules Knead is built to

Comments in the code cite these by number (AD-5, AD-16). The docs site's rules page shows the ones a guide explains, read from this file, so keep the headings and the two labels as they are.

### AD-1 — The package reaches every app from one registry

- **Prevents:** vendored copies and per-app snapshots that drift apart.
- **Rule:** Every `@kneadui/*` package is published to one npm registry. Apps depend on a version range, and their lockfile pins the exact version. No app vendors, copies or commits a link to Knead's source.

### AD-2 — One monorepo, a few packages

- **Prevents:** a package for every part, and versions that have to be matched by hand.
- **Rule:** `@kneadui/core` holds the parts and templates, `@kneadui/host` the host adapters and `@kneadui/theme-knead` the house look. The docs and the showcase are private apps in the same workspace.

### AD-3 — One version for every package

- **Prevents:** `core` and `host` releases that don't fit together.
- **Rule:** All `@kneadui/*` packages share one version. From 1.0, a breaking change is a major bump.

### AD-4 — Parts present, apps decide

- **Prevents:** a part that fakes success, or two owners of one piece of state.
- **Rule:** A part emits intents and owns only its own presentation. The app's adapter owns confirmed state and every operation's outcome, and a pending intent stays visibly distinct from confirmed state.

### AD-5 — The host port lives in core; adapters live in host

- **Prevents:** each part or app writing its own ChatGPT, Claude or Telegram glue, and parts that can't reach the contract.
- **Rule:** Parts never touch `window.openai`, ext-apps or Telegram's WebApp. Core defines the port: its types, a Svelte context key, and a plain-web default. `@kneadui/host` implements it on ext-apps 2 and on Telegram Mini Apps. The port has five parts:
  - **Context:** theme, locale, the display modes the host lists, the current mode, and the container size, normalised as exact or a maximum, and measured when the host gives neither. One combined bottom inset covers the safe area plus the host's message box.
  - **Capabilities:** a closed list; an unknown capability means the fallback. It includes whether the host keeps view state between visits; where it doesn't, a saved layout comes from the app, never from the host alone.
  - **Actions:**
    - call a tool
    - send a message, or draft one where ChatGPT offers drafts
    - open a link
    - request a display mode (resolves to the mode granted)
    - update model context
    - download a file
    - report size
    - save view state, written as a merged patch where the host keeps state
    - give haptic feedback, where the host offers it (optional; a no-op elsewhere)
  - **Inbound events:** tool input, tool result, tool cancelled.
  - **Change events.**

### AD-6 — Check a capability, then use it; size from the host

- **Prevents:** layouts that break in one host, and features that fail silently where a host lacks them.
- **Rule:** A part checks a capability before using it and has a defined fallback, for example a floating panel becomes inline or a tab where the host forbids floating panels. Layout reads container size and the bottom inset from the host context, never from the window.

### AD-7 — One token namespace, three tiers

- **Prevents:** themes and parts reaching for raw colours and sizes, and two names for one idea.
- **Rule:** All public tokens are `--knead-*`.
  - Themes set only semantic tokens, `--knead-<role>-<property>`, for example `--knead-surface-raised`.
  - Parts read semantic tokens or their own component tokens (`--knead-<part>-<property>`), never raw values.
  - The elevation scale is `desk`, `resting`, `raised`, `floating`.
  - Host colours map into semantic tokens inside the host layer (AD-16), never inside a part.

### AD-8 — One motion policy, one way to animate

- **Prevents:** parts that ignore reduced motion, or engines fighting over one element.
- **Rule:** `@kneadui/core` owns the motion policy (`system`, `reduced`, `none`). Parts reach Motion, Svelte transitions, NumberFlow and Moving Icons only through core's motion module. The module applies the policy (NumberFlow's animation is switched off under `reduced` and `none`), survives interruption, and never signals an operation's success.

### AD-9 — Everything ships in the package

- **Prevents:** parts that break inside a host's sandbox.
- **Rule:** Icons, fonts, images and animations ship inside the packages. No CDN, no outside fetch, no WebAssembly.

### AD-10 — Dependencies point one way, one copy each

- **Prevents:** cycles, core growing host or app knowledge, and duplicate copies that split Svelte context or Bits UI's focus and layer stacks.
- **Rule:** Core never depends on host or any app.
  - The theme depends on nothing.
  - Core depends on the motion engines, the icon sets and `esm-env`, which keeps development-only warnings out of production builds; `svelte` and `bits-ui` are its peer dependencies.
  - Host depends on ext-apps, and peers on core at the same exact version.
  - An app resolves one copy of `svelte`, `bits-ui` and each `@kneadui` package.

### AD-14 — Theme and motion live on one document root

- **Prevents:** popovers, menus and toasts (portaled outside the themed element) and Astro islands losing the theme and reduced motion.
- **Rule:** Theme and motion state are attributes on one document-level Knead root. Core provides one portal target inside it, and every portaled part uses that target. A part with no Svelte provider above it, such as an Astro island, reads the root's attributes.

### AD-15 — A defined public surface, with aliases between majors

- **Prevents:** renames and rebuilds breaking apps that already run on Knead.
- **Rule:** The public surface is exports, props, events, `--knead-*` tokens, and the `data-knead` and `data-part` attributes. Class names are private.
  - A renamed public name keeps a working alias until the next major version.

### AD-16 — One cascade order

- **Prevents:** host or app styles silently overriding the house look (ChatGPT's host block removing depth), and Tailwind or Starlight layers colliding with Knead.
- **Rule:** Knead's CSS declares its layers in this order: `knead.structure`, `knead.theme`, `knead.host`, `knead.parts`, then the app's own styles. Host values replace colours only, never elevation or motion.

### AD-17 — Scoped CSS, no Tailwind inside Knead

- **Prevents:** parts that only render correctly in apps that run Tailwind.
- **Rule:** Parts ship scoped CSS on `--knead-*` tokens. No `@kneadui` package uses Tailwind. Apps may use it in their own layer.

### AD-20 — Bundles take only what they use

- **Prevents:** every engine and icon landing in every panel.
- **Rule:** Every part and engine has its own sub-path export. Icon takes imported icon components, not string names.

### AD-21 — One shared outcome type

- **Prevents:** a number or toast that animates a pending value as if it were done.
- **Rule:** Core defines one outcome type, `pending`, `confirmed` or `failed`. A part that shows a value or a result takes it, and never animates to a pending value as if it were confirmed.
