// deploy/docs/deploy.mjs against a temp git repo, with stand-ins for wrangler, the build and the
// site, and its two checks against a server on 127.0.0.1. Nothing here reaches Cloudflare.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { askAsStranger, confirmVersion, deploy } from '../deploy/docs/deploy.mjs';

/** @type {string} */
let repo;
const git = (/** @type {string[]} */ ...args) => {
	const result = spawnSync(
		'git',
		['-c', 'user.name=Knead Test', '-c', 'user.email=test@example.invalid', ...args],
		{ cwd: repo, encoding: 'utf8' }
	);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim();
};
const write = (/** @type {string} */ file, /** @type {string} */ text) => {
	mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
	writeFileSync(path.join(repo, file), text);
};
const workersDev = 'https://docs.example.workers.dev';
const release = (/** @type {string} */ version, /** @type {object} */ site) => {
	write('packages/core/package.json', JSON.stringify({ version }));
	write('apps/docs/site.json', JSON.stringify(site));
	git('add', '-A');
	git('commit', '-q', '--allow-empty', '-m', version);
	git('tag', '-a', `v${version}`, '-m', 'Knead', '--no-sign');
};

before(() => {
	repo = mkdtempSync(path.join(tmpdir(), 'knead-docs-deploy-'));
	git('init', '-q');
	write(
		'apps/docs/wrangler.json',
		readFileSync(new URL('../apps/docs/wrangler.json', import.meta.url), 'utf8')
	);
	release('0.0.1', { base: '', public: false });
	release('0.0.2', { base: 'https://docs.example.net', public: false });
	release('0.0.3', { base: 'https://docs.example.net', public: true });
	release('0.1.0-next.5', { base: workersDev, public: false });
	git('tag', '-a', 'v0.2.0', '-m', 'on the wrong commit', '--no-sign');
	write('later.txt', 'later work');
	git('add', '-A');
	git('commit', '-qm', 'later work');
});
after(() => rmSync(repo, { recursive: true, force: true }));

const refused = { refused: true, open: false, answered: false, said: '' };
const absent = { refused: false, open: false, answered: true, said: '/ answered 404' };
const silent = { refused: false, open: false, answered: false, said: "/ didn't answer" };
const open = { refused: false, open: true, answered: true, said: '/ answered 200' };

/**
 * Runs a deploy with stand-ins. `answers` is what a stranger gets each time, the last one from then
 * on. `calls` lists what happened; an upload shows its label, whether workers.dev is on, and what
 * it holds.
 */
async function attempt(
	/** @type {string[]} */ argv,
	{ answers = [refused], unread = '', fails = '', noindex = true } = {}
) {
	/** @type {string[]} */
	const calls = [];
	/** @type {string[]} */
	const temps = [];
	/** @type {string[]} */
	const printed = [];
	const left = [...answers];
	const { log, error: logError } = console;
	console.log = console.error = (/** @type {unknown[]} */ ...what) =>
		void printed.push(what.join(' '));
	const error = await deploy(argv, {
		repo,
		tries: 3,
		wait: 1,
		run: (command, args, { cwd = '' } = {}) => {
			let call = [path.basename(command), ...args].join(' ');
			if (command === 'git') {
				const result = spawnSync(command, args, { encoding: 'utf8' });
				assert.equal(result.status, 0, result.stderr);
				call = `git ${args.includes('clone') ? 'clone' : 'checkout'}`;
			} else if (command === 'bun') {
				if (args[0] === 'run') {
					const { version } = JSON.parse(
						readFileSync(path.join(cwd, 'packages/core/package.json'), 'utf8')
					);
					const site = path.join(cwd, 'apps/docs/dist/site');
					mkdirSync(path.join(site, '_astro'), { recursive: true });
					writeFileSync(path.join(site, 'version.json'), JSON.stringify({ version }));
					writeFileSync(path.join(site, '_headers'), noindex ? 'X-Robots-Tag: noindex' : '');
					writeFileSync(path.join(site, '_astro/page.abc.css'), '');
				}
			} else {
				assert.match(args[0], /wrangler\.js$/);
				temps.push(cwd);
				call = args[1];
				if (args[1] === 'deploy') {
					const config = JSON.parse(readFileSync(args[args.indexOf('--config') + 1], 'utf8'));
					assert.equal(config.name, 'knead-docs');
					assert.equal(config.preview_urls, false);
					assert.equal(config.routes, undefined);
					assert.equal(config.assets.not_found_handling, '404-page');
					const holds = existsSync(path.join(config.assets.directory, 'version.json'));
					call = `upload ${args[args.indexOf('--tag') + 1]}: ${holds ? 'the site' : 'one page'}, workers.dev ${config.workers_dev ? 'on' : 'off'}`;
				}
			}
			calls.push(call);
			if (fails && call.startsWith(fails)) throw new Error(`${call} failed`);
		},
		ask: async (address, paths) => {
			calls.push(`ask ${address} ${paths.join(' ')}`);
			return /** @type {typeof refused} */ (left.length > 1 ? left.shift() : left[0]);
		},
		confirm: async (address, version, { isPublic }) => {
			calls.push(`confirm ${address} ${version} ${isPublic ? 'public' : 'private'}`);
			return unread || undefined;
		}
	})
		.then(
			() => undefined,
			(reason) => /** @type {Error} */ (reason).message
		)
		.finally(() => Object.assign(console, { log, error: logError }));
	for (const temp of temps) assert.ok(!existsSync(temp), 'the temporary copy is removed');
	return { calls, error, printed: printed.join('\n') };
}
const pages = '/ /parts/button/ /version.json';
const build = [
	'git clone',
	'git checkout',
	'bun install --frozen-lockfile --ignore-scripts',
	'bun run reference:build'
];

test('a tag is built from its own commit, and uploaded between two checks of the sign-in', async () => {
	write('left-over.txt', 'uncommitted');
	try {
		const { calls, error, printed } = await attempt(['--tag', 'v0.1.0-next.5']);
		assert.equal(error, undefined);
		assert.deepEqual(calls, [
			'whoami',
			`ask ${workersDev} ${pages}`,
			...build,
			`ask ${workersDev} ${pages}`,
			'upload v0.1.0-next.5: the site, workers.dev on',
			`ask ${workersDev} ${pages} /_astro/page.abc.css`,
			`confirm ${workersDev} 0.1.0-next.5 private`
		]);
		assert.match(printed, /Confirmed: the site serves Knead 0\.1\.0-next\.5\./);
		assert.match((await attempt([])).error ?? '', /uncommitted changes/);
	} finally {
		rmSync(path.join(repo, 'left-over.txt'));
	}
});

test('a new address is turned on with an empty page behind it, until it asks for a sign-in', async () => {
	const { calls, error } = await attempt([], { answers: [absent, absent, silent, refused] });
	assert.equal(error, undefined);
	assert.deepEqual(
		calls
			.filter((call) => call.startsWith('upload'))
			.map((call) => call.replace(/ \w{12}:/, ' HEAD:')),
		['upload empty: one page, workers.dev on', 'upload HEAD: the site, workers.dev on']
	);
	const never = await attempt([], { answers: [absent] });
	assert.match(never.error ?? '', /no sign-in at .* yet .*weren't uploaded/);
	assert.ok(!never.calls.some((call) => call.includes('the site')));
});

test('an open site is closed, whenever that shows, and the deploy fails loudly', async () => {
	const closed = 'upload empty: one page, workers.dev off';
	for (const [answers, uploaded] of /** @type {[typeof refused[], boolean][]} */ ([
		[[open], false],
		[[absent, absent, open], false],
		[[refused, refused, open], true],
		[[refused, refused, absent], true]
	])) {
		const { calls, error } = await attempt(['--tag', 'v0.1.0-next.5'], { answers });
		assert.equal(calls.at(-1), closed);
		assert.equal(
			calls.some((call) => call.includes('the site')),
			uploaded
		);
		assert.match(error ?? '', /^THE SITE WAS OPEN .*It is closed now/);
	}
	const stuck = await attempt([], { answers: [open], fails: 'upload empty' });
	assert.match(stuck.error ?? '', /^THE SITE IS OPEN .*closing it failed.*in the dashboard now/);
	// No answer at all shows nothing, so the site stays up and the deploy still fails.
	const unknown = await attempt([], { answers: [refused, refused, silent] });
	assert.ok(!unknown.calls.includes(closed));
	assert.match(unknown.error ?? '', /couldn't be checked/);
});

test('a custom domain is never turned on by a deploy, and must already ask for a sign-in', async () => {
	git('checkout', '-q', 'v0.0.2');
	try {
		const early = await attempt([], { answers: [silent] });
		assert.deepEqual(early.calls.length, 2);
		assert.match(early.error ?? '', /Attach the domain to the Worker knead-docs in the dashboard/);
		const { calls, error } = await attempt([]);
		assert.equal(error, undefined);
		assert.ok(calls.some((call) => call.endsWith('the site, workers.dev off')));
	} finally {
		git('checkout', '-q', '-');
	}
});

test('a public site is not asked for a sign-in, and must be built without noindex', async () => {
	git('checkout', '-q', 'v0.0.3');
	try {
		const { calls, error, printed } = await attempt([], { noindex: false });
		assert.equal(error, undefined);
		assert.ok(!calls.some((call) => call.startsWith('ask')));
		assert.equal(calls.at(-1), 'confirm https://docs.example.net 0.0.3 public');
		assert.doesNotMatch(printed, /refused/);
		assert.match((await attempt([])).error ?? '', /_headers don't fit "public": true/);
	} finally {
		git('checkout', '-q', '-');
	}
});

test('a version that could not be read is said, and does not fail the deploy', async () => {
	const { error, printed } = await attempt([], { unread: 'there is no token' });
	assert.equal(error, undefined);
	assert.match(printed, /Confirmed: a visitor who isn't signed in is refused/);
	assert.match(printed, /Not confirmed: which version the site serves, because there is no token/);
});

test('closing, or creating the Worker, uploads one page with no address', async () => {
	write('left-over.txt', 'uncommitted');
	try {
		const { calls, error } = await attempt(['--close']);
		assert.equal(error, undefined);
		assert.deepEqual(calls, ['whoami', 'upload empty: one page, workers.dev off']);
		assert.deepEqual((await attempt(['--close', '--dry-run'])).calls, []);
	} finally {
		rmSync(path.join(repo, 'left-over.txt'));
	}
});

test('a dry run does nothing, and what is unclear is refused before anything runs', async () => {
	const dry = await attempt(['--dry-run']);
	assert.equal(dry.error, undefined);
	assert.deepEqual(dry.calls, []);
	assert.match(dry.printed, /Upload the site as/);
	for (const [argv, pattern] of /** @type {[string[], RegExp][]} */ ([
		[['--tag', 'v0.9.9'], /rev-parse .* failed/],
		[['--tag', 'v0.2.0'], /v0\.2\.0 holds Knead 0\.1\.0-next\.5/],
		[['--tag', 'main'], /not a release tag/],
		[['--tag', 'v0.0.1'], /has no address at v0\.0\.1/],
		[['--tag', 'v0.0.3'], /at v0\.0\.3 differs from this checkout's/],
		[['--close', '--tag', 'v0.0.3'], /--close takes no --tag/]
	])) {
		const { calls, error } = await attempt(argv);
		assert.deepEqual(calls, []);
		assert.match(error ?? '', pattern);
	}
	const { calls, error } = await attempt([], { fails: 'whoami' });
	assert.deepEqual(calls, ['whoami']);
	assert.match(error ?? '', /wrangler isn't signed in/);
});

/** A server on 127.0.0.1 that `answer` replies from, and its address. */
async function serve(/** @type {import('node:http').RequestListener} */ answer) {
	const server = createServer(answer);
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	return {
		address: `http://127.0.0.1:${port}`,
		stop: () => new Promise((resolve) => server.close(() => resolve(undefined)))
	};
}
const signIn = { Location: 'https://team.cloudflareaccess.com/cdn-cgi/access/login/docs' };

test('only a redirect to the sign-in page of Access counts as refused', async () => {
	/** @type {Record<string, [number, Record<string, string>?]>} */
	const answers = {
		'/in': [302, signIn],
		'/page': [200],
		'/gone': [404],
		'/down': [503],
		'/elsewhere': [302, { Location: 'https://cloudflareaccess.com.example.net/' }],
		'/folder': [307, { Location: '/folder/' }]
	};
	const { address, stop } = await serve((request, response) => {
		assert.ok(!request.headers['cf-access-client-id']);
		response.writeHead(...answers[request.url ?? '']).end();
	});
	const ask = async (/** @type {string[]} */ ...paths) => {
		const { said, ...rest } = await askAsStranger(address, paths);
		return rest;
	};
	try {
		assert.deepEqual(await ask('/in'), { refused: true, open: false, answered: false });
		assert.deepEqual(await ask('/in', '/page'), { refused: false, open: true, answered: true });
		for (const one of ['/gone', '/elsewhere', '/folder'])
			assert.deepEqual(await ask('/in', one), { refused: false, open: false, answered: true });
		assert.deepEqual(await ask('/down'), { refused: false, open: false, answered: false });
	} finally {
		await stop();
	}
	assert.deepEqual(await ask('/in'), { refused: false, open: false, answered: false });
});

test('the served version is read with the service token, which is never shown', async () => {
	const env = { CLOUDFLARE_ACCESS_CLIENT_ID: 'an-id', CLOUDFLARE_ACCESS_CLIENT_SECRET: 'a-secret' };
	const answers = ['0.1.0-next.4', '0.1.0-next.5'];
	const { address, stop } = await serve((request, response) => {
		assert.equal(request.url, '/version.json');
		if (request.headers['cf-access-client-secret'] !== 'a-secret')
			return void response.writeHead(302, signIn).end();
		response.end(JSON.stringify({ version: answers.length > 1 ? answers.shift() : answers[0] }));
	});
	const read = (/** @type {string} */ version, options = {}) =>
		confirmVersion(address, version, { isPublic: false, tries: 2, wait: 1, env, ...options });
	try {
		// The old release answers first, then the new one.
		assert.equal(await read('0.1.0-next.5'), undefined);
		await assert.rejects(read('1.0.0'), /version\.json says 0\.1\.0-next\.5, not 1\.0\.0/);
		assert.match((await read('1.0.0', { env: {} })) ?? '', /are not both set/);
		const wrong = { ...env, CLOUDFLARE_ACCESS_CLIENT_SECRET: 'expired-secret' };
		const why = (await read('1.0.0', { env: wrong })) ?? '';
		assert.match(why, /didn't take the service token/);
		assert.doesNotMatch(why, /an-id|expired-secret/);
		// A public site gets no token, and has to answer without one.
		await assert.rejects(read('0.1.0-next.5', { isPublic: true }), /still asks for a sign-in/);
	} finally {
		await stop();
	}
	await assert.rejects(read('1.0.0'), /didn't answer/);
});
