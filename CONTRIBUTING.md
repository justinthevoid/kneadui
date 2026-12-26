# Contributing to Knead

Thanks for helping. Small fixes can go straight to a pull request. For a new part, a new prop or a change to the look, open an issue first so we can agree on it before you build it.

## Run it

You need [Bun](https://bun.sh) 1.4.4 or later and Node 24 or later.

```sh
bun install
bun run dev                     # the playground, http://127.0.0.1:5197
bun run reference:build         # the docs site, then:
bun run --cwd apps/docs serve   # http://127.0.0.1:4321
```

| Folder                 | What is in it                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `packages/core`        | The parts, templates, motion module and host port                                          |
| `packages/theme-knead` | The house look: `--knead-*` values and nothing else                                        |
| `packages/host`        | The ChatGPT, MCP Apps and Telegram adapters, and stubs of each host for tests              |
| `apps/docs`            | The docs site. Its [README](apps/docs/README.md) says how a page is made                   |
| `apps/showcase`        | The playground, the browser tests' pages, and an MCP server that shows Knead inside a host |
| `skills/knead`         | The skill for coding agents                                                                |

## Before you open a pull request

```sh
bun run build
bun run check
bun run lint
bun run check:single-copy
bun run test
```

The browser tests need Chromium once: `bun x playwright install chromium` in `apps/showcase`. To run one file, build first, then run `bun x playwright test <name>` there.

Add a changeset with `bun x changeset` when the change reaches one of the packages. Say what changed for the person using it.

## How Knead is built

- **Parts present, apps decide.** A part calls back with what the person asked for, and shows the outcome the app gives it. It never pretends something worked.
- **Values live in the theme.** A part reads `--knead-*` variables and holds no colour or size of its own.
- **Every stylesheet opens with** `@layer knead.structure, knead.theme, knead.host, knead.parts;` and puts its rules in its own layer.
- **Motion goes through** `packages/core/src/lib/motion`, so the motion policy always applies. A test fails on anything else.
- **Every part needs** a keyboard path, visible focus, a name for screen readers, and a state that works with no motion at all.
- **A new public name needs a docs page.** The docs build fails without one. After adding a prop or an export, run `bun run --cwd packages/core surface` (or `packages/host`, `packages/theme-knead`).
- **Test what a person would notice**, not how the code is arranged.

[The rules](apps/docs/rules.md) explain the reasons. Comments in the code cite them by number.

## Releases

Maintainers cut releases with `bun run release` on `main`. It checks everything, versions the changesets, and pushes a tag. GitHub Actions then publishes that tag to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers), so there is no npm token to keep.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
