# Knead docs on Cloudflare

The docs site (`apps/docs`) as the Cloudflare Worker `knead-docs`. It is static files only, with no Worker script. While `public` is `false` in `apps/docs/site.json`, only its owner can open it, after signing in through Cloudflare Access.

- **Settings:** `apps/docs/wrangler.json`. Its workers.dev and preview addresses are off, and the deploy turns on only the workers.dev one, when `apps/docs/site.json` names it.
- **The sign-in** belongs to the Worker itself, so it covers every address the Worker has now or gets later, and every file.
- **No secret and no account detail** is in the repo. If the workers.dev name says more than it should, change it in the dashboard before the first deploy: it goes into `site.json`.

## Deploying

`bun run release` does it after publishing, once `apps/docs/site.json` has the address. To do only this step again, from a checkout:

```
node deploy/docs/deploy.mjs --tag v<version> --dry-run   # prints the steps, runs nothing
node deploy/docs/deploy.mjs --tag v<version>             # that release, whatever is checked out
```

Without `--tag` it deploys HEAD of a clean checkout. Each deploy:

1. checks that a visitor who isn't signed in is refused, before it uploads anything;
2. builds the site from a fresh copy of that commit;
3. uploads it, and checks again with the home page, a page below it, a stylesheet and `/version.json`.

If such a visitor gets a page, the script swaps the site for one empty page, turns the workers.dev address off, and fails.

It needs wrangler signed in (`bunx wrangler login` in `apps/docs`), or `CLOUDFLARE_API_TOKEN`. With more than one Cloudflare account it also needs `CLOUDFLARE_ACCOUNT_ID`. Set these in the shell, never in a file here.

**The served version.** Behind the sign-in the script can't read `/version.json` by itself. Without a service token it says so, and the deploy still succeeds. To have it checked, make the token in step 7 below.

## The first time

1. **Whoever deploys:** `bunx wrangler login` in `apps/docs`. Then make sure that no other Worker has the name: `bunx wrangler deployments list --name knead-docs` should say it doesn't exist.
2. **Whoever deploys:** `node deploy/docs/deploy.mjs --close`. This creates the Worker with one empty page and no address.
3. **The owner, in the dashboard:** if Zero Trust isn't on yet, turn it on. The free plan is enough, but Cloudflare asks for payment details.
4. **The owner, in the dashboard:** Workers & Pages, `knead-docs`, **Access**, **Protect this Worker behind Access**, **All traffic**. Allow only your own email address, then **Apply Access**. Don't use **Protect all Workers**: it would put a sign-in on the other live sites.
5. **Whoever deploys:** put `https://knead-docs.<name>.workers.dev` in `apps/docs/site.json` as `base`, and leave `public` at `false`. Commit and push. The dashboard shows `<name>` on the Workers & Pages page.
6. **Whoever deploys:** `node deploy/docs/deploy.mjs`. It turns the address on with the empty page behind it, waits until a visitor is refused, and only then uploads the site. Then the owner opens the address and signs in.
7. **The owner, if the version should be checked too:** in Zero Trust, Access controls, Service credentials, create a service token. Add a second policy to the `knead-docs` Access application with the action **Service Auth** that includes that token. Put its two values in `CLOUDFLARE_ACCESS_CLIENT_ID` and `CLOUDFLARE_ACCESS_CLIENT_SECRET` where releases run.

Step 4 also works through Cloudflare's API: `POST /accounts/<account>/access/apps`, with a destination of type `worker` and the Worker's ID. The token needs "Access: Apps and Policies Write" on the account, and "Workers Scripts Read" to look up the ID. wrangler's own sign-in doesn't include Access.

## A custom domain

With the sign-in in place, the owner adds the domain in the dashboard: `knead-docs`, Settings, Domains & Routes, Add, Custom Domain. The planned one is `knead.justinthevoid.com`, whose name is free. Then change `base` and deploy. The deploy turns the workers.dev address off by itself. It never attaches a domain, because wrangler run from a script replaces another site's DNS record without asking.

## Going public

1. The owner decides. The packages are on public npm and the `kneadui` repository is open first, because the install guide and the site's links say so. So is the MIT license the footer names.
2. Set `public` to `true` in `apps/docs/site.json`, run `node scripts/knead-skill-index.mjs --write`, commit and push. The skill then links to the pages, and the site stops telling search engines to stay away.
3. The owner removes the sign-in: `knead-docs`, **Access**, disable.
4. `node deploy/docs/deploy.mjs`. It fails if the site still asks for a sign-in.

Keep that order. A deploy closes a site that is open while `public` is `false`.

## Going back

In `apps/docs`, `bunx wrangler versions list` shows the last ten versions, tagged by release, and `bunx wrangler rollback <version id>` puts one back in seconds. It changes the files only, not the address or the sign-in. The dashboard has the same under Deployments.

## Closing and removing

`node deploy/docs/deploy.mjs --close` swaps the site for one empty page and turns the workers.dev address off. A custom domain stays, and shows that page.

To remove it all, delete the Worker and then its Access application in the dashboard. Then empty `base`.
