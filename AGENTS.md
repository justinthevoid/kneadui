# Knead UI

A Svelte 5 component system: `packages/core` (parts, templates, motion, host port), `packages/theme-knead` (the look), `packages/host` (ChatGPT, MCP Apps and Telegram adapters), `apps/docs` (the docs site), `apps/showcase` (playground and browser tests). Read `CONTRIBUTING.md` for the commands and the rules, `apps/docs/rules.md` for the reasons, and `DESIGN.md` for the look.

- `packages/core/src/lib` is the only source of the parts. Never edit `dist`, `.svelte-kit`, `public-surface.json` or the skill's `index.md` by hand.
- Use Svelte 5 runes, typed props and snippets. Core imports nothing from SvelteKit's `$app/*` and no host SDK.
- Parts emit intents and own only their presentation. Keep pending apart from confirmed.
- No raw colours or sizes in a part, no Tailwind in a package, and every stylesheet opens with the layer line.
- Animate only through `packages/core/src/lib/motion`, and leave a usable state when motion is off or interrupted.
- Keep native semantics, visible focus and keyboard access.
- A renamed or removed public name fails a test on purpose. Re-record it with `bun run --cwd packages/core surface` (or `packages/host`, `packages/theme-knead`) only when the change is meant.
- Before finishing: `bun run build`, `check`, `lint`, `check:single-copy` and `test`, and a changeset when a package changed.
