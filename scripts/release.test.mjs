// The release script refuses, with one `Refused:` line and exit 1 and nothing written, each unsafe
// state in the plan's I/O matrix: a dirty tree, another branch, an unpushed or unreachable main,
// a major before 1.0, an untagged or unpushed release, a wrong registry route, packages at
// different versions, a package outside @kneadui. Those run the CLI against temp git repos with a
// bare origin and a temp npm user config routed to a loopback registry nobody serves, so nothing
// leaves the machine. The happy rows (dry run, real prerelease, second run, resume, stable) run the
// CLI against a fake registry served in this process on 127.0.0.1, which a project .npmrc in the
// temp repo routes @kneadui to. The gate, docs and undo rows use the same repo, with the real script
// for the skill's index, and a stand-in build and docs deploy that log what they saw. The license, font, Apache, dist-tag and tarball rules are tested
// on the lib.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
	PUBLIC_NPM,
	Refusal,
	checkDependencyLicenses,
	checkFonts,
	checkLicense,
	checkPlan,
	checkPublisher,
	checkVendoredFiles,
	checkVendoredLicenses,
	collectDependencies,
	distTagPlan,
	expectedRegistry,
	inspectTarball,
	licensesMarkdown,
	missingTags,
	parseArgs,
	readTarball
} from './release-lib.mjs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'release.mjs');
const LOOPBACK = 'http://127.0.0.1:9/';

/** Asserts `fn` throws a Refusal whose message matches `pattern`. */
function assertRefused(fn, pattern) {
	assert.throws(fn, (error) => {
		assert.ok(error instanceof Refusal, `expected a Refusal, got ${error}`);
		assert.match(error.message, pattern);
		return true;
	});
}

// ---------------------------------------------------------------------------------------------
// CLI fixtures: a temp repo on main, pushed to a bare origin

const core = { name: '@kneadui/core', version: '0.1.0-next.0' };
const theme = { name: '@kneadui/theme-knead', version: '0.1.0-next.0' };
const changesetConfig = {
	baseBranch: 'main',
	access: 'restricted',
	fixed: [['@kneadui/*']],
	linked: [],
	ignore: [],
	privatePackages: { version: false, tag: false },
	updateInternalDependencies: 'patch',
	changelog: false,
	commit: false
};

/**
 * @param {{
 *   packages?: Record<string, Record<string, any>>,
 *   route?: string,
 *   config?: Record<string, any>,
 *   pre?: Record<string, any> | null,
 *   registry?: string,
 *   root?: Record<string, any>,
 *   files?: Record<string, string>,
 *   prepare?: (repo: string) => void,
 * }} [options]
 */
function fixture(options = {}) {
	const base = mkdtempSync(path.join(tmpdir(), 'knead-release-'));
	const repo = path.join(base, 'repo');
	const origin = path.join(base, 'origin.git');
	const npmrc = path.join(base, 'npmrc');
	const gitconfig = path.join(base, 'gitconfig');
	const registry = options.registry ?? LOOPBACK;
	writeFileSync(npmrc, `@kneadui:registry=${options.route ?? registry}\n`);
	writeFileSync(path.join(base, 'global-npmrc'), '');
	writeFileSync(
		gitconfig,
		'[user]\n\tname = Knead Test\n\temail = test@example.invalid\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n[tag]\n\tgpgsign = false\n'
	);
	/** @type {Record<string, string>} */
	const env = {};
	for (const [key, value] of Object.entries(process.env))
		if (value !== undefined && !/^npm_config_|^KNEAD_RELEASE_|^GIT_/i.test(key)) env[key] = value;
	Object.assign(env, {
		npm_config_userconfig: npmrc,
		npm_config_globalconfig: path.join(base, 'global-npmrc'),
		npm_config_update_notifier: 'false',
		KNEAD_RELEASE_REGISTRY: registry,
		GIT_CONFIG_GLOBAL: gitconfig,
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_TERMINAL_PROMPT: '0'
	});

	const git = (/** @type {string} */ cwd, /** @type {string[]} */ args) => {
		const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
		assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
		return result.stdout.trim();
	};
	const write = (/** @type {string} */ relative, /** @type {unknown} */ data) => {
		const file = path.join(repo, relative);
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, '\t')}\n`);
	};

	mkdirSync(repo);
	git(base, ['init', '-q', '--bare', origin]);
	git(repo, ['init', '-q']);
	write('package.json', {
		name: 'fixture',
		private: true,
		workspaces: ['packages/*'],
		...options.root
	});
	write('.gitignore', 'node_modules\ndist\npackages/*/THIRD_PARTY_LICENSES.md\n');
	// changeset finds the workspaces through the lockfile.
	write('bun.lock', '{\n  "lockfileVersion": 1,\n  "workspaces": {}\n}\n');
	const packages = options.packages ?? {
		'packages/core': core,
		'packages/theme-knead': theme
	};
	for (const [dir, manifest] of Object.entries(packages))
		write(`${dir}/package.json`, {
			...manifest,
			publishConfig: manifest.publishConfig ?? { registry, tag: 'next' }
		});
	for (const [relative, text] of Object.entries(options.files ?? {})) write(relative, text);
	write('.changeset/config.json', options.config ?? changesetConfig);
	if (options.pre !== null)
		write('.changeset/pre.json', options.pre ?? { mode: 'pre', tag: 'next' });
	mkdirSync(path.join(repo, 'skills/knead/references'), { recursive: true });
	options.prepare?.(repo);
	git(repo, ['add', '-A']);
	git(repo, ['commit', '-q', '-m', 'initial']);
	git(repo, ['remote', 'add', 'origin', origin]);
	git(repo, ['push', '-q', '-u', 'origin', 'main']);

	return {
		base,
		repo,
		origin,
		env,
		git: (/** @type {string[]} */ args) => git(repo, args),
		write,
		/** Commits everything and pushes main. */
		commit(/** @type {string} */ message, push = true) {
			git(repo, ['add', '-A']);
			git(repo, ['commit', '-q', '-m', message]);
			if (push) git(repo, ['push', '-q', 'origin', 'main']);
		},
		/** A pending changeset. */
		changeset(/** @type {string} */ id, /** @type {Record<string, string>} */ bumps) {
			const lines = Object.entries(bumps).map(([name, type]) => `'${name}': ${type}`);
			write(`.changeset/${id}.md`, `---\n${lines.join('\n')}\n---\n\nA change.\n`);
		},
		/** Runs the CLI with the fixture's env. */
		release(
			/** @type {string[]} */ args = ['--dry-run'],
			/** @type {Record<string, string>} */ extra = {},
			cwd = repo
		) {
			return spawnSync(process.execPath, [script, ...args], {
				cwd,
				env: { ...env, ...extra },
				encoding: 'utf8'
			});
		},
		/** Runs the CLI without blocking, so an in-process registry can answer it. */
		releaseAsync(/** @type {string[]} */ args = ['--dry-run']) {
			return new Promise((resolve) => {
				const child = spawn(process.execPath, [script, ...args], { cwd: repo, env });
				let stdout = '';
				let stderr = '';
				child.stdout.on('data', (chunk) => (stdout += chunk));
				child.stderr.on('data', (chunk) => (stderr += chunk));
				child.on('close', (status) => resolve({ status, stdout, stderr }));
			});
		},
		/** What the stand-in build and docs deploy saw, a line each. */
		log: () =>
			existsSync(path.join(base, 'log.txt'))
				? readFileSync(path.join(base, 'log.txt'), 'utf8').trim().split('\n')
				: [],
		/** Tells a stand-in how to behave. */
		tell: (/** @type {string} */ what) => writeFileSync(path.join(base, what), ''),
		/** The state a refusal must leave as it found it. */
		snapshot() {
			return {
				status: git(repo, ['status', '--porcelain', '--untracked-files=all']),
				head: git(repo, ['rev-parse', 'HEAD']),
				tags: git(repo, ['tag', '--list']),
				origin: git(origin, ['for-each-ref', '--format=%(refname) %(objectname)'])
			};
		},
		cleanup() {
			rmSync(base, { recursive: true, force: true });
		}
	};
}

/**
 * Runs the CLI on a prepared fixture and asserts one `Refused:` line matching `pattern`, exit 1,
 * and the repo and origin unchanged.
 * @param {ReturnType<typeof fixture>} repo
 * @param {RegExp} pattern
 * @param {{ args?: string[], env?: Record<string, string>, cwd?: string }} [options]
 */
function assertCliRefuses(repo, pattern, options = {}) {
	const before = repo.snapshot();
	const run = repo.release(options.args, options.env, options.cwd);
	assert.equal(run.status, 1, `expected exit 1\nstdout: ${run.stdout}\nstderr: ${run.stderr}`);
	const lines = run.stderr.trim().split(/\r?\n/);
	assert.equal(lines.length, 1, `expected one stderr line, got:\n${run.stderr}`);
	assert.match(lines[0], /^Refused: /);
	assert.match(lines[0], pattern);
	assert.deepEqual(repo.snapshot(), before, 'the refusal changed the repo or origin');
}

/**
 * @param {string} name
 * @param {(repo: ReturnType<typeof fixture>) => void} body
 * @param {Parameters<typeof fixture>[0]} [options]
 */
function cliTest(name, body, options) {
	test(name, () => {
		const repo = fixture(options);
		try {
			body(repo);
		} finally {
			repo.cleanup();
		}
	});
}

describe('the CLI refuses an unsafe state and writes nothing', { concurrency: 6 }, () => {
	cliTest('an untracked file: names it', (repo) => {
		repo.write('stray.txt', 'left over\n');
		assertCliRefuses(repo, /working tree isn't clean \(stray\.txt\)/);
	});

	cliTest('a tracked change: names it', (repo) => {
		repo.write('packages/core/package.json', { ...core, description: 'edited' });
		assertCliRefuses(repo, /working tree isn't clean \(packages\/core\/package\.json\)/);
	});

	cliTest('another branch: names it', (repo) => {
		repo.git(['checkout', '-q', '-b', 'feature/thing']);
		assertCliRefuses(repo, /the branch is feature\/thing; releases are cut from main only/);
	});

	cliTest('a detached HEAD', (repo) => {
		repo.git(['checkout', '-q', '--detach']);
		assertCliRefuses(repo, /HEAD is detached at [0-9a-f]+; .*check out main/);
	});

	cliTest('run from below the repository root', (repo) => {
		assertCliRefuses(repo, /run the release from the repository root/, {
			cwd: path.join(repo.repo, 'packages', 'core')
		});
	});

	cliTest('main ahead of origin/main: says to push', (repo) => {
		repo.write('notes.md', 'local\n');
		repo.commit('local only', false);
		assertCliRefuses(repo, /main is 1 commit ahead of origin\/main; push first/);
	});

	cliTest('main behind origin/main: says to pull', (repo) => {
		const other = path.join(repo.base, 'other');
		spawnSync('git', ['clone', '-q', repo.origin, other], { env: repo.env });
		writeFileSync(path.join(other, 'notes.md'), 'remote\n');
		for (const args of [
			['add', '-A'],
			['commit', '-q', '-m', 'remote'],
			['push', '-q', 'origin', 'main']
		])
			assert.equal(spawnSync('git', args, { cwd: other, env: repo.env }).status, 0);
		assertCliRefuses(repo, /main is 1 commit behind origin\/main; pull first/);
	});

	cliTest('main diverged from origin/main: says to pull and push', (repo) => {
		const other = path.join(repo.base, 'other');
		spawnSync('git', ['clone', '-q', repo.origin, other], { env: repo.env });
		writeFileSync(path.join(other, 'remote.md'), 'remote\n');
		for (const args of [
			['add', '-A'],
			['commit', '-q', '-m', 'remote'],
			['push', '-q', 'origin', 'main']
		])
			assert.equal(spawnSync('git', args, { cwd: other, env: repo.env }).status, 0);
		repo.write('local.md', 'local\n');
		repo.commit('local', false);
		assertCliRefuses(repo, /diverged \(1 ahead, 1 behind\); pull and resolve, then push/);
	});

	cliTest('origin unreachable', (repo) => {
		repo.git(['remote', 'set-url', 'origin', path.join(repo.base, 'missing.git')]);
		assertCliRefuses(repo, /can't fetch main from origin/);
	});

	cliTest(
		'npm routes @kneadui elsewhere: names the setting and value',
		(repo) => {
			assertCliRefuses(
				repo,
				/npm's @kneadui:registry is http:\/\/127\.0\.0\.1:4873\/; it must be http:\/\/127\.0\.0\.1:9\//
			);
		},
		{ route: 'http://127.0.0.1:4873/' }
	);

	cliTest(
		'npm routes @kneadui to public npm',
		(repo) => {
			assertCliRefuses(
				repo,
				/npm's @kneadui:registry is https:\/\/registry\.npmjs\.org\/, which is public npm/
			);
		},
		{ route: 'https://registry.npmjs.org/' }
	);

	cliTest(
		'a publishConfig.registry that is not the expected one: names it',
		(repo) => {
			assertCliRefuses(
				repo,
				/@kneadui\/theme-knead's publishConfig\.registry is https:\/\/registry\.npmjs\.org\/, which is public npm/
			);
		},
		{
			packages: {
				'packages/core': core,
				'packages/theme-knead': {
					...theme,
					publishConfig: { registry: 'https://registry.npmjs.org/' }
				}
			}
		}
	);

	cliTest(
		'another registry while the test override names loopback',
		(repo) => {
			assertCliRefuses(
				repo,
				/@kneadui\/core's publishConfig\.registry is https:\/\/registry\.example\.com\/; it must be http:\/\/127\.0\.0\.1:9\//
			);
		},
		{
			packages: {
				'packages/core': { ...core, publishConfig: { registry: 'https://registry.example.com/' } }
			}
		}
	);

	cliTest('KNEAD_RELEASE_REGISTRY on public npm or a non-loopback host', (repo) => {
		assertCliRefuses(
			repo,
			/KNEAD_RELEASE_REGISTRY is https:\/\/registry\.npmjs\.org\/, which is public npm/,
			{
				env: { KNEAD_RELEASE_REGISTRY: 'https://registry.npmjs.org/' }
			}
		);
		assertCliRefuses(repo, /only for a test registry on 127\.0\.0\.1, localhost or \[::1\]/, {
			env: { KNEAD_RELEASE_REGISTRY: 'https://example.com/' }
		});
	});

	cliTest(
		'two @kneadui packages at different versions: names both',
		(repo) => {
			assertCliRefuses(
				repo,
				/share one version, but they are @kneadui\/core 0\.1\.0-next\.0, @kneadui\/theme-knead 0\.2\.0/
			);
		},
		{
			packages: { 'packages/core': core, 'packages/theme-knead': { ...theme, version: '0.2.0' } }
		}
	);

	cliTest(
		'a non-private package outside @kneadui',
		(repo) => {
			assertCliRefuses(
				repo,
				/packages\/tool\/package\.json is knead-tool and not private; only @kneadui\/\* packages are published/
			);
		},
		{
			packages: { 'packages/core': core, 'packages/tool': { name: 'knead-tool', version: '1.0.0' } }
		}
	);

	cliTest(
		'a plan that bumps the packages apart: names both',
		(repo) => {
			repo.changeset('core-only', { '@kneadui/core': 'minor' });
			repo.commit('changeset');
			assertCliRefuses(
				repo,
				/bump the @kneadui packages apart \(@kneadui\/core to 0\.1\.0-next\.1, @kneadui\/theme-knead to 0\.1\.0-next\.0\)/
			);
		},
		{ config: { ...changesetConfig, fixed: [] } }
	);

	cliTest('a major changeset before 1.0: names the changeset and package', (repo) => {
		repo.changeset('breaking', { '@kneadui/core': 'major' });
		repo.commit('changeset');
		assertCliRefuses(
			repo,
			/\.changeset\/breaking\.md makes @kneadui\/core a major release \(0\.1\.0-next\.0 to 1\.0\.0-next\.\d+\)/
		);
	});

	cliTest('--publish while release.json names another registry than public npm', (repo) => {
		assertCliRefuses(repo, /--publish is for public npm/, { args: ['--publish'] });
	});

	cliTest(
		'a prerelease tag other than next',
		(repo) => {
			repo.changeset('feature', { '@kneadui/core': 'minor' });
			repo.commit('changeset');
			assertCliRefuses(repo, /is a "beta" prerelease; Knead prereleases use the "next" tag only/);
		},
		{ pre: { mode: 'pre', tag: 'beta' } }
	);

	cliTest('nothing pending and HEAD not a release tag', (repo) => {
		assertCliRefuses(
			repo,
			/nothing to release: there are no pending changesets and HEAD isn't the release tag v0\.1\.0-next\.0/
		);
		repo.git(['tag', 'v0.0.9']);
		assertCliRefuses(repo, /HEAD isn't the release tag v0\.1\.0-next\.0 \(HEAD carries v0\.0\.9\)/);
	});

	cliTest('HEAD tagged but the tag not on origin: says to push the tag', (repo) => {
		repo.git(['tag', '-a', 'v0.1.0-next.0', '-m', 'Knead 0.1.0-next.0']);
		assertCliRefuses(
			repo,
			/HEAD is tagged v0\.1\.0-next\.0 but origin doesn't have the tag; push the tag/
		);
	});

	cliTest('HEAD tagged, but origin has that tag on another commit', (repo) => {
		repo.git(['tag', '-a', 'v0.1.0-next.0', '-m', 'Knead 0.1.0-next.0']);
		repo.git(['push', '-q', 'origin', 'refs/tags/v0.1.0-next.0']);
		repo.write('notes.md', 'later\n');
		repo.commit('later');
		repo.git(['tag', '-d', 'v0.1.0-next.0']);
		repo.git(['tag', '-a', 'v0.1.0-next.0', '-m', 'Knead 0.1.0-next.0, again']);
		assertCliRefuses(repo, /origin's v0\.1\.0-next\.0 isn't the local v0\.1\.0-next\.0/);
	});

	cliTest('Bun would publish @kneadui elsewhere: refuses before versioning', (repo) => {
		// npm sees the right route (env beats the project .npmrc for npm); Bun reads only the
		// .npmrc files, and the project one sends the scope to another loopback registry.
		repo.write(
			'.npmrc',
			'@kneadui:registry=http://127.0.0.1:8/\n//127.0.0.1:8/:_authToken=fake-test-token\n'
		);
		repo.changeset('feature', { '@kneadui/core': 'minor', '@kneadui/theme-knead': 'minor' });
		repo.commit('changeset and a stray route');
		assertCliRefuses(
			repo,
			/bun publish's registry for @kneadui\/core is http:\/\/127\.0\.0\.1:8\/; it must be http:\/\/127\.0\.0\.1:9\//,
			{ env: { 'npm_config_@kneadui:registry': LOOPBACK } }
		);
	});
});

// ---------------------------------------------------------------------------------------------
// The matrix's happy rows: the CLI against a fake registry on 127.0.0.1

/**
 * A registry in this process: packuments (404 when absent), `bun publish` PUTs and npm dist-tag
 * reads and PUTs, recording every request. As real registries do, the first publish of a package with
 * no `latest` sets `latest` too.
 */
async function fakeRegistry() {
	/** @type {Map<string, { versions: Record<string, any>, distTags: Record<string, string> }>} */
	const packages = new Map();
	/** @type {{ method: string, url: string, body: string }[]} */
	const received = [];
	const server = createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => (body += chunk));
		req.on('end', () => {
			const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
			const method = req.method ?? 'GET';
			received.push({ method, url, body });
			const send = (/** @type {number} */ status, /** @type {unknown} */ data) => {
				res.writeHead(status, { 'content-type': 'application/json' });
				res.end(JSON.stringify(data));
			};
			const tags = /^\/-\/package\/(@[^/]+\/[^/]+)\/dist-tags(?:\/([^/]+))?$/.exec(url);
			if (tags) {
				const pkg = packages.get(tags[1]);
				if (!pkg) return send(404, { error: 'not found' });
				if (method === 'GET' && !tags[2]) return send(200, pkg.distTags);
				if (method === 'PUT' && tags[2]) {
					pkg.distTags[tags[2]] = JSON.parse(body);
					return send(201, { ok: true });
				}
				return send(405, { error: 'method not allowed' });
			}
			const doc = /^\/(@[^/]+\/[^/]+)$/.exec(url);
			if (doc && method === 'GET') {
				const pkg = packages.get(doc[1]);
				if (!pkg) return send(404, { error: 'not found' });
				return send(200, packument(doc[1], pkg));
			}
			if (doc && method === 'PUT') {
				const incoming = JSON.parse(body);
				const pkg = packages.get(doc[1]) ?? { versions: {}, distTags: {} };
				for (const version of Object.keys(incoming.versions ?? {}))
					if (pkg.versions[version]) return send(403, { error: 'this version already exists' });
				Object.assign(pkg.versions, incoming.versions);
				Object.assign(pkg.distTags, incoming['dist-tags']);
				const first = Object.keys(incoming.versions ?? {})[0];
				if (!pkg.distTags.latest && first) pkg.distTags.latest = first;
				packages.set(doc[1], pkg);
				return send(201, { ok: true });
			}
			send(404, { error: 'not found' });
		});
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const address = server.address();
	const port = typeof address === 'object' && address ? address.port : 0;
	const url = `http://127.0.0.1:${port}/`;
	/**
	 * @param {string} name
	 * @param {{ versions: Record<string, any>, distTags: Record<string, string> }} pkg
	 */
	function packument(name, pkg) {
		const versions = Object.fromEntries(
			Object.keys(pkg.versions).map((version) => [
				version,
				{
					name,
					version,
					dist: {
						tarball: `${url}${name}/-/${name.split('/')[1]}-${version}.tgz`,
						shasum: '0'.repeat(40)
					}
				}
			])
		);
		return { _id: name, name, 'dist-tags': pkg.distTags, versions, time: {} };
	}
	return {
		url,
		port,
		packages,
		received,
		/** Puts a version on the registry with the given dist-tags. */
		seed(
			/** @type {string} */ name,
			/** @type {string} */ version,
			/** @type {string[]} */ distTags
		) {
			const pkg = packages.get(name) ?? { versions: {}, distTags: {} };
			pkg.versions[version] = { name, version };
			for (const tag of distTags) pkg.distTags[tag] = version;
			packages.set(name, pkg);
		},
		tagsOf: (/** @type {string} */ name) => ({ ...packages.get(name)?.distTags }),
		versionsOf: (/** @type {string} */ name) => Object.keys(packages.get(name)?.versions ?? {}),
		/** The packages each publish PUT carried, in order, as "name@version on tag". */
		publishes() {
			return received
				.filter((r) => r.method === 'PUT' && !r.url.startsWith('/-/'))
				.map((r) => {
					const doc = JSON.parse(r.body);
					const [version] = Object.keys(doc.versions);
					const tag = Object.keys(doc['dist-tags'])[0];
					return `${doc.name}@${version} on ${tag}`;
				});
		},
		writes: () => received.filter((r) => r.method !== 'GET' && r.method !== 'HEAD'),
		close: () => new Promise((resolve) => server.close(() => resolve(undefined)))
	};
}

/**
 * A repo whose stub @kneadui packages publish to the fake registry: a project .npmrc routes the
 * scope there with a fake token (Bun reads ~/.npmrc too, but the project file wins for the scope;
 * the script's own bun-publish probe would refuse otherwise), and build and check:single-copy are
 * no-ops.
 * @param {Awaited<ReturnType<typeof fakeRegistry>>} registry
 */
function publishingFixture(registry) {
	const files = (/** @type {string} */ name) => ({
		[`packages/${name}/LICENSE`]: 'MIT License\n',
		[`packages/${name}/NOTICE`]: `Knead test notice for ${name}.\n`,
		[`packages/${name}/CHANGELOG.md`]: `# @kneadui/${name}\n`
	});
	const manifest = (/** @type {Record<string, any>} */ base) => ({
		...base,
		files: ['LICENSE', 'NOTICE', 'THIRD_PARTY_LICENSES.md', 'CHANGELOG.md'],
		publishConfig: { registry: registry.url, tag: 'next' }
	});
	return fixture({
		registry: registry.url,
		root: { scripts: { build: 'node stand-ins/build.mjs', 'check:single-copy': 'node -e 0' } },
		prepare: writeIndex,
		packages: { 'packages/core': manifest(core), 'packages/theme-knead': manifest(theme) },
		files: {
			'.npmrc': `@kneadui:registry=${registry.url}\n//127.0.0.1:${registry.port}/:_authToken=fake-test-token\n`,
			...files('core'),
			...files('theme-knead'),
			...docsFiles
		}
	});
}

const surfaceOf = (/** @type {string[]} */ ...props) =>
	`${JSON.stringify(
		{
			exports: ['Button'],
			subpaths: ['.', './button'],
			props: { Button: props },
			templates: { exports: [], props: {} },
			tokens: []
		},
		null,
		'\t'
	)}\n`;

/**
 * The docs' half of a repo: the real script for the skill's index with one part and one page, a
 * recorded surface and its stand-in source, and a build and a docs deploy that write to log.txt
 * beside the repo what each run saw.
 */
const docsFiles = {
	...Object.fromEntries(
		['knead-skill-index.mjs', 'knead-docs-pages.mjs'].map((file) => [
			`scripts/${file}`,
			readFileSync(path.join(path.dirname(script), file), 'utf8')
		])
	),
	'packages/core/public-surface.json': surfaceOf('variant'),
	'packages/core/source.json': surfaceOf('variant'),
	'packages/core/scripts/public-surface.mjs':
		"import { readFileSync } from 'node:fs';\nprocess.stdout.write(readFileSync(new URL('../source.json', import.meta.url), 'utf8'));\n",
	'apps/docs/site.json': '{ "base": "", "public": false }\n',
	'apps/docs/src/content/docs/parts/button.mdx':
		'---\ntitle: Button\ngroup: \'Actions and overlays\'\n---\n\n<Reference of="Button" />\n',
	'stand-ins/log.mjs': `import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
export const version = JSON.parse(readFileSync('packages/core/package.json', 'utf8')).version;
const origin = execFileSync('git', ['ls-remote', '--tags', 'origin'], { encoding: 'utf8' });
export async function log(what) {
	const registry = JSON.parse(readFileSync('packages/core/package.json', 'utf8')).publishConfig.registry;
	const theme = await fetch(registry + '@kneadui/theme-knead');
	const published = theme.ok && version in (await theme.json()).versions;
	appendFileSync('../log.txt', what + ' at ' + version + ', tag on origin: ' + origin.includes('v' + version) + ', published: ' + published + '\\n');
}
export const told = (what) => existsSync('../' + what);
`,
	'stand-ins/build.mjs': `import { mkdirSync, writeFileSync } from 'node:fs';
import { log, told, version } from './log.mjs';
await log('build');
if (told('page-missing')) {
	console.error("The docs don't cover the public surface: prop Button.variant: no page");
	process.exit(1);
}
if (!told('docs-not-built')) {
	mkdirSync('apps/docs/dist/site', { recursive: true });
	writeFileSync('apps/docs/dist/site/version.json', JSON.stringify({ version }));
}
if (told('build-dirties')) writeFileSync('left-by-the-build.txt', '');
`,
	'deploy/docs/deploy.mjs': `import { log, told } from '../../stand-ins/log.mjs';
await log('deploy ' + process.argv.slice(2).join(' '));
if (told('deploy-fails')) process.exit(1);
`
};

/** Writes the fixture's skill index, as `bun run --cwd packages/core surface` would. */
function writeIndex(/** @type {string} */ repo) {
	const written = spawnSync(process.execPath, ['scripts/knead-skill-index.mjs', '--write'], {
		cwd: repo,
		encoding: 'utf8'
	});
	assert.equal(written.status, 0, written.stderr);
}

describe('the CLI cuts a release against a fake registry', () => {
	/** @type {Awaited<ReturnType<typeof fakeRegistry>>} */
	let registry;
	/** @type {ReturnType<typeof fixture>} */
	let repo;
	before(async () => {
		registry = await fakeRegistry();
		// Like the real registry before 0.1.0-next.1: core published once, theme never.
		registry.seed('@kneadui/core', '0.1.0-next.0', ['latest', 'next']);
		repo = publishingFixture(registry);
		repo.changeset('feature', { '@kneadui/core': 'minor', '@kneadui/theme-knead': 'minor' });
		repo.commit('changeset');
	});
	after(async () => {
		repo?.cleanup();
		await registry?.close();
	});

	test('a dry run with a pending minor prints the plan and changes nothing', async () => {
		const before = repo.snapshot();
		const run = await repo.releaseAsync(['--dry-run']);
		assert.equal(run.status, 0, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.match(
			run.stdout,
			/@kneadui\/core 0\.1\.0-next\.0 -> 0\.1\.0-next\.1, published on next; latest moved/
		);
		assert.match(
			run.stdout,
			/@kneadui\/theme-knead 0\.1\.0-next\.0 -> 0\.1\.0-next\.1, published on next; latest moved/
		);
		assert.match(
			run.stdout,
			new RegExp(
				`bun publish --dry-run: @kneadui/core@0\\.1\\.0-next\\.0 on next to ${registry.url.replace(/[.]/g, '\\.')}`
			)
		);
		assert.match(run.stdout, /Would skip the docs: apps\/docs\/site\.json has no address/);
		assert.match(run.stdout, /Dry run finished/);
		assert.deepEqual(repo.snapshot(), before, 'the dry run changed the repo or origin');
		assert.deepEqual(registry.writes(), [], 'the dry run wrote to the registry');
		assert.deepEqual(registry.tagsOf('@kneadui/core'), {
			latest: '0.1.0-next.0',
			next: '0.1.0-next.0'
		});
	});

	test('a real prerelease commits, tags, pushes and publishes both on next with latest', async () => {
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 0, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.deepEqual(registry.publishes(), [
			'@kneadui/core@0.1.0-next.1 on next',
			'@kneadui/theme-knead@0.1.0-next.1 on next'
		]);
		for (const name of ['@kneadui/core', '@kneadui/theme-knead'])
			assert.deepEqual(registry.tagsOf(name), { latest: '0.1.0-next.1', next: '0.1.0-next.1' });
		const origin = (/** @type {string[]} */ args) => {
			const result = spawnSync('git', args, { cwd: repo.origin, env: repo.env, encoding: 'utf8' });
			assert.equal(result.status, 0, result.stderr);
			return result.stdout.trim();
		};
		assert.equal(origin(['log', '-1', '--format=%s', 'main']), 'release: v0.1.0-next.1');
		assert.equal(origin(['cat-file', '-t', 'refs/tags/v0.1.0-next.1']), 'tag');
		assert.equal(origin(['rev-parse', 'v0.1.0-next.1^{commit}']), origin(['rev-parse', 'main']));
		assert.equal(repo.snapshot().status, '', 'the release left the tree dirty');
		// The docs were built before the tag, and the tagged index names the released version.
		assert.equal(
			repo.log().at(-1),
			'build at 0.1.0-next.0, tag on origin: false, published: false'
		);
		assert.match(
			origin(['show', 'v0.1.0-next.1:skills/knead/references/index.md']),
			/written: 0\.1\.0-next\.1\./
		);
		assert.match(
			run.stdout,
			/Released v0\.1\.0-next\.1[\s\S]*Skipped the docs: apps\/docs\/site\.json has no address, because the docs site isn't online yet/
		);
		assert.ok(!repo.log().some((line) => line.startsWith('deploy')));
	});

	test('a second run refuses with nothing to release', async () => {
		const before = repo.snapshot();
		const writes = registry.writes().length;
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 1, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.match(
			run.stderr.trim(),
			/^Refused: nothing to release: v0\.1\.0-next\.1 is already published with its dist-tags/
		);
		assert.deepEqual(repo.snapshot(), before);
		assert.equal(registry.writes().length, writes);
	});

	test('a resume on the pushed tag publishes only what is missing and fixes the dist-tags', async () => {
		// As if theme's publish had failed and core's latest had never moved.
		registry.packages.delete('@kneadui/theme-knead');
		registry.packages.get('@kneadui/core').distTags.latest = '0.1.0-next.0';
		const published = registry.publishes().length;
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 0, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.match(run.stdout, /Skipping @kneadui\/core@0\.1\.0-next\.1: already on the registry/);
		assert.deepEqual(registry.publishes().slice(published), [
			'@kneadui/theme-knead@0.1.0-next.1 on next'
		]);
		for (const name of ['@kneadui/core', '@kneadui/theme-knead'])
			assert.deepEqual(registry.tagsOf(name), { latest: '0.1.0-next.1', next: '0.1.0-next.1' });
	});

	test('a stable release after changeset pre exit publishes on latest and moves next', async () => {
		const bin = path.join(
			path.dirname(script),
			'..',
			'node_modules',
			'@changesets',
			'cli',
			'bin.js'
		);
		const exit = spawnSync(process.execPath, [bin, 'pre', 'exit'], {
			cwd: repo.repo,
			env: repo.env,
			encoding: 'utf8'
		});
		assert.equal(exit.status, 0, exit.stderr);
		repo.commit('exit pre mode');
		const published = registry.publishes().length;
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 0, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.deepEqual(registry.publishes().slice(published), [
			'@kneadui/core@0.1.0 on latest',
			'@kneadui/theme-knead@0.1.0 on latest'
		]);
		for (const name of ['@kneadui/core', '@kneadui/theme-knead'])
			assert.deepEqual(registry.tagsOf(name), { latest: '0.1.0', next: '0.1.0' });
		assert.equal(repo.git(['describe', '--exact-match', 'HEAD']), 'v0.1.0');
	});
});

describe('the docs and the skill index follow the release', { concurrency: 4 }, () => {
	/**
	 * A repo with a pending minor, and its registry.
	 * @param {string} name
	 * @param {(repo: ReturnType<typeof fixture>, registry: Awaited<ReturnType<typeof fakeRegistry>>) => Promise<void>} body
	 */
	const releaseTest = (name, body) =>
		test(name, async () => {
			const registry = await fakeRegistry();
			const repo = publishingFixture(registry);
			try {
				repo.changeset('feature', { '@kneadui/core': 'minor', '@kneadui/theme-knead': 'minor' });
				repo.commit('changeset');
				await body(repo, registry);
			} finally {
				repo.cleanup();
				await registry.close();
			}
		});

	/** Both runs refuse, with the repo, origin, the registry and the docs as they were. */
	async function assertGateRefuses(repo, registry, pattern) {
		const before = repo.snapshot();
		for (const args of [['--dry-run'], []]) {
			const run = await repo.releaseAsync(args);
			assert.equal(run.status, 1, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
			const refused = run.stderr.split(/\r?\n/).filter((line) => line.startsWith('Refused: '));
			assert.equal(refused.length, 1, run.stderr);
			assert.match(refused[0], pattern);
			assert.deepEqual(repo.snapshot(), before);
			assert.deepEqual(registry.writes(), []);
			assert.ok(!repo.log().some((line) => line.startsWith('deploy')));
		}
	}

	const address = (/** @type {ReturnType<typeof fixture>} */ repo) => {
		repo.write('apps/docs/site.json', { base: 'https://docs.example.net', public: false });
		writeIndex(repo.repo);
		repo.commit('the docs have an address');
	};

	releaseTest('a stale skill index is refused before anything is built', async (repo, registry) => {
		const index = path.join(repo.repo, 'skills/knead/references/index.md');
		writeFileSync(index, readFileSync(index, 'utf8').replace('variant', 'kind'));
		repo.commit('a stale index');
		await assertGateRefuses(
			repo,
			registry,
			/skills\/knead\/references\/index\.md, the skill's index, differs from a fresh one .*run node scripts\/knead-skill-index\.mjs --write, commit and push/
		);
		assert.deepEqual(repo.log(), []);
	});

	releaseTest('a public name missing from the record is refused', async (repo, registry) => {
		repo.write('packages/core/source.json', surfaceOf('variant', 'tone'));
		repo.commit('a new prop nobody recorded');
		await assertGateRefuses(
			repo,
			registry,
			/packages\/core\/public-surface\.json isn't what @kneadui\/core's source gives, so a public name could go without a docs page/
		);
		assert.deepEqual(repo.log(), []);
	});

	releaseTest('a public name without a docs page is refused', async (repo, registry) => {
		repo.tell('page-missing');
		await assertGateRefuses(
			repo,
			registry,
			/bun run build failed \(exit 1\).*a public name without a page stops a release\. Nothing was versioned, tagged, published or deployed\./
		);
	});

	releaseTest('a build that leaves the docs out is refused', async (repo, registry) => {
		repo.tell('docs-not-built');
		await assertGateRefuses(
			repo,
			registry,
			/didn't build the docs at 0\.1\.0-next\.0 \(apps\/docs\/dist\/site\/version\.json is missing\)/
		);
	});

	releaseTest('a dirty tree is refused, before the build and after it', async (repo, registry) => {
		repo.write('stray.txt', 'left over\n');
		await assertGateRefuses(repo, registry, /working tree isn't clean \(stray\.txt\)/);
		assert.deepEqual(repo.log(), []);
		rmSync(path.join(repo.repo, 'stray.txt'));
		repo.tell('build-dirties');
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 1);
		assert.match(run.stderr, /working tree isn't clean \(left-by-the-build\.txt\)/);
		assert.equal(repo.snapshot().tags, '');
		assert.deepEqual(registry.writes(), []);
	});

	releaseTest('a tag that already exists is refused', async (repo, registry) => {
		repo.git(['tag', '-a', 'v0.1.0-next.1', '-m', 'made by hand']);
		await assertGateRefuses(repo, registry, /the tag v0\.1\.0-next\.1 already exists here/);
	});

	releaseTest('a refusal while versioning puts the files back', async (repo, registry) => {
		// The commit fails, after changeset, the lockfile and the index have changed.
		const hook = path.join(repo.repo, '.git/hooks/pre-commit');
		mkdirSync(path.dirname(hook), { recursive: true });
		writeFileSync(hook, '#!/bin/sh\necho no commits today >&2\nexit 1\n', { mode: 0o755 });
		const before = repo.snapshot();
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 1, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.match(
			run.stderr,
			/Refused: git commit failed: no commits today\. The files are back as they were, and nothing was tagged or published\./
		);
		assert.deepEqual(repo.snapshot(), before);
		assert.deepEqual(registry.writes(), []);
	});

	releaseTest('with an address, the docs deploy from the tag after publishing', async (repo) => {
		address(repo);
		const before = repo.snapshot();
		const dry = await repo.releaseAsync(['--dry-run']);
		assert.equal(dry.status, 0, dry.stderr);
		assert.match(
			dry.stdout,
			/Would then run node deploy\/docs\/deploy\.mjs --tag v0\.1\.0-next\.1\./
		);
		assert.match(repo.log().at(-1) ?? '', /^deploy --dry-run at/);
		assert.deepEqual(repo.snapshot(), before);

		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 0, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.deepEqual(repo.log().slice(-2), [
			'build at 0.1.0-next.0, tag on origin: false, published: false',
			'deploy --tag v0.1.0-next.1 at 0.1.0-next.1, tag on origin: true, published: true'
		]);
		const again = await repo.releaseAsync([]);
		assert.equal(again.status, 1);
		assert.match(
			again.stderr,
			/To update only the docs, run node deploy\/docs\/deploy\.mjs --tag v0\.1\.0-next\.1\./
		);
	});

	releaseTest('a failed docs deploy leaves the release published', async (repo, registry) => {
		address(repo);
		repo.tell('deploy-fails');
		const run = await repo.releaseAsync([]);
		assert.equal(run.status, 2, `stdout: ${run.stdout}\nstderr: ${run.stderr}`);
		assert.doesNotMatch(run.stderr, /Refused/);
		assert.match(
			run.stderr,
			/v0\.1\.0-next\.1 is released and stays published, but updating the docs failed .*rerun only the docs from the repository root: node deploy\/docs\/deploy\.mjs --tag v0\.1\.0-next\.1$/m
		);
		assert.deepEqual(registry.publishes(), [
			'@kneadui/core@0.1.0-next.1 on next',
			'@kneadui/theme-knead@0.1.0-next.1 on next'
		]);
		assert.equal(repo.snapshot().tags, 'v0.1.0-next.1');
	});
});

test('arguments: --dry-run, --major and --publish', () => {
	const none = { dryRun: false, major: false, publish: false, help: false };
	assert.deepEqual(parseArgs([]), none);
	assert.deepEqual(parseArgs(['--dry-run', '--major']), { ...none, dryRun: true, major: true });
	assert.deepEqual(parseArgs(['--publish']), { ...none, publish: true });
	assertRefused(() => parseArgs(['--force']), /unknown argument --force/);
});

// ---------------------------------------------------------------------------------------------
// Registry guard

test('the registry is the one release.json names, public npm included', () => {
	const named = (/** @type {unknown} */ registry) =>
		expectedRegistry({}, JSON.stringify({ registry }));
	assert.equal(named('https://registry.example.com'), 'https://registry.example.com/');
	assert.equal(named(PUBLIC_NPM), PUBLIC_NPM);
	assertRefused(() => named('https://www.npmjs.com/'), /for public npm it must be/);
	assertRefused(() => named('http://registry.example.com/'), /isn't an https registry URL/);
	assertRefused(() => named(undefined), /registry is unset/);
	assertRefused(() => expectedRegistry({}), /release\.json can't be read/);
});

test('a test may name a loopback registry instead, and only that', () => {
	assert.equal(
		expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'http://127.0.0.1:4873' }),
		'http://127.0.0.1:4873/'
	);
	assert.equal(
		expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'http://LOCALHOST:4873/' }),
		'http://localhost:4873/'
	);
	assert.equal(
		expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'http://[::1]:4873/' }),
		'http://[::1]:4873/'
	);
	assertRefused(
		() => expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'https://registry.npmjs.org/' }),
		/public npm/
	);
	assertRefused(
		() => expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'https://npmjs.com/' }),
		/public npm/
	);
	assertRefused(
		() => expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'http://127.0.0.1.example.com/' }),
		/only for a test registry/
	);
	assertRefused(
		() => expectedRegistry({ KNEAD_RELEASE_REGISTRY: 'not a url' }),
		/isn't an http\(s\) registry URL/
	);
});

// ---------------------------------------------------------------------------------------------
// Plan

test('the plan: one version for every package, or nothing pending', () => {
	const publishable = [core, theme].map((manifest) => ({ dir: '', relative: '', manifest }));
	const none = checkPlan({ changesets: [], releases: [] }, publishable);
	assert.equal(none.pending, false);
	assert.equal(none.version, '0.1.0-next.0');
	const planned = checkPlan(
		{
			releases: [
				{
					name: '@kneadui/core',
					type: 'minor',
					oldVersion: '0.1.0-next.0',
					newVersion: '0.1.0-next.1'
				},
				{
					name: '@kneadui/theme-knead',
					type: 'minor',
					oldVersion: '0.1.0-next.0',
					newVersion: '0.1.0-next.1'
				},
				{ name: 'knead-lab', type: 'none', oldVersion: '0.0.0', newVersion: '0.0.0' }
			]
		},
		publishable
	);
	assert.equal(planned.pending, true);
	assert.equal(planned.version, '0.1.0-next.1');
});

test('only the first public release is published outside GitHub Actions', () => {
	const none = [{ name: '@kneadui/core', versions: [], distTags: {} }];
	const some = [...none, { name: '@kneadui/host', versions: ['0.1.0'], distTags: {} }];
	checkPublisher({}, none);
	checkPublisher({ GITHUB_ACTIONS: 'true' }, some);
	assertRefused(() => checkPublisher({}, some), /runs in GitHub Actions/);
});

test('1.0 is planned only with --major, and later majors need no flag', () => {
	const step = (/** @type {string} */ from, /** @type {string} */ to) => ({
		status: {
			releases: [{ name: '@kneadui/core', type: 'major', oldVersion: from, newVersion: to }]
		},
		publishable: [{ dir: '', relative: '', manifest: { ...core, version: from } }]
	});
	const one = step('0.9.0', '1.0.0');
	assertRefused(() => checkPlan(one.status, one.publishable), /run with --major/);
	assert.equal(checkPlan(one.status, one.publishable, true).version, '1.0.0');
	const two = step('1.4.0', '2.0.0');
	assert.equal(checkPlan(two.status, two.publishable).version, '2.0.0');
});

// ---------------------------------------------------------------------------------------------
// Dist-tags

test('dist-tags: a prerelease takes latest too while no stable exists', () => {
	const [plan] = distTagPlan('0.1.0-next.1', [
		{
			name: '@kneadui/core',
			versions: ['0.1.0-next.0'],
			distTags: { latest: '0.1.0-next.0', next: '0.1.0-next.0' }
		}
	]);
	assert.equal(plan.publishTag, 'next');
	assert.deepEqual(plan.tags, { next: '0.1.0-next.1', latest: '0.1.0-next.1' });
	assert.deepEqual(missingTags(plan, { latest: '0.1.0-next.0', next: '0.1.0-next.1' }), [
		['latest', '0.1.0-next.1']
	]);

	const [unpublished] = distTagPlan('0.1.0-next.1', [
		{ name: '@kneadui/theme-knead', versions: [], distTags: {} }
	]);
	assert.deepEqual(unpublished.tags, { next: '0.1.0-next.1', latest: '0.1.0-next.1' });
});

test('dist-tags: a prerelease leaves latest alone once a stable exists', () => {
	const [plan] = distTagPlan('0.2.0-next.0', [
		{
			name: '@kneadui/core',
			versions: ['0.1.0-next.1', '0.1.0'],
			distTags: { latest: '0.1.0', next: '0.1.0' }
		}
	]);
	assert.equal(plan.publishTag, 'next');
	assert.deepEqual(plan.tags, { next: '0.2.0-next.0' });
});

test('dist-tags: a stable release takes latest and moves next to it', () => {
	const [plan] = distTagPlan('0.1.0', [
		{
			name: '@kneadui/core',
			versions: ['0.1.0-next.1'],
			distTags: { latest: '0.1.0-next.1', next: '0.1.0-next.1' }
		}
	]);
	assert.equal(plan.publishTag, 'latest');
	assert.deepEqual(plan.tags, { latest: '0.1.0', next: '0.1.0' });
});

test('dist-tags: on public npm a release sets only the tag it publishes on', () => {
	const states = [{ name: '@kneadui/core', versions: [], distTags: {} }];
	assert.deepEqual(distTagPlan('1.0.0', states, PUBLIC_NPM)[0].tags, { latest: '1.0.0' });
	assert.deepEqual(distTagPlan('1.1.0-next.0', states, PUBLIC_NPM)[0].tags, {
		next: '1.1.0-next.0'
	});
});

// ---------------------------------------------------------------------------------------------
// License policy

test('licenses: the allowlist, SPDX OR/AND, OFL for fonts only, and the tslib exception', () => {
	const ok = (license, extra = {}) =>
		checkLicense({ name: 'x', version: '1.0.0', license, ...extra }).ok;
	assert.equal(ok('MIT'), true);
	assert.equal(ok('Apache-2.0'), true);
	assert.equal(ok('ISC'), true);
	assert.equal(ok('(MIT OR GPL-3.0-only)'), true);
	assert.equal(ok('MIT AND ISC'), true);
	assert.equal(ok('MIT AND GPL-3.0-only'), false);
	assert.equal(ok('GPL-3.0-only'), false);
	assert.equal(ok('BSD-3-Clause'), false);
	assert.equal(ok('Apache-2.0 WITH LLVM-exception'), false);
	assert.equal(ok(''), false);
	assert.equal(ok('OFL-1.1'), false);
	assert.equal(ok('OFL-1.1', { font: true }), true);
	assert.equal(ok('0BSD'), false);
	assert.equal(checkLicense({ name: 'tslib', version: '2.9.1', license: '0BSD' }).ok, true);
	assert.equal(
		checkLicense({ name: 'tslib', version: '2.9.1', license: 'GPL-3.0-only' }).ok,
		false
	);
});

/** A dependency record as collectDependencies makes it. */
function dep(name, version, license, extra = {}) {
	return {
		name,
		version,
		license,
		dir: '',
		usedBy: new Set(['@kneadui/core']),
		licenseTexts: [{ file: 'LICENSE', text: `${license} license text for ${name}` }],
		notices: [],
		font: false,
		...extra
	};
}

test('a disallowed dependency license stops the run, naming package, version and license', () => {
	assertRefused(
		() =>
			checkDependencyLicenses([dep('motion', '14.14.0', 'MIT'), dep('left-pad', '1.3.0', 'WTFPL')]),
		/left-pad@1\.3\.0 is licensed WTFPL, which isn't allowed/
	);
	assertRefused(
		() => checkDependencyLicenses([dep('some-font', '5.0.0', 'OFL-1.1')]),
		/some-font@5\.0\.0 is licensed OFL-1\.1, which isn't allowed \(OFL-1\.1 is allowed for fonts only\)/
	);
	assertRefused(
		() => checkDependencyLicenses([dep('bare', '1.0.0', 'MIT', { licenseTexts: [] })]),
		/bare@1\.0\.0 ships no LICENSE file/
	);
	checkDependencyLicenses([
		dep('motion', '14.14.0', 'MIT'),
		dep('tslib', '2.9.1', '0BSD'),
		dep('inter', '5.0.0', 'OFL-1.1', { font: true })
	]);
});

test('the dependency walk follows node_modules up from each real path and refuses a missing one', () => {
	const root = mkdtempSync(path.join(tmpdir(), 'knead-walk-'));
	try {
		const pkgJson = (dir, data) => {
			mkdirSync(dir, { recursive: true });
			writeFileSync(path.join(dir, 'package.json'), JSON.stringify(data));
		};
		// An isolated layout: the store holds a and its dependency b side by side.
		const store = path.join(root, 'node_modules', '.store');
		pkgJson(path.join(store, 'a@1.0.0', 'node_modules', 'a'), {
			name: 'a',
			version: '1.0.0',
			license: 'MIT',
			dependencies: { b: '^2' }
		});
		writeFileSync(path.join(store, 'a@1.0.0', 'node_modules', 'a', 'LICENSE'), 'MIT a');
		pkgJson(path.join(store, 'a@1.0.0', 'node_modules', 'b'), {
			name: 'b',
			version: '2.0.0',
			license: 'ISC',
			optionalDependencies: { gone: '1' }
		});
		writeFileSync(path.join(store, 'a@1.0.0', 'node_modules', 'b', 'LICENSE.md'), 'ISC b');
		const pkg = path.join(root, 'packages', 'core');
		pkgJson(pkg, {});
		mkdirSync(path.join(pkg, 'node_modules'));
		symlinkSync(
			path.join(store, 'a@1.0.0', 'node_modules', 'a'),
			path.join(pkg, 'node_modules', 'a'),
			'junction'
		);
		const manifest = {
			name: '@kneadui/core',
			version: '0.1.0',
			dependencies: { a: '^1' },
			peerDependencies: { svelte: '^5' }
		};
		const { dependencies, peers } = collectDependencies([
			{ dir: pkg, relative: 'packages/core', manifest }
		]);
		assert.deepEqual(
			dependencies.map((d) => `${d.name}@${d.version} ${d.license}`),
			['a@1.0.0 MIT', 'b@2.0.0 ISC']
		);
		assert.deepEqual(dependencies[1].licenseTexts, [{ file: 'LICENSE.md', text: 'ISC b' }]);
		assert.deepEqual(peers, [
			{ name: 'svelte', range: '^5', optional: false, of: '@kneadui/core' }
		]);

		const broken = { ...manifest, dependencies: { a: '^1', missing: '^1' } };
		assertRefused(
			() => collectDependencies([{ dir: pkg, relative: 'packages/core', manifest: broken }]),
			/missing, a dependency of @kneadui\/core, isn't installed/
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

// ---------------------------------------------------------------------------------------------
// Tarballs

/**
 * A ustar .tgz under `package/`, as npm and Bun pack it.
 * @param {Record<string, string>} files
 */
function tgz(files) {
	const blocks = [];
	for (const [relative, text] of Object.entries(files)) {
		const content = Buffer.from(text);
		let name = `package/${relative}`;
		let prefix = '';
		if (Buffer.byteLength(name) > 100) {
			const cut = name.lastIndexOf('/', 154);
			prefix = name.slice(0, cut);
			name = name.slice(cut + 1);
		}
		const header = Buffer.alloc(512);
		header.write(name, 0, 100);
		header.write('0000644\0', 100);
		header.write('0000000\0', 108);
		header.write('0000000\0', 116);
		header.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124);
		header.write('00000000000\0', 136);
		header.write('        ', 148);
		header.write('0', 156);
		header.write('ustar\0', 257);
		header.write('00', 263);
		header.write(prefix, 345, 155);
		const sum = header.reduce((total, byte) => total + byte, 0);
		header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
		blocks.push(header, content, Buffer.alloc((512 - (content.length % 512)) % 512));
	}
	blocks.push(Buffer.alloc(1024));
	return gzipSync(Buffer.concat(blocks));
}

const deps = [dep('motion', '14.14.0', 'MIT'), dep('number-flow', '0.6.2', 'MIT')];
const licenses = licensesMarkdown({
	version: '0.1.0-next.1',
	packages: ['@kneadui/core', '@kneadui/theme-knead'],
	dependencies: deps,
	peers: [{ name: 'svelte', range: '^5.40.0', optional: false, of: '@kneadui/core' }],
	vendored: []
});
const goodManifest = {
	name: '@kneadui/core',
	version: '0.1.0-next.1',
	publishConfig: { registry: LOOPBACK },
	dependencies: { motion: '^14.14.0' }
};
/** @param {Record<string, string>} [overrides] */
function tarball(overrides = {}) {
	return {
		'package.json': JSON.stringify(goodManifest),
		LICENSE: 'MIT License',
		NOTICE: 'notice',
		'CHANGELOG.md': '# changes',
		'THIRD_PARTY_LICENSES.md': licenses,
		'dist/index.js': 'export {};',
		...overrides
	};
}
const expect = {
	name: '@kneadui/core',
	version: '0.1.0-next.1',
	registry: LOOPBACK,
	requireChangelog: true,
	licenses,
	dependencies: deps,
	vendored: []
};

test('tarballs are read with node:zlib, long paths included', () => {
	const long = `dist/${'deep/'.repeat(24)}file.js`;
	const files = readTarball(tgz({ 'package.json': '{}', [long]: 'x' }));
	assert.deepEqual([...files.keys()], ['package.json', long]);
	assert.equal(files.get(long)?.toString(), 'x');
});

test('a good tarball passes inspection', () => {
	inspectTarball(readTarball(tgz(tarball())), expect);
});

test('tarball inspection refuses each missing or wrong part', () => {
	const inspect =
		(overrides, extra = {}) =>
		() =>
			inspectTarball(readTarball(tgz(tarball(overrides))), { ...expect, ...extra });
	assertRefused(
		inspect({ 'package.json': JSON.stringify({ ...goodManifest, version: '0.1.0-next.0' }) }),
		/is version 0\.1\.0-next\.0, not 0\.1\.0-next\.1/
	);
	assertRefused(
		inspect({
			'package.json': JSON.stringify({
				...goodManifest,
				publishConfig: { registry: 'https://registry.npmjs.org/' }
			})
		}),
		/publishConfig\.registry is https:\/\/registry\.npmjs\.org\/, which is public npm/
	);
	assertRefused(
		inspect({
			'package.json': JSON.stringify({
				...goodManifest,
				dependencies: { '@kneadui/theme-knead': 'workspace:*' }
			})
		}),
		/still has dependencies @kneadui\/theme-knead: workspace:\*/
	);
	for (const [field, spec] of [
		['peerDependencies', '^0.1.0-next.1'],
		['peerDependencies', '*'],
		['dependencies', '0.1.0-next.0'],
		['optionalDependencies', '~0.1.0-next.1']
	])
		assertRefused(
			inspect({
				'package.json': JSON.stringify({ ...goodManifest, [field]: { '@kneadui/core': spec } })
			}),
			new RegExp(
				`^@kneadui/core's tarball has ${field} @kneadui/core: ${spec.replace(/[.*^~]/g, '\\$&')}, ` +
					'not exactly 0\\.1\\.0-next\\.1;'
			)
		);
	const noNotice = tarball();
	delete noNotice.NOTICE;
	assertRefused(() => inspectTarball(readTarball(tgz(noNotice)), expect), /has no NOTICE/);
	const noLicense = tarball();
	delete noLicense.LICENSE;
	assertRefused(() => inspectTarball(readTarball(tgz(noLicense)), expect), /has no LICENSE/);
	const noChangelog = tarball();
	delete noChangelog['CHANGELOG.md'];
	assertRefused(
		() => inspectTarball(readTarball(tgz(noChangelog)), expect),
		/has no CHANGELOG\.md/
	);
	inspectTarball(readTarball(tgz(noChangelog)), { ...expect, requireChangelog: false });
	const short = licensesMarkdown({
		version: '0.1.0-next.1',
		packages: ['@kneadui/core'],
		dependencies: [deps[0]],
		peers: [],
		vendored: []
	});
	assertRefused(
		inspect({ 'THIRD_PARTY_LICENSES.md': short }, { licenses: short }),
		/doesn't name number-flow@0\.6\.2/
	);
	assertRefused(inspect({ 'THIRD_PARTY_LICENSES.md': 'stale' }), /isn't this release's/);
});

test('an exact @kneadui peer passes inspection, and other dependencies keep their ranges', () => {
	const manifest = {
		...goodManifest,
		name: '@kneadui/host',
		dependencies: { zod: '4.6.7', motion: '^14.14.0' },
		peerDependencies: { '@kneadui/core': '0.1.0-next.1', svelte: '^5.40.0' },
		optionalDependencies: { '@kneadui/theme-knead': '0.1.0-next.1' },
		// devDependencies don't reach an app's install, so they aren't held to the version.
		devDependencies: { '@kneadui/core': '0.1.0-next.0' }
	};
	inspectTarball(readTarball(tgz(tarball({ 'package.json': JSON.stringify(manifest) }))), {
		...expect,
		name: '@kneadui/host'
	});
});

test('the licenses file is deterministic and fences each text in four backticks', () => {
	const shuffled = licensesMarkdown({
		version: '0.1.0-next.1',
		packages: ['@kneadui/theme-knead', '@kneadui/core'],
		dependencies: [...deps].reverse(),
		peers: [{ name: 'svelte', range: '^5.40.0', optional: false, of: '@kneadui/core' }],
		vendored: []
	});
	// collectDependencies sorts; the markdown keeps that order and sorts the package list.
	assert.match(licenses, /^# Third-party licenses for Knead 0\.1\.0-next\.1/);
	assert.match(licenses, /\| motion \| 14\.14\.0 \| MIT \| @kneadui\/core \|/);
	assert.match(
		licenses,
		/### motion@14\.14\.0\n\nLicense: MIT\.\n\nLICENSE:\n\n````\nMIT license text for motion\n````/
	);
	assert.match(licenses, /\| svelte \| \^5\.40\.0 \| @kneadui\/core \|/);
	assert.equal(shuffled.split('\n')[2], licenses.split('\n')[2]);
	const backticks = licensesMarkdown({
		version: '1',
		packages: [],
		dependencies: [
			dep('x', '1.0.0', 'MIT', { licenseTexts: [{ file: 'LICENSE', text: 'has ```` inside' }] })
		],
		peers: [],
		vendored: []
	});
	assert.match(backticks, /`````\nhas ```` inside\n`````/);
});

// ---------------------------------------------------------------------------------------------
// Fonts and vendored Apache files

const ofl = {
	name: 'Inter',
	version: '4.0',
	source: 'https://rsms.me/inter/',
	license: 'OFL-1.1',
	files: ['dist/fonts/inter.woff2'],
	licenseFile: 'dist/fonts/OFL.txt'
};

test('a font in a tarball needs an OFL-1.1 entry with its license file in the tarball', () => {
	const files = (extra) => readTarball(tgz({ 'package.json': '{}', ...extra }));
	assertRefused(
		() => checkFonts(files({ 'dist/fonts/inter.woff2': 'font' }), [], '@kneadui/core'),
		/ships the font dist\/fonts\/inter\.woff2, which no OFL-1\.1 entry in its third-party\.json covers/
	);
	assertRefused(
		() => checkFonts(files({ 'dist/fonts/inter.woff2': 'font' }), [ofl], '@kneadui/core'),
		/its OFL-1\.1 license file dist\/fonts\/OFL\.txt isn't in the tarball/
	);
	assertRefused(
		() =>
			checkFonts(
				files({ 'dist/fonts/inter.woff2': 'font' }),
				[{ ...ofl, license: 'MIT' }],
				'@kneadui/core'
			),
		/no OFL-1\.1 entry/
	);
	checkFonts(
		files({ 'dist/fonts/inter.woff2': 'font', 'dist/fonts/OFL.txt': 'SIL OFL 1.1' }),
		[ofl],
		'@kneadui/core'
	);
});

test('OFL-1.1 is allowed for vendored fonts only', () => {
	checkVendoredLicenses([ofl], '@kneadui/core');
	assertRefused(
		() =>
			checkVendoredLicenses(
				[{ ...ofl, files: ['dist/fonts/inter.woff2', 'dist/fonts/loader.js'] }],
				'@kneadui/core'
			),
		/Inter@4\.0, vendored in @kneadui\/core, is licensed OFL-1\.1, which isn't allowed \(OFL-1\.1 is allowed for fonts only\)/
	);
});

test('a changed vendored Apache-2.0 file must say "Changed for Knead"', () => {
	const entry = {
		name: 'focus-trap-lite',
		version: '1.2.0',
		source: 'https://example.invalid/ftl',
		license: 'Apache-2.0',
		files: ['dist/vendor/trap.js'],
		licenseFile: 'dist/vendor/LICENSE',
		changes: 'Ported to Svelte 5 runes.'
	};
	const files = (text) =>
		readTarball(tgz({ 'dist/vendor/trap.js': text, 'dist/vendor/LICENSE': 'Apache License 2.0' }));
	assertRefused(
		() => checkVendoredFiles(files('export const trap = 1;'), [entry], '@kneadui/core'),
		/@kneadui\/core's dist\/vendor\/trap\.js is changed from focus-trap-lite \(Apache-2\.0\) but doesn't say "Changed for Knead"/
	);
	checkVendoredFiles(
		files('// Changed for Knead: ported to runes.\nexport const trap = 1;'),
		[entry],
		'@kneadui/core'
	);
	const { changes, ...unchanged } = entry;
	checkVendoredFiles(files('export const trap = 1;'), [unchanged], '@kneadui/core');
	assertRefused(
		() =>
			checkVendoredFiles(
				readTarball(tgz({ 'dist/vendor/LICENSE': 'x' })),
				[entry],
				'@kneadui/core'
			),
		/missing dist\/vendor\/trap\.js, vendored from focus-trap-lite/
	);
});
