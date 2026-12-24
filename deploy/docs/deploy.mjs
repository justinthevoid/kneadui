// Deploys the Knead docs to Cloudflare Workers from the PC, as static files with no Worker script.
// README.md has the order for the first time, going public and rolling back.
//
//   node deploy/docs/deploy.mjs [--tag v<version>] [--dry-run]
//   node deploy/docs/deploy.mjs --close [--dry-run]
//
// With --tag it builds and deploys that release, whatever is checked out: scripts/release.mjs runs
// it so after publishing, and running it again is safe. Without, it deploys HEAD of a clean checkout.
// --close puts one empty page in place of the site and turns its workers.dev address off. On an
// account without the Worker, that creates it.
//
// Until apps/docs/site.json says the site is public, Cloudflare Access asks visitors to sign in. The
// site's files are uploaded only once a visitor who isn't signed in is refused, and the same is
// checked again afterwards. If such a visitor gets a page, the site is closed.
//
// wrangler brings its own sign-in, or reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. To read
// the served version behind the sign-in, this script needs an Access service token in
// CLOUDFLARE_ACCESS_CLIENT_ID and CLOUDFLARE_ACCESS_CLIENT_SECRET. It prints none of them.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readSite } from '../../scripts/knead-docs-pages.mjs';

/** Cloudflare turns away clients that don't name themselves. */
const userAgent = 'docs-deploy/1.0';
/** What a stranger must not get: the home page, a page below it and the version. */
const pages = ['/', '/parts/button/', '/version.json'];

/**
 * Runs a command and throws when it fails. Only wrangler gets Cloudflare's variables, and nothing
 * gets the service token.
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string, quiet?: boolean, wrangler?: boolean }} [options]
 */
function runOrThrow(command, args, { cwd, quiet = false, wrangler = false } = {}) {
	const env = Object.fromEntries(
		Object.entries(process.env).filter(
			([name]) =>
				!/^CLOUDFLARE_ACCESS_/i.test(name) && (wrangler || !/^(CLOUDFLARE|CF)_/i.test(name))
		)
	);
	const result = spawnSync(command, args, {
		cwd,
		env: {
			...env,
			WRANGLER_SEND_METRICS: 'false',
			WRANGLER_SEND_ERROR_REPORTS: 'false',
			WRANGLER_HIDE_BANNER: 'true'
		},
		stdio: quiet ? 'ignore' : ['ignore', 'inherit', 'inherit'],
		windowsHide: true
	});
	if (result.error) throw new Error(`couldn't run ${command}: ${result.error.message}`);
	if (result.status !== 0)
		throw new Error(`${path.basename(command)} ${args.join(' ')} failed (exit ${result.status})`);
}

/**
 * One request that follows no redirect.
 * @param {string} url
 * @param {Record<string, string>} [headers]
 */
async function request(url, headers = {}) {
	try {
		return await fetch(url, {
			redirect: 'manual',
			cache: 'no-store',
			headers: { 'User-Agent': userAgent, ...headers },
			signal: AbortSignal.timeout(10000)
		});
	} catch (error) {
		const cause = /** @type {any} */ (error).cause?.code;
		return `${url} didn't answer (${cause ?? /** @type {Error} */ (error).message})`;
	}
}

/** Whether an answer sends the visitor to Access's sign-in page. @param {Response} response */
function asksToSignIn(response) {
	const to = response.headers.get('location');
	return (
		response.status >= 300 &&
		response.status < 400 &&
		!!to &&
		URL.canParse(to) &&
		new URL(to).hostname.endsWith('.cloudflareaccess.com')
	);
}

/**
 * What a visitor who isn't signed in gets. `refused`: Access asks for a sign-in on every path.
 * `open`: some path gives its content. `answered`: the site
 * itself answered, whatever it said.
 * @param {string} address
 * @param {string[]} paths
 * @returns {Promise<{ refused: boolean, open: boolean, answered: boolean, said: string }>}
 */
export async function askAsStranger(address, paths) {
	const said = [];
	let open = false;
	let answered = false;
	for (const one of paths) {
		const response = await request(address + one);
		if (typeof response === 'string') said.push(response);
		else {
			await response.body?.cancel();
			if (asksToSignIn(response)) continue;
			answered ||= response.status < 500;
			open ||= response.ok;
			said.push(`${address}${one} answered ${response.status}`);
		}
	}
	return { refused: said.length === 0, open, answered, said: said.join('; ') };
}

/**
 * Reads which Knead version the site serves. Behind the sign-in that needs the service token.
 * Returns why it couldn't be read, or nothing when it is this version; throws when it is another.
 * @param {string} address
 * @param {string} version
 * @param {{ isPublic: boolean, tries?: number, wait?: number, env?: NodeJS.ProcessEnv }} options
 * @returns {Promise<string | undefined>}
 */
export async function confirmVersion(
	address,
	version,
	{ isPublic, tries = 10, wait = 3000, env = process.env }
) {
	const url = `${address}/version.json`;
	const id = env.CLOUDFLARE_ACCESS_CLIENT_ID;
	const secret = env.CLOUDFLARE_ACCESS_CLIENT_SECRET;
	if (!isPublic && !(id && secret))
		return 'CLOUDFLARE_ACCESS_CLIENT_ID and CLOUDFLARE_ACCESS_CLIENT_SECRET are not both set';
	/** @type {Record<string, string>} */
	const headers =
		!isPublic && id && secret
			? { 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret }
			: {};
	let said = '';
	let refused = false;
	for (let left = tries; left > 0; left--) {
		const response = await request(url, headers);
		refused = false;
		if (typeof response === 'string') said = response;
		else if (response.ok) {
			const served = await response.json().then(
				(body) => body?.version,
				() => undefined
			);
			if (served === version) return;
			said = `${url} says ${served}, not ${version}`;
		} else {
			await response.body?.cancel();
			refused = asksToSignIn(response) || response.status === 401 || response.status === 403;
			said = `${url} answered ${response.status}`;
		}
		if (left > 1) await new Promise((resolve) => setTimeout(resolve, wait));
	}
	if (refused && !isPublic)
		return `Access didn't take the service token (${said}); it may have expired, or its policy isn't a Service Auth one`;
	if (refused)
		throw new Error(`${said}: site.json says the site is public, but it still asks for a sign-in`);
	throw new Error(said);
}

/**
 * @param {string[]} argv
 * @param {{
 *   repo: string,
 *   run?: typeof runOrThrow,
 *   ask?: typeof askAsStranger,
 *   confirm?: typeof confirmVersion,
 *   tries?: number,
 *   wait?: number
 * }} options
 */
export async function deploy(
	argv,
	{ repo, run = runOrThrow, ask = askAsStranger, confirm = confirmVersion, tries = 40, wait = 3000 }
) {
	const { values } = parseArgs({
		args: argv,
		options: {
			tag: { type: 'string' },
			close: { type: 'boolean', default: false },
			'dry-run': { type: 'boolean', default: false }
		}
	});
	const { tag, close, 'dry-run': dryRun } = values;
	if (tag !== undefined && !/^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(tag))
		throw new Error(`not a release tag: ${tag}`);
	if (close && tag) throw new Error('--close takes no --tag');

	const text = (/** @type {string[]} */ ...args) => {
		const result = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
		if (result.status !== 0)
			throw new Error(`git ${args.join(' ')} failed: ${String(result.stderr).trim()}`);
		return result.stdout.trim();
	};
	const revision = text('rev-parse', '--verify', tag ? `refs/tags/${tag}^{commit}` : 'HEAD');
	const at = (/** @type {string} */ file) => JSON.parse(text('show', `${revision}:${file}`));
	/** @type {{ name: string, assets: object }} */
	const config = at('apps/docs/wrangler.json');

	let step = 0;
	const say = (/** @type {string} */ what) => console.log(`${++step}. ${what}`);
	const temp = dryRun ? '' : mkdtempSync(path.join(tmpdir(), 'knead-docs-'));
	const wrangler = (/** @type {string[]} */ args, quiet = false) =>
		run(
			process.execPath,
			[path.join(repo, 'apps/docs/node_modules/wrangler/bin/wrangler.js'), ...args],
			{ cwd: temp, quiet, wrangler: true }
		);
	const checkSignIn = () => {
		try {
			wrangler(['whoami', '--json'], true);
		} catch {
			throw new Error(
				"wrangler isn't signed in to Cloudflare, or isn't installed (bun install). Run bunx wrangler login in apps/docs"
			);
		}
	};
	/**
	 * Preview addresses stay off, and a custom domain is attached in the dashboard, so workers.dev is
	 * the only address a deploy turns on or off.
	 */
	const upload = (
		/** @type {string} */ directory,
		/** @type {boolean} */ workersDev,
		/** @type {string} */ label
	) => {
		const file = path.join(temp, 'wrangler.json');
		const { $schema: _, ...rest } = /** @type {any} */ (config);
		writeFileSync(
			file,
			JSON.stringify({
				...rest,
				workers_dev: workersDev,
				preview_urls: false,
				assets: { ...config.assets, directory }
			})
		);
		wrangler(['deploy', '--config', file, '--tag', label, '--message', `Knead docs ${label}`]);
	};
	const uploadEmpty = (/** @type {boolean} */ workersDev) => {
		const empty = path.join(temp, 'empty');
		mkdirSync(empty, { recursive: true });
		writeFileSync(path.join(empty, 'index.html'), '<!doctype html><title>Nothing here</title>\n');
		writeFileSync(path.join(empty, '_headers'), '/*\n  X-Robots-Tag: noindex\n');
		upload(empty, workersDev, 'empty');
	};

	try {
		if (close) {
			console.log(`${dryRun ? 'Would close' : 'Closing'} the Knead docs (Worker ${config.name}).`);
			say('Check that wrangler is signed in');
			if (!dryRun) checkSignIn();
			say('Upload one empty page, with the workers.dev and preview addresses off');
			if (dryRun) return console.log('Dry run: nothing was checked or uploaded.');
			uploadEmpty(false);
			console.log(
				`The Worker ${config.name} holds one empty page and has no workers.dev address. A custom domain stays attached and shows that page.`
			);
			return;
		}

		// A tag names its commit; HEAD has to be what the checkout shows.
		const dirty = !tag && text('status', '--porcelain') !== '';
		if (dirty && !dryRun)
			throw new Error('this checkout has uncommitted changes; deploy only committed work');
		const { version } = at('packages/core/package.json');
		if (tag && tag !== `v${version}`) throw new Error(`${tag} holds Knead ${version}`);
		const site = readSite(at('apps/docs/site.json'));
		const { base: address, public: isPublic } = site;
		if (!address)
			throw new Error(
				`apps/docs/site.json has no address at ${tag ?? 'HEAD'}; deploy/docs/README.md says how to set one up`
			);
		const here = readSite(JSON.parse(readFileSync(path.join(repo, 'apps/docs/site.json'), 'utf8')));
		if (here.base !== address || here.public !== isPublic)
			throw new Error(
				`apps/docs/site.json at ${tag ?? 'HEAD'} differs from this checkout's, so it's unclear where the site goes and who may open it`
			);
		const onWorkersDev = new URL(address).hostname.endsWith('.workers.dev');
		const label = tag ?? revision.slice(0, 12);
		const shut = (/** @type {string} */ why) => {
			console.error(`Closing the site: ${why}.`);
			try {
				uploadEmpty(false);
			} catch (error) {
				throw new Error(
					`THE SITE IS OPEN to visitors who aren't signed in (${why}), and closing it failed: ${/** @type {Error} */ (error).message}. Turn its addresses off in the dashboard now: Workers & Pages, ${config.name}, Settings, Domains & Routes`
				);
			}
			throw new Error(
				`THE SITE WAS OPEN to visitors who aren't signed in (${why}). It is closed now: one empty page${onWorkersDev ? ', and its workers.dev address is off' : ', still at its custom domain'}. Put the sign-in on the Worker ${config.name} (deploy/docs/README.md), then deploy again`
			);
		};

		console.log(
			`${dryRun ? 'Would deploy' : 'Deploying'} the Knead docs ${version} at ${revision} to ${address}, ${isPublic ? 'open to everyone' : 'behind a sign-in'}` +
				(dirty ? ' (the checkout has uncommitted changes, which would stop a real deploy)' : '')
		);

		say('Check that wrangler is signed in');
		if (!dryRun) checkSignIn();

		if (!isPublic) {
			say("Check that the site isn't open to visitors who aren't signed in");
			if (!dryRun) {
				const now = await ask(address, pages);
				if (now.open) shut(now.said);
				if (!now.refused && !onWorkersDev)
					throw new Error(
						`${address} doesn't ask for a sign-in (${now.said}). Attach the domain to the Worker ${config.name} in the dashboard first`
					);
			}
		}

		say(`Build the docs from a fresh copy of ${label}: bun install, then bun run reference:build`);
		const source = path.join(temp, 'source');
		const built = path.join(source, 'apps/docs/dist/site');
		let asset = '/_astro/<a file>';
		if (!dryRun) {
			run('git', ['clone', '--quiet', '--shared', '--no-checkout', repo, source]);
			run('git', ['-C', source, 'checkout', '--quiet', '--detach', revision]);
			run('bun', ['install', '--frozen-lockfile', '--ignore-scripts'], { cwd: source });
			run('bun', ['run', 'reference:build'], { cwd: source });
			const made = JSON.parse(readFileSync(path.join(built, 'version.json'), 'utf8')).version;
			if (made !== version) throw new Error(`the built site says ${made}, not ${version}`);
			const headers = readFileSync(path.join(built, '_headers'), 'utf8');
			if (isPublic === headers.includes('noindex'))
				throw new Error(`the built site's _headers don't fit "public": ${isPublic}`);
			const [first] = readdirSync(path.join(built, '_astro')).filter((one) => /\.css$/.test(one));
			asset = `/_astro/${first}`;
		}

		if (!isPublic) {
			say(
				onWorkersDev
					? "Check that a visitor who isn't signed in is refused. If nothing is there yet, first turn the address on with one empty page behind it"
					: "Check that a visitor who isn't signed in is refused"
			);
			if (!dryRun) {
				let now = await ask(address, pages);
				if (!now.refused && !now.open && onWorkersDev) {
					uploadEmpty(true);
					for (let left = tries; left > 0; left--) {
						now = await ask(address, pages);
						if (now.refused || now.open) break;
						if (left > 1) await new Promise((resolve) => setTimeout(resolve, wait));
					}
				}
				if (now.open) shut(now.said);
				if (!now.refused)
					throw new Error(
						`no sign-in at ${address} yet (${now.said}), so the site's files weren't uploaded. A new address can take a few minutes: run this again`
					);
			}
		}

		say(`Upload the site as ${label}`);
		if (!dryRun) upload(built, onWorkersDev, label);

		if (!isPublic) {
			say(`Check again that a visitor is refused: ${[...pages, asset].join(', ')}`);
			if (!dryRun) {
				const now = await ask(address, [...pages, asset]);
				if (now.answered) shut(now.said);
				if (!now.refused)
					throw new Error(
						`the site was uploaded, but whether it refuses visitors couldn't be checked (${now.said}). Run this again, or close it: node deploy/docs/deploy.mjs --close`
					);
			}
		}

		say(`Confirm that ${address}/version.json says ${version}`);
		if (dryRun) return console.log('Dry run: nothing was checked, built or uploaded.');
		const unread = await confirm(address, version, { isPublic });
		console.log(
			[
				`The docs ${label} are at ${address}.`,
				'Confirmed: Cloudflare took the upload.',
				!isPublic &&
					"Confirmed: a visitor who isn't signed in is refused, on the home page, a page below it, /version.json and an asset.",
				unread
					? `Not confirmed: which version the site serves, because ${unread}. Sign in and open ${address}/version.json to see it.`
					: `Confirmed: the site serves Knead ${version}.`
			]
				.filter(Boolean)
				.join('\n')
		);
	} finally {
		if (temp) rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
	try {
		await deploy(process.argv.slice(2), { repo });
	} catch (error) {
		console.error(`The docs deploy failed: ${/** @type {Error} */ (error).message}.`);
		process.exitCode = 1;
	}
}
