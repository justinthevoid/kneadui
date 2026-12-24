// Cuts a Knead release: every @kneadui package at one version, to the registry release.json names.
//
//   bun run release [--dry-run] [--major]   (node scripts/release.mjs, from the root, on main)
//   node scripts/release.mjs --publish      (GitHub Actions, on the pushed release tag; by hand
//                                            only for the first release, after `npm login`)
//
// When release.json names public npm, a run here stops after step 4: the pushed tag starts
// .github/workflows/release.yml, which runs steps 3 and 5 with --publish and npm's trusted
// publishing, so no npm token exists anywhere. 1.0 needs --major, so no changeset reaches it alone.
//
// 1. Preflight: the repository root, on main, a clean tree, and HEAD equal to origin/main after
//    a fetch. Every publishable workspace package is @kneadui/*, names that registry in
//    publishConfig.registry and shares one version; npm's @kneadui:registry route names it too.
//    Every shipped dependency's license is allowed.
// 2. Plan: `changeset status`. With no pending changesets, HEAD must already be the pushed release
//    tag (a resume after a failed publish).
// 3. Gate: each package's recorded public surface and the skill's index are what a fresh one would
//    be. Then `bun run build`, whose docs build fails when a public name has no page, and the
//    single-copy check. Nothing has changed yet, so a refusal up to here needs no undoing.
// 4. Version: pending changesets are versioned and the skill's index is written at the new version,
//    all committed as `release: v<ver>`, tagged `v<ver>` (annotated) and pushed atomically. A
//    refusal before the tag puts the files back.
// 5. Publish: write THIRD_PARTY_LICENSES.md into every package, pack with Bun (which builds core
//    and host again), inspect each tarball, publish what the registry lacks (prereleases on `next`,
//    stable on `latest`) and set the dist-tags. Before any
//    publish, `bun publish --dry-run` must report the expected registry too: Bun routes a
//    scoped package by its own reading of .npmrc and ignores --registry when a scope route exists.
// 6. Docs: deploy/docs/deploy.mjs rebuilds the docs from the tag, puts them on Cloudflare and checks
//    who can open them. Skipped while apps/docs/site.json has no address. A failure here leaves the release
//    published, says how to rerun only this step, and exits 2.
//
// --dry-run runs every check, the build and the pack, prints the plan and the docs' steps, and runs
// `bun publish --dry-run`; it never commits, tags, pushes, publishes, moves a dist-tag or deploys.
// Any refusal prints one line, `Refused: ...`, to stderr and exits 1.
//
// KNEAD_RELEASE_REGISTRY points a test at a loopback registry, and never at public npm.
// The script reads no token: bun and npm read ~/.npmrc themselves.
import { spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
	LICENSES_FILE,
	Refusal,
	SCOPE,
	checkDependencyLicenses,
	checkPlan,
	checkPublisher,
	checkReleaseVersion,
	checkRoute,
	checkVendoredLicenses,
	collectDependencies,
	distTagPlan,
	expectedRegistry,
	inspectTarball,
	isPrerelease,
	isPublicNpm,
	licensesMarkdown,
	missingTags,
	parseArgs,
	publishablePackages,
	readTarball,
	readVendored,
	refuse,
	workspacePackages
} from './release-lib.mjs';

const require = createRequire(import.meta.url);

/**
 * @typedef {{ status: number, stdout: string, stderr: string }} RunResult
 */

/**
 * The environment for every command: PATH without the node_modules/.bin folders `bun run
 * release` prepended (each `bun run` below adds its own again) and without repeats. Nested
 * runs otherwise stack those folders, and on Windows cmd.exe stops finding commands once PATH
 * nears its 8191-character limit (publint's `bun pack` failed that way). It also means `bun`
 * here is the installed Bun, not a copy some ancestor folder's node_modules/.bin holds. When
 * Node started through a mise shim, the install folders mise prepended go too, as long as the
 * mise shims folder stays on PATH to reach those tools.
 */
const childEnv = (() => {
	/** @type {Record<string, string | undefined>} */
	const env = { ...process.env };
	const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH');
	if (key === undefined) return env;
	const windows = process.platform === 'win32';
	const separator = windows ? ';' : ':';
	const id = (/** @type {string} */ entry) => {
		const trimmed = entry.replace(/[\\/]+$/, '');
		return windows ? trimmed.toLowerCase().replace(/\//g, '\\') : trimmed;
	};
	const entries = (env[key] ?? '').split(separator).filter((entry) => id(entry) !== '');
	const shim = env.__MISE_SHIM_TARGET;
	const installs =
		shim && entries.some((entry) => /[\\/]mise[\\/]shims$/i.test(id(entry)))
			? id(path.dirname(path.dirname(path.dirname(shim))))
			: undefined;
	const seen = new Set();
	env[key] = entries
		.filter((entry) => {
			const current = id(entry);
			if (seen.has(current) || /[\\/]node_modules[\\/]\.bin$/i.test(current)) return false;
			if (installs && /[\\/]mise[\\/]installs$/i.test(installs) && current.startsWith(installs))
				return false;
			seen.add(current);
			return true;
		})
		.join(separator);
	return env;
})();

/**
 * Runs a command. Captured output comes back; inherited output streams to this terminal.
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd: string, inherit?: boolean, shell?: boolean }} options
 * @returns {RunResult}
 */
function run(command, args, { cwd, inherit = false, shell = false, terminal = false }) {
	const result = spawnSync(command, args, {
		cwd,
		env: childEnv,
		encoding: 'utf8',
		stdio: terminal
			? 'inherit'
			: inherit
				? ['ignore', 'inherit', 'inherit']
				: ['ignore', 'pipe', 'pipe'],
		shell,
		windowsHide: true
	});
	if (result.error) refuse(`couldn't run ${command}: ${result.error.message}.`);
	return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** @param {string} text */
function firstLine(text) {
	return (
		text
			.split('\n')
			.map((line) => line.trim())
			.find(Boolean) ?? 'no output'
	);
}

/**
 * The `error:` line of a Bun failure, else its last line.
 * @param {string} text
 */
function errorLine(text) {
	const lines = text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	return (lines.find((line) => /^error:/i.test(line)) ?? lines.at(-1) ?? 'no output').replace(
		/\.$/,
		''
	);
}

/**
 * The informative line of a changeset failure, past its banner.
 * @param {string} text
 */
function changesetError(text) {
	const lines = text
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => line && !/^🦋 (changeset v|Exited with code)/u.test(line));
	return (lines.find((line) => /^(Error:|- )/.test(line)) ?? lines[0] ?? 'no output').replace(
		/\.$/,
		''
	);
}

/**
 * @param {string} cwd
 * @param {string[]} args
 */
function git(cwd, args) {
	return run('git', args, { cwd });
}

/**
 * npm runs from the npm-cli.js beside this Node when it can be found (Windows can't spawn
 * npm.cmd without a shell), else through the shell.
 * @param {string} cwd
 * @param {string[]} args
 */
function npm(cwd, args, terminal = false) {
	const bin = path.dirname(process.execPath);
	const cli = [
		path.join(bin, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
		path.join(bin, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
	].find((file) => existsSync(file));
	if (cli) return run(process.execPath, [cli, ...args], { cwd, terminal });
	return run('npm', args, { cwd, terminal, shell: process.platform === 'win32' });
}

/**
 * Bun, for the build, pack and publish.
 * @param {string} cwd
 * @param {string[]} args
 * @param {boolean} [inherit]
 */
function bun(cwd, args, inherit = true) {
	return run('bun', args, { cwd, inherit });
}

/** @param {string} file */
function realPath(file) {
	const resolved = realpathSync(path.resolve(file));
	return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * `git status --porcelain -z` as a list of paths.
 * @param {string} root
 */
function changedPaths(root) {
	const status = git(root, ['status', '--porcelain', '-z', '--untracked-files=all']);
	if (status.status !== 0) refuse(`git status failed: ${firstLine(status.stderr)}.`);
	const entries = status.stdout.split('\0').filter(Boolean);
	const paths = [];
	for (let i = 0; i < entries.length; i++) {
		const code = entries[i].slice(0, 2);
		paths.push(entries[i].slice(3));
		if (code.includes('R') || code.includes('C')) paths.push(entries[++i]);
	}
	return paths;
}

/** @param {string[]} paths */
function listed(paths) {
	const shown = paths.slice(0, 6).join(', ');
	return paths.length > 6 ? `${shown} and ${paths.length - 6} more` : shown;
}

// ---------------------------------------------------------------------------------------------
// Git preflight

/** @param {string} root */
function checkRepository(root) {
	const top = git(root, ['rev-parse', '--show-toplevel']);
	if (top.status !== 0) refuse(`${root} isn't inside a git repository.`);
	if (realPath(top.stdout.trim()) !== realPath(root))
		refuse(`run the release from the repository root, ${top.stdout.trim()}, not ${root}.`);
	if (!existsSync(path.join(root, 'package.json')))
		refuse(`${root} has no package.json, so it isn't the Knead workspace.`);
	const branch = git(root, ['symbolic-ref', '--short', '-q', 'HEAD']);
	if (branch.status !== 0) {
		const head = git(root, ['rev-parse', '--short', 'HEAD']).stdout.trim();
		refuse(
			`HEAD is detached${head ? ` at ${head}` : ''}; releases are cut from main, so check out main.`
		);
	}
	const name = branch.stdout.trim();
	if (name !== 'main') refuse(`the branch is ${name}; releases are cut from main only.`);
	const dirty = changedPaths(root);
	if (dirty.length > 0)
		refuse(`the working tree isn't clean (${listed(dirty)}); commit, stash or remove those first.`);
}

/**
 * --publish runs on a checkout of the tag, not on main: the tree must be clean, and the commit
 * already part of origin's main.
 * @param {string} root
 */
function checkTagCheckout(root) {
	const dirty = changedPaths(root);
	if (dirty.length > 0) refuse(`the working tree isn't clean (${listed(dirty)}).`);
	if (git(root, ['fetch', '--no-tags', 'origin', 'main']).status !== 0)
		refuse("can't fetch main from origin.");
	if (git(root, ['merge-base', '--is-ancestor', 'HEAD', 'FETCH_HEAD']).status !== 0)
		refuse("this commit isn't part of origin's main, and only main is released.");
}

/** @param {string} root */
function checkSynced(root) {
	const fetch = git(root, ['fetch', '--no-tags', 'origin', 'main']);
	if (fetch.status !== 0)
		refuse(
			`can't fetch main from origin (${firstLine(fetch.stderr)}); the release needs origin to check main is pushed.`
		);
	// Tags on their own and best effort: git rejects a local tag that differs from origin's
	// ("would clobber existing tag"), and checkReleaseTag compares the release tag with origin's.
	git(root, ['fetch', '--tags', 'origin']);
	const counts = git(root, ['rev-list', '--left-right', '--count', 'HEAD...origin/main']);
	if (counts.status !== 0)
		refuse(`can't compare main with origin/main: ${firstLine(counts.stderr)}.`);
	const [ahead, behind] = counts.stdout.trim().split(/\s+/).map(Number);
	if (ahead > 0 && behind > 0)
		refuse(
			`main and origin/main have diverged (${ahead} ahead, ${behind} behind); pull and resolve, then push, and run the release again.`
		);
	if (ahead > 0)
		refuse(`main is ${ahead} commit${ahead === 1 ? '' : 's'} ahead of origin/main; push first.`);
	if (behind > 0)
		refuse(`main is ${behind} commit${behind === 1 ? '' : 's'} behind origin/main; pull first.`);
}

/**
 * HEAD must carry `v<version>`, and origin must hold the same tag.
 * @param {string} root
 * @param {string} version
 */
function checkReleaseTag(root, version) {
	const tag = `v${version}`;
	const tags = git(root, ['tag', '--points-at', 'HEAD'])
		.stdout.split('\n')
		.map((t) => t.trim())
		.filter(Boolean);
	if (!tags.includes(tag))
		refuse(
			`nothing to release: there are no pending changesets and HEAD isn't the release tag ${tag}${tags.length > 0 ? ` (HEAD carries ${tags.join(', ')})` : ''}; add a changeset to cut a release.`
		);
	const local = git(root, ['rev-parse', `refs/tags/${tag}`]).stdout.trim();
	const remote = git(root, ['ls-remote', 'origin', `refs/tags/${tag}`]);
	if (remote.status !== 0)
		refuse(
			`can't read tags from origin (${firstLine(remote.stderr)}); check the network and try again.`
		);
	const line = remote.stdout
		.split('\n')
		.find((l) => l.trim().endsWith(`\trefs/tags/${tag}`) || l.trim().endsWith(` refs/tags/${tag}`));
	if (!line)
		refuse(
			`HEAD is tagged ${tag} but origin doesn't have the tag; push the tag: git push origin ${tag}.`
		);
	if (line.split(/\s+/)[0] !== local)
		refuse(`origin's ${tag} isn't the local ${tag}; find out which is right before releasing.`);
	return tag;
}

/**
 * A release never reuses a tag, so refuse before anything is versioned.
 * @param {string} root
 * @param {string} tag
 */
function checkTagFree(root, tag) {
	if (git(root, ['rev-parse', '-q', '--verify', `refs/tags/${tag}`]).status === 0)
		refuse(
			`the tag ${tag} already exists here, but the changesets plan ${tag} again; find out what it is before releasing.`
		);
	const remote = git(root, ['ls-remote', 'origin', `refs/tags/${tag}`]);
	if (remote.status !== 0)
		refuse(
			`can't read tags from origin (${firstLine(remote.stderr)}); check the network and try again.`
		);
	if (remote.stdout.trim() !== '')
		refuse(
			`origin already has the tag ${tag}, but the changesets plan ${tag} again; find out what it is before releasing.`
		);
}

// ---------------------------------------------------------------------------------------------
// The docs and the skill's index

const INDEX_FILE = 'skills/knead/references/index.md';
const DOCS_VERSION = 'apps/docs/dist/site/version.json';
const DOCS_DEPLOY = 'deploy/docs/deploy.mjs';

/** @param {string} tag */
const docsCommand = (tag) => `node ${DOCS_DEPLOY} --tag ${tag}`;

/**
 * The docs site's address in apps/docs/site.json, or '' while the site isn't online.
 * @param {string} root
 */
function docsAddress(root) {
	let base;
	try {
		base = JSON.parse(readFileSync(path.join(root, 'apps/docs/site.json'), 'utf8')).base;
	} catch {
		refuse("apps/docs/site.json can't be read; it holds the docs site's address.");
	}
	if (typeof base !== 'string') refuse('apps/docs/site.json has no "base"; use "" for no address.');
	return base;
}

/**
 * Each package's recorded public surface must be what its source gives, since the docs and the
 * index are held to the record.
 * @param {string} root
 * @param {import('./release-lib.mjs').WorkspacePackage[]} publishable
 */
function checkSurfaces(root, publishable) {
	for (const pkg of publishable) {
		const script = path.join(pkg.dir, 'scripts', 'public-surface.mjs');
		if (!existsSync(script)) continue;
		const { name } = pkg.manifest;
		const current = run(process.execPath, [script], { cwd: root });
		if (current.status !== 0)
			refuse(`can't read ${name}'s public surface (${errorLine(current.stderr)}).`);
		const recorded = readFileSync(path.join(pkg.dir, 'public-surface.json'), 'utf8');
		if (recorded.replaceAll('\r\n', '\n') !== current.stdout.replaceAll('\r\n', '\n'))
			refuse(
				`${pkg.relative}/public-surface.json isn't what ${name}'s source gives, so a public name could go without a docs page; run bun run --cwd ${pkg.relative} surface, give each new name its page, commit and push.`
			);
	}
}

/** @param {string} root */
function checkIndex(root) {
	const check = run(process.execPath, ['scripts/knead-skill-index.mjs', '--check'], { cwd: root });
	if (check.status !== 0)
		refuse(
			`${INDEX_FILE}, the skill's index, differs from a fresh one (${errorLine(check.stderr)}); run node scripts/knead-skill-index.mjs --write, commit and push.`
		);
}

/**
 * Builds everything, the docs included, and checks the docs were really built at this version.
 * @param {string} root
 * @param {string} version the version the tree carries now
 * @param {string} left what a refusal leaves behind
 */
function buildPhase(root, version, left) {
	console.log('Building: bun run build, with the docs, then bun run check:single-copy.');
	const built = path.join(root, DOCS_VERSION);
	rmSync(built, { force: true });
	const build = bun(root, ['run', 'build']);
	if (build.status !== 0)
		refuse(
			`bun run build failed (exit ${build.status}); see its output above. The docs are part of it, so a public name without a page stops a release. ${left}`
		);
	const docs = existsSync(built) ? JSON.parse(readFileSync(built, 'utf8')).version : undefined;
	if (docs !== version)
		refuse(
			`bun run build didn't build the docs at ${version} (${DOCS_VERSION} ${docs ? `says ${docs}` : 'is missing'}). ${left}`
		);
	const copies = bun(root, ['run', 'check:single-copy']);
	if (copies.status !== 0)
		refuse(
			`bun run check:single-copy failed (exit ${copies.status}); see its output above. ${left}`
		);
}

/**
 * After publishing: the docs, rebuilt from the tag. Never undoes or fails the release itself.
 * @param {string} root
 * @param {string} tag
 * @param {string} address
 * @param {boolean} dry
 */
function docsPhase(root, tag, address, dry) {
	if (address === '') {
		console.log(
			`${dry ? 'Would skip' : 'Skipped'} the docs: apps/docs/site.json has no address, because the docs site isn't online yet. deploy/docs/README.md says how to put it there.`
		);
		return;
	}
	if (dry) {
		console.log(`Would then run ${docsCommand(tag)}. Its steps, shown for HEAD:`);
		const steps = run(process.execPath, [DOCS_DEPLOY, '--dry-run'], { cwd: root, inherit: true });
		if (steps.status !== 0) refuse(`${DOCS_DEPLOY} --dry-run failed; see its output above.`);
		return;
	}
	const deploy = run(process.execPath, [DOCS_DEPLOY, '--tag', tag], { cwd: root, inherit: true });
	if (deploy.status === 0) return;
	console.error(
		`${tag} is released and stays published, but updating the docs failed (see the output above). Fix the cause, then rerun only the docs from the repository root: ${docsCommand(tag)}`
	);
	process.exitCode = 2;
}

// ---------------------------------------------------------------------------------------------
// Registry reads (npm view; Bun has no equivalent)

/** @param {string} registry */
function registryFlags(registry) {
	return [`--registry=${registry}`, `--${SCOPE}:registry=${registry}`];
}

/**
 * @param {string} root
 * @param {string} name
 * @param {string} registry
 * @returns {import('./release-lib.mjs').RegistryState}
 */
function registryState(root, name, registry) {
	const view = npm(root, [
		'view',
		name,
		'versions',
		'dist-tags',
		'--json',
		...registryFlags(registry)
	]);
	if (view.status !== 0) {
		if (/E404|\b404\b/.test(view.stdout + view.stderr)) return { name, versions: [], distTags: {} };
		refuse(`can't read ${name} from ${registry} (${firstLine(view.stderr)}).`);
	}
	let data;
	try {
		data = JSON.parse(view.stdout || '{}');
	} catch {
		refuse(`npm view ${name} didn't return JSON.`);
	}
	const versions = data.versions === undefined ? [] : [data.versions].flat().map(String);
	return { name, versions, distTags: data['dist-tags'] ?? {} };
}

// ---------------------------------------------------------------------------------------------
// The release

/**
 * @param {string} root
 * @param {string} registry
 */
function checkManifestsAndRoute(root, registry) {
	const publishable = publishablePackages(workspacePackages(root), registry);
	const route = npm(root, ['config', 'get', `${SCOPE}:registry`, '--workspaces=false']);
	if (route.status !== 0)
		refuse(`npm config get ${SCOPE}:registry failed: ${firstLine(route.stderr)}.`);
	const value = route.stdout.trim();
	checkRoute(`npm's ${SCOPE}:registry`, value === 'undefined' ? '' : value, registry);
	return publishable;
}

/**
 * Asks Bun, before anything is versioned or pushed, where it would publish each package: a
 * `bun publish --dry-run` from the package folder (Bun reads the workspace's .npmrc from there),
 * with --ignore-scripts so core's prepack doesn't build. The tarball probe before each publish
 * stays as well.
 * @param {import('./release-lib.mjs').WorkspacePackage[]} publishable
 * @param {string} registry
 * @param {string} publishTag
 */
function checkBunRoute(publishable, registry, publishTag) {
	for (const pkg of publishable) {
		const name = pkg.manifest.name;
		const probe = bun(
			pkg.dir,
			['publish', '--dry-run', '--ignore-scripts', '--tag', publishTag, '--registry', registry],
			false
		);
		const output = `${probe.stdout}\n${probe.stderr}`;
		if (probe.status !== 0)
			refuse(`bun publish --dry-run failed for ${name}: ${errorLine(output)}.`);
		checkRoute(
			`bun publish's registry for ${name}`,
			/^Registry:\s*(\S+)/m.exec(output)?.[1],
			registry
		);
	}
}

/** @param {string} root */
function changesetStatus(root) {
	const bin = require.resolve('@changesets/cli/bin.js');
	const dir = mkdtempSync(path.join(tmpdir(), 'knead-release-status-'));
	try {
		const output = path.join(dir, 'status.json');
		const status = run(process.execPath, [bin, 'status', '--output', output], { cwd: root });
		if (status.status !== 0 || !existsSync(output))
			refuse(`changeset status failed: ${changesetError(`${status.stderr}\n${status.stdout}`)}.`);
		return JSON.parse(readFileSync(output, 'utf8'));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const VERSION_PATHS = [
	/^packages\/[^/]+\/package\.json$/,
	/^packages\/[^/]+\/CHANGELOG\.md$/,
	/^\.changeset\//,
	/^bun\.lock$/,
	/^skills\/knead\/references\/index\.md$/
];

/**
 * Puts back what the version phase changed. The tree was clean before it, so those files' own
 * content is HEAD's. Anything else that changed is left, and returned.
 * @param {string} root
 */
function undoVersioning(root) {
	git(root, ['reset', '-q']);
	const ours = changedPaths(root).filter((file) => VERSION_PATHS.some((re) => re.test(file)));
	const tracked = new Set(git(root, ['ls-files', '-z']).stdout.split('\0'));
	for (const file of ours) if (!tracked.has(file)) rmSync(path.join(root, file), { force: true });
	const back = ours.filter((file) => tracked.has(file));
	if (back.length > 0) git(root, ['checkout', '-q', '--', ...back]);
	return changedPaths(root);
}

/**
 * changeset version, bun install and the skill's index, up to the release commit. A refusal puts the
 * files back.
 * @param {string} root
 * @param {string} version
 * @param {string} registry
 */
function versionPhase(root, version, registry) {
	const tag = `v${version}`;
	const head = git(root, ['rev-parse', 'HEAD']).stdout.trim();
	try {
		prepareVersion(root, version, registry);
		for (const args of [
			['add', '-A'],
			['commit', '-q', '-m', `release: ${tag}`],
			['tag', '-a', tag, '-m', `Knead ${version}`]
		]) {
			const step = git(root, args);
			if (step.status !== 0)
				refuse(`git ${args[0]} failed: ${firstLine(step.stderr || step.stdout)}.`);
		}
	} catch (error) {
		git(root, ['reset', '-q', head]);
		const left = undoVersioning(root);
		if (!(error instanceof Refusal)) throw error;
		refuse(
			`${error.message} ${
				left.length === 0
					? 'The files are back as they were, and nothing was tagged or published.'
					: `Nothing was tagged or published, but these files still differ: ${listed(left)}.`
			}`
		);
	}
	console.log(`Committed release: ${tag} and tagged ${tag}. Pushing main and the tag together.`);
	const push = git(root, ['push', '--atomic', 'origin', 'main', `refs/tags/${tag}`]);
	if (push.status !== 0)
		refuse(
			`git push --atomic failed (${firstLine(push.stderr)}); the release commit and tag are local only. Push them with git push --atomic origin main refs/tags/${tag}, then run the release again to publish.`
		);
}

/**
 * @param {string} root
 * @param {string} version
 * @param {string} registry
 */
function prepareVersion(root, version, registry) {
	const bin = require.resolve('@changesets/cli/bin.js');
	console.log(
		`Versioning: changeset version, bun install for the lockfile, then the skill's index.`
	);
	const versioned = run(process.execPath, [bin, 'version'], { cwd: root, inherit: true });
	if (versioned.status !== 0)
		refuse(`changeset version failed (exit ${versioned.status}); see its output above.`);
	const install = bun(root, ['install']);
	if (install.status !== 0)
		refuse(`bun install failed after versioning (exit ${install.status}); see its output above.`);
	const index = run(process.execPath, ['scripts/knead-skill-index.mjs', '--write'], { cwd: root });
	if (index.status !== 0)
		refuse(`the skill's index couldn't be written: ${errorLine(index.stderr)}.`);
	const unexpected = changedPaths(root).filter(
		(file) => !VERSION_PATHS.some((re) => re.test(file))
	);
	if (unexpected.length > 0)
		refuse(`versioning changed files it shouldn't (${listed(unexpected)}).`);
	const publishable = publishablePackages(workspacePackages(root), registry);
	const versions = new Set(publishable.map((pkg) => pkg.manifest.version));
	if (versions.size !== 1 || !versions.has(version))
		refuse(`after versioning the packages are at ${[...versions].join(', ')}, not ${version}.`);
	const copies = bun(root, ['run', 'check:single-copy']);
	if (copies.status !== 0)
		refuse(
			`bun run check:single-copy failed after versioning (exit ${copies.status}); see its output above.`
		);
}

/**
 * @param {string} root
 * @param {{ dryRun: boolean, major: boolean, publish: boolean }} args
 */
function release(root, args) {
	const settings = path.join(root, 'release.json');
	const registry = expectedRegistry(
		process.env,
		existsSync(settings) ? readFileSync(settings, 'utf8') : undefined
	);
	const dry = args.dryRun;
	const toNpm = isPublicNpm(registry);
	if (args.publish && !toNpm)
		refuse('--publish is for public npm, and release.json names another registry.');

	const checkTree = () => {
		if (args.publish) return checkTagCheckout(root);
		checkRepository(root);
		checkSynced(root);
	};
	checkTree();
	let publishable = checkManifestsAndRoute(root, registry);
	const { dependencies, peers } = collectDependencies(publishable);
	checkDependencyLicenses(dependencies);
	const vendoredByPackage = new Map(
		publishable.map((pkg) => [pkg.manifest.name, readVendored(pkg.dir, pkg.manifest.name)])
	);
	for (const [name, entries] of vendoredByPackage) checkVendoredLicenses(entries, name);

	// On the tag there is nothing left to plan: what the tag says is what is published.
	const plan = checkPlan(args.publish ? {} : changesetStatus(root), publishable, args.major);
	const version = plan.version;
	checkReleaseVersion(version);
	const tag = `v${version}`;
	const names = publishable.map((pkg) => pkg.manifest.name);
	if (plan.pending) checkTagFree(root, tag);
	else checkReleaseTag(root, version);
	if (!plan.pending && toNpm && !args.publish)
		refuse(
			`nothing to release here: ${tag} is tagged and pushed, and GitHub Actions publishes it. If that run failed, rerun it there.`
		);
	if (!toNpm) checkBunRoute(publishable, registry, isPrerelease(version) ? 'next' : 'latest');

	const address = docsAddress(root);
	const states = names.map((name) => registryState(root, name, registry));
	if (args.publish && !dry) checkPublisher(process.env, states);
	const tags = distTagPlan(version, states, registry);
	if (plan.pending) {
		const taken = states.filter((state) => state.versions.includes(version));
		if (taken.length > 0)
			refuse(
				`${taken.map((s) => `${s.name}@${version}`).join(', ')} is already on the registry, but the changesets plan ${version} again; a version is never reused.`
			);
	} else if (
		states.every(
			(state, i) =>
				state.versions.includes(version) && missingTags(tags[i], state.distTags).length === 0
		)
	) {
		refuse(
			`nothing to release: ${tag} is already published with its dist-tags; add a changeset to cut the next release.${address ? ` To update only the docs, run ${docsCommand(tag)}.` : ''}`
		);
	}

	console.log(
		`Knead release ${tag}${dry ? ' (dry run: nothing is committed, pushed, published, tagged or deployed)' : ''}, to ${registry}`
	);
	for (const [i, pkg] of publishable.entries()) {
		const state = states[i];
		const from = plan.pending ? `${pkg.manifest.version} -> ${version}` : `${version} (resuming)`;
		const where = state.versions.includes(version)
			? 'already published'
			: `published on ${tags[i].publishTag}`;
		const extra = Object.keys(tags[i].tags).filter((t) => t !== tags[i].publishTag);
		console.log(
			`  ${pkg.manifest.name} ${from}, ${where}${extra.length > 0 ? `; ${extra.join(' and ')} moved to ${version}` : ''}`
		);
	}

	checkSurfaces(root, publishable);
	checkIndex(root);
	buildPhase(
		root,
		plan.current,
		plan.pending
			? 'Nothing was versioned, tagged, published or deployed.'
			: `This run published and deployed nothing; ${tag} was already tagged and pushed.`
	);
	// The build takes minutes: it must leave the tree clean, and main must not have moved on origin.
	checkTree();

	if (plan.pending) {
		if (dry) {
			console.log(
				`Would run changeset version and bun install, write the skill's index at ${version}, commit "release: ${tag}", tag ${tag} (annotated) and push main and ${tag} atomically. The dry run packs the current ${plan.current} tree.`
			);
		} else {
			versionPhase(root, version, registry);
			if (toNpm) {
				console.log(
					`GitHub Actions publishes ${tag} to npm now (.github/workflows/release.yml). Once that run is done, update the docs with ${docsCommand(tag)}`
				);
				return;
			}
			checkRepository(root);
			checkSynced(root);
			publishable = checkManifestsAndRoute(root, registry);
			checkReleaseTag(root, version);
		}
	}

	// Publish phase.
	const packedVersion = dry && plan.pending ? plan.current : version;
	/** @type {{ packageName: string, entry: import('./release-lib.mjs').VendoredEntry, text?: string }[]} */
	const vendored = [];
	for (const pkg of publishable)
		for (const entry of vendoredByPackage.get(pkg.manifest.name) ?? []) {
			const file = entry.licenseFile ? path.join(pkg.dir, entry.licenseFile) : undefined;
			const text =
				file && existsSync(file)
					? readFileSync(file, 'utf8').replace(/\r\n?/g, '\n').replace(/\s+$/, '')
					: undefined;
			vendored.push({ packageName: pkg.manifest.name, entry, text });
		}
	const licenses = licensesMarkdown({ version, packages: names, dependencies, peers, vendored });
	for (const pkg of publishable) writeFileSync(path.join(pkg.dir, LICENSES_FILE), licenses);

	const out = mkdtempSync(path.join(tmpdir(), 'knead-release-'));
	try {
		/** @type {string[]} */
		const tarballs = [];
		for (const pkg of publishable) {
			const before = new Set(readdirSync(out));
			const pack = bun(pkg.dir, ['pm', 'pack', '--destination', out, '--quiet']);
			const made = readdirSync(out).filter((file) => file.endsWith('.tgz') && !before.has(file));
			if (pack.status !== 0 || made.length !== 1)
				refuse(`bun pm pack failed for ${pkg.manifest.name} (exit ${pack.status}).`);
			const tarball = path.join(out, made[0]);
			const files = readTarball(readFileSync(tarball));
			inspectTarball(files, {
				name: pkg.manifest.name,
				version: packedVersion,
				registry,
				requireChangelog: !dry,
				licenses,
				dependencies,
				vendored: vendoredByPackage.get(pkg.manifest.name) ?? []
			});
			console.log(
				`Packed and checked ${pkg.manifest.name}@${packedVersion}: ${files.size} files, ${LICENSES_FILE} names ${dependencies.length} dependencies.`
			);
			tarballs.push(tarball);
		}

		/** @param {number} i */
		const publishFlags = (i) => [
			'publish',
			tarballs[i],
			'--tag',
			tags[i].publishTag,
			'--registry',
			registry
		];
		/** @param {number} i */
		const npmPublish = (i) => [
			'publish',
			tarballs[i],
			'--access=public',
			`--tag=${tags[i].publishTag}`,
			...registryFlags(registry)
		];
		/** @type {number[]} */
		const toPublish = [];
		for (const [i, pkg] of publishable.entries()) {
			const name = pkg.manifest.name;
			if (states[i].versions.includes(version)) {
				console.log(`Skipping ${name}@${version}: already on the registry.`);
				continue;
			}
			toPublish.push(i);
			if (toNpm) {
				const probe = npm(root, [...npmPublish(i), '--dry-run']);
				if (probe.status !== 0)
					refuse(`npm publish --dry-run failed for ${name}: ${errorLine(probe.stderr)}.`);
				console.log(
					`npm publish --dry-run: ${name}@${packedVersion} on ${tags[i].publishTag} to ${registry}.`
				);
				continue;
			}
			// The fourth route check: bun routes a scoped package by its own reading of .npmrc and
			// ignores --registry when a scope route exists, so ask bun where it would publish.
			const probe = bun(root, [...publishFlags(i), '--dry-run'], false);
			const output = `${probe.stdout}\n${probe.stderr}`;
			if (probe.status !== 0)
				refuse(`bun publish --dry-run failed for ${name}: ${errorLine(output)}.`);
			const target = /^Registry:\s*(\S+)/m.exec(output)?.[1];
			checkRoute(`bun publish's registry for ${name}`, target, registry);
			console.log(
				`bun publish --dry-run: ${name}@${packedVersion} on ${tags[i].publishTag} to ${target}.`
			);
		}
		if (!dry)
			for (const i of toPublish) {
				const name = names[i];
				const step = toNpm ? npm(root, npmPublish(i), true) : bun(root, publishFlags(i));
				if (step.status !== 0)
					refuse(
						`${toNpm ? 'npm' : 'bun'} publish failed for ${name} (exit ${step.status}); see its output above. ${tag} is pushed: run the release again from it to resume.`
					);
				console.log(`Published ${name}@${version} on ${tags[i].publishTag}.`);
			}
		if (toNpm) {
			// npm sets each tag as it publishes, and its reads can lag, so there is nothing to compare.
			console.log(
				dry
					? 'Dry run finished: every check passed and nothing was changed.'
					: `Released ${tag}: ${names.map((n) => `${n}@${version}`).join(', ')}.`
			);
			return;
		}

		for (const [i, name] of names.entries()) {
			const current = dry ? states[i].distTags : registryState(root, name, registry).distTags;
			for (const [distTag, target] of missingTags(tags[i], current)) {
				if (dry) {
					// The publish itself would set its own tag.
					if (toPublish.includes(i) && distTag === tags[i].publishTag) continue;
					console.log(
						`Would set ${name} ${distTag} to ${target}${current[distTag] ? ` (now ${current[distTag]})` : ''}.`
					);
					continue;
				}
				const add = npm(root, [
					'dist-tag',
					'add',
					`${name}@${target}`,
					distTag,
					...registryFlags(registry)
				]);
				if (add.status !== 0)
					refuse(
						`npm dist-tag add ${name}@${target} ${distTag} failed (${firstLine(add.stderr)}); run the release again to resume.`
					);
				console.log(`Set ${name} ${distTag} to ${target}.`);
			}
		}

		if (!dry) {
			for (const [i, name] of names.entries()) {
				const after = registryState(root, name, registry);
				const wrong = missingTags(tags[i], after.distTags);
				if (!after.versions.includes(version) || wrong.length > 0)
					refuse(
						`${name} isn't as planned on the registry afterwards (${wrong.map(([t, v]) => `${t} should be ${v}, is ${after.distTags[t] ?? 'unset'}`).join('; ') || `${version} missing`}); run the release again to resume.`
					);
			}
			console.log(`Released ${tag}: ${names.map((n) => `${n}@${version}`).join(', ')}.`);
		}
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
	docsPhase(root, tag, address, dry);
	if (dry) console.log(`Dry run finished: every check passed and nothing was changed.`);
}

const usage = `Usage: bun run release [--dry-run] [--major]
       node scripts/release.mjs --publish [--dry-run]

Cuts a Knead release from main: checks the skill's index, builds everything with the docs, versions
the pending changesets, commits, tags v<version> and pushes, then packs, checks and publishes every
@kneadui package to the registry release.json names, and updates the docs site. When that is public
npm it stops after the push, and GitHub Actions publishes from the tag with --publish. --dry-run runs
every check, the build and the pack and changes nothing. --major allows the step from 0.x to 1.0.

Exits 1 when it refuses, and 2 when the release is published but the docs weren't updated.

To update only the docs: node ${DOCS_DEPLOY} --tag v<version>`;

try {
	const args = parseArgs(process.argv.slice(2));
	if (args.help) console.log(usage);
	else release(process.cwd(), args);
} catch (error) {
	if (error instanceof Refusal) {
		console.error(`Refused: ${error.message}`);
		process.exit(1);
	}
	throw error;
}
