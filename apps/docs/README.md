# Knead UI docs

The docs site: Astro and Starlight, with live examples as Svelte islands on the built packages. It has a page for every part and template, the guides, and a reference made from the packages.

```sh
bun run reference:build               # core, host, then the site, to apps/docs/dist/site
bun run --cwd apps/docs serve         # http://127.0.0.1:4321, in Cloudflare's own local runtime
bun run --cwd apps/docs test          # the reference, the coverage and the built site
bun run --cwd apps/docs test:e2e      # every page in a browser, by keyboard
```

## What is written and what is made

| What                                                       | Where                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Usage, keyboard maps, host notes                           | `src/content/docs/**/*.mdx`                                        |
| The live examples                                          | `src/components/*Example.svelte`                                   |
| Props, events, snippets, tokens, `data-part` values, types | Read from the built packages by `scripts/knead-reference.mjs`      |
| What a prop is for, when the package has no comment on it  | `notes` at the top of a page, or `src/reference/common-notes.json` |
| Names on their way out, and what replaces them             | `packages/core/old-names.json`                                     |
| The rules a guide cites                                    | `rules.md`                                                         |

A note for a prop that the package already describes fails the build, so there is one source.

## The site around the pages

The look is Knead's own: `src/styles/site.css` maps Starlight's variables to `--knead-*`, and `src/components` replaces its header, page title, hero and footer.

| What                                | Where                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------ |
| The home page                       | `Hero.astro` and `Landing.astro`, with the demos in `src/home`           |
| The parts gallery and the templates | `src/pages`, drawn from the same examples as the pages                   |
| The repository, install line, nav   | `src/site.ts`                                                            |
| `/<page>.md` and `/llms.txt`        | `markdown.mjs`, from the finished HTML, so the generated reference is in |

## A new part

1. Add `src/content/docs/parts/<name>.mdx` with a `group`, and an example in `src/components`.
2. Add what to press to `tests/keyboard.ts`.
3. Run `bun run --cwd packages/core surface`, which also puts the page's link in the skill's index.

`astro build` fails and lists the names when a public export, prop, token, entry or `data-part` value has no page, or a part's page has no example, keyboard map or host notes.

## The address

`site.json` says two things:

- `base` is the site's address, for the sitemap, the canonical links and the deploy. It is empty until the site has one.
- `public` says whether anyone can open the site. While it is `false`, the site sits behind a sign-in, tells search engines to stay away, and the skill's index names each page by its path, because an agent can't open it. With `true`, the index links to the pages.

After changing `public`, run `node scripts/knead-skill-index.mjs --write`.

## Styles

`src/styles/layers.css` declares Knead's layers before Starlight's, so a Starlight rule wins over a part's. `integration.mjs` keeps Starlight's reset out of the examples and off anything Knead renders, and `not-content` keeps its prose styles out. `src/components/ThemeProvider.astro` puts Knead's root attributes on `<html>`, so examples follow the site's theme without a Svelte `ThemeProvider`.

## Where it runs

On Cloudflare Workers, as static files with no Worker script. `wrangler.json` sets the folder addresses and the 404 page, and `integration.mjs` writes the `_headers` file. Each release rebuilds it from the tag; the home page and `/version.json` say which release it shows. See [the deploy steps](../../deploy/docs/README.md).
