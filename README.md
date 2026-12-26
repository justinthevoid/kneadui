# Knead UI

**Need UI? Knead UI.** Svelte 5 components and whole-screen templates with real depth, a little grain, and motion that means something. They work on the plain web and inside ChatGPT, Claude, Codex and Telegram.

<picture>
	<source media="(prefers-color-scheme: dark)" srcset=".github/assets/home-dark.webp" />
	<img alt="Knead's Home template: a card that needs attention beside a board of weather, calendar and project widgets" src=".github/assets/home-light.webp" />
</picture>

[Docs](https://knead.justinthevoid.com) · [Install](https://knead.justinthevoid.com/guides/install/) · [Contributing](CONTRIBUTING.md) · [Changelog](packages/core/CHANGELOG.md)

## What you get

- **Templates first.** Home, Dashboard, ReviewDesk and Settings are complete screens. Fill them with your data, or build your own from the parts.
- **Parts for real work.** Buttons, dialogs, menus, tables, forms, media players, charts and agent tasks, built on [Bits UI](https://bits-ui.com) for keyboard and screen reader behaviour.
- **A look of its own.** Four layers of elevation, light from the top left, a still film grain, light and dark. It is all `--knead-*` CSS variables in a separate theme package, so you can change it.
- **Motion with one switch.** Every part follows one policy: full, reduced or none. The system's reduced-motion setting is respected everywhere.
- **Honest outcomes.** Parts say what the person asked for. Your app says what happened, and a pending change never looks finished.
- **At home inside a host.** One small port covers size, theme and actions in ChatGPT, Claude, Codex and Telegram, with a fallback on the plain web.
- **No Tailwind needed.** Plain scoped CSS in cascade layers, so your own styles win without a fight.

## Install

```sh
bun add @kneadui/core @kneadui/theme-knead bits-ui
```

`npm install` and `pnpm add` work the same way. You need Svelte 5.40 or later.

```svelte
<script lang="ts">
	import '@kneadui/core/structure.css';
	import '@kneadui/theme-knead/theme.css';
	import { ThemeProvider } from '@kneadui/core';
	import { Button } from '@kneadui/core/button';

	let presses = $state(0);
</script>

<ThemeProvider desk mode="system">
	<Button variant="primary" onclick={() => presses++}>Pressed {presses} times</Button>
</ThemeProvider>
```

The [install guide](https://knead.justinthevoid.com/guides/install/) covers the rest, including the one line of CSS that keeps a starter's styles off the parts.

## Packages

| Package                                        | What it is                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| [`@kneadui/core`](packages/core)               | Every part and template, the motion module and the host port                            |
| [`@kneadui/theme-knead`](packages/theme-knead) | The house look, as CSS variables                                                        |
| [`@kneadui/host`](packages/host)               | Adapters for ChatGPT and other MCP Apps hosts, and for Telegram. Only needed inside one |

All three share one version. Keep them the same in your app. Knead follows [semantic versioning](https://semver.org): a renamed name keeps working until the next major version.

## With a coding agent

[`skills/knead`](skills/knead) is a skill that teaches Claude Code, Codex and similar agents to build screens from Knead's templates and parts. Copy the folder into your agent's skills folder.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how to run the repo, and [DESIGN.md](DESIGN.md) explains the look. To report a security problem, see [SECURITY.md](SECURITY.md).

## Credits

Knead stands on [Bits UI](https://bits-ui.com), [Motion](https://motion.dev), [NumberFlow](https://number-flow.barvian.me), [Lucide](https://lucide.dev), [Moving Icons](https://github.com/jis3r/icons), [Meteocons](https://github.com/basmilius/meteocons) and [Figtree](https://github.com/erikdkennedy/figtree). Its menu and tooltip began as ports from [shadcn-svelte](https://shadcn-svelte.com), and its look started from [Astryx](https://github.com/meta/astryx).

[MIT](LICENSE)
