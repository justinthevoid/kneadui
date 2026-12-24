// Pure helpers for scripts/release.mjs: argument parsing, the registry guard, manifest and plan
// checks, the dist-tag plan, the dependency walk, the license policy, the vendored-file rules,
// the licenses file and a tar.gz reader. Nothing here runs git, bun, npm or the network, so the
// release rules can be tested on their own (scripts/release.test.mjs).
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

/** Public npm. A release goes there only when release.json names it, and only from GitHub Actions. */
export const PUBLIC_NPM = 'https://registry.npmjs.org/';

/** The scope every published package carries. */
export const SCOPE = '@kneadui';

/** A release rule said no. The CLI prints `Refused: <message>` on one line and exits 1. */
export class Refusal extends Error {
	/** @param {string} message */
	constructor(message) {
		super(message);
		this.name = 'Refusal';
	}
}

/**
 * @param {string} message
 * @returns {never}
 */
export function refuse(message) {
	throw new Refusal(message);
}

// ---------------------------------------------------------------------------------------------
// Arguments

/**
 * @param {string[]} argv the arguments after the script path
 * @returns {{ dryRun: boolean, major: boolean, publish: boolean, help: boolean }}
 */
export function parseArgs(argv) {
	const args = { dryRun: false, major: false, publish: false, help: false };
	for (const arg of argv) {
		if (arg === '--dry-run') args.dryRun = true;
		else if (arg === '--major') args.major = true;
		else if (arg === '--publish') args.publish = true;
		else if (arg === '--help' || arg === '-h') args.help = true;
		else refuse(`unknown argument ${arg}; the options are --dry-run, --major and --publish.`);
	}
	return args;
}

// ---------------------------------------------------------------------------------------------
// Registry guard

/**
 * A registry URL with a lower-case host and one trailing slash, or undefined when it isn't an
 * http(s) URL.
 * @param {unknown} value
 */
export function normalizeRegistry(value) {
	if (typeof value !== 'string' || value.trim() === '') return undefined;
	let url;
	try {
		url = new URL(value.trim());
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
	if (url.username || url.password || url.search || url.hash) return undefined;
	const pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
	return `${url.protocol}//${url.host.toLowerCase()}${pathname}`;
}

/** @param {string} value */
function hostname(value) {
	try {
		return new URL(value).hostname.toLowerCase();
	} catch {
		return '';
	}
}

/**
 * True for any npmjs.org or npmjs.com host.
 * @param {string} value
 */
export function isPublicNpm(value) {
	const host = hostname(value).replace(/\.$/, '');
	return /(^|\.)npmjs\.(org|com)$/.test(host);
}

/**
 * True for 127.0.0.1, localhost and [::1], the only hosts the test override may name.
 * @param {string} value
 */
export function isLoopback(value) {
	const host = hostname(value);
	return host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
}

/**
 * The registry this run publishes to: the one release.json names, or `KNEAD_RELEASE_REGISTRY` when
 * a test names a loopback registry. The override never reaches public npm.
 * @param {Record<string, string | undefined>} env
 * @param {string} [settings] release.json's text
 */
export function expectedRegistry(env, settings) {
	const override = env.KNEAD_RELEASE_REGISTRY;
	if (override === undefined || override === '') {
		let named;
		try {
			named = JSON.parse(settings ?? '').registry;
		} catch {
			refuse("release.json can't be read; it names the registry a release publishes to.");
		}
		const target = normalizeRegistry(named);
		if (target === undefined || !target.startsWith('https:'))
			refuse(`release.json's registry is ${named ?? 'unset'}, which isn't an https registry URL.`);
		if (isPublicNpm(target) && target !== PUBLIC_NPM)
			refuse(`release.json's registry is ${named}; for public npm it must be ${PUBLIC_NPM}.`);
		return target;
	}
	const registry = normalizeRegistry(override);
	if (registry === undefined)
		refuse(`KNEAD_RELEASE_REGISTRY is ${override}, which isn't an http(s) registry URL.`);
	if (isPublicNpm(registry))
		refuse(
			`KNEAD_RELEASE_REGISTRY is ${override}, which is public npm; the override is for tests only.`
		);
	if (!isLoopback(registry))
		refuse(
			`KNEAD_RELEASE_REGISTRY is ${override}; the override is only for a test registry on 127.0.0.1, localhost or [::1].`
		);
	return registry;
}

/**
 * Refuses unless a registry setting names the expected registry.
 * @param {string} setting what the value is, e.g. "npm's @kneadui:registry"
 * @param {unknown} value
 * @param {string} expected
 */
export function checkRoute(setting, value, expected) {
	const shown = value === undefined || value === null || value === '' ? 'unset' : String(value);
	const registry = normalizeRegistry(value);
	if (registry !== undefined && registry !== expected && isPublicNpm(registry))
		refuse(`${setting} is ${shown}, which is public npm; it must be ${expected}.`);
	if (registry !== expected) refuse(`${setting} is ${shown}; it must be ${expected}.`);
}

// ---------------------------------------------------------------------------------------------
// Workspace manifests

/**
 * @typedef {{ dir: string, relative: string, manifest: Record<string, any> }} WorkspacePackage
 */

/**
 * The workspace packages the root manifest's "workspaces" patterns name ("dir/*" or an exact
 * directory), sorted by directory.
 * @param {string} root
 * @returns {WorkspacePackage[]}
 */
export function workspacePackages(root) {
	const rootManifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
	/** @type {WorkspacePackage[]} */
	const found = [];
	for (const pattern of rootManifest.workspaces ?? []) {
		const base = pattern.endsWith('/*') ? pattern.slice(0, -2) : undefined;
		if (base !== undefined && !existsSync(path.join(root, base))) continue;
		const dirs =
			base === undefined
				? [pattern]
				: readdirSync(path.join(root, base), { withFileTypes: true })
						.filter((entry) => entry.isDirectory())
						.map((entry) => `${base}/${entry.name}`);
		for (const relative of dirs) {
			const file = path.join(root, relative, 'package.json');
			if (!existsSync(file)) continue;
			found.push({
				dir: path.join(root, relative),
				relative,
				manifest: JSON.parse(readFileSync(file, 'utf8'))
			});
		}
	}
	return found.sort((a, b) => (a.relative < b.relative ? -1 : a.relative > b.relative ? 1 : 0));
}

/**
 * The publishable set: every workspace package without `private`. Each must be `@kneadui/*`,
 * name the expected registry in `publishConfig.registry`, and share one version.
 * @param {WorkspacePackage[]} packages
 * @param {string} expected
 * @returns {WorkspacePackage[]}
 */
export function publishablePackages(packages, expected) {
	const publishable = packages.filter((pkg) => pkg.manifest.private !== true);
	if (publishable.length === 0) refuse('no workspace package is publishable (all are private).');
	for (const { relative, manifest } of publishable) {
		const name = String(manifest.name ?? '');
		if (!name.startsWith(`${SCOPE}/`))
			refuse(
				`${relative}/package.json is ${name || 'unnamed'} and not private; only ${SCOPE}/* packages are published, so mark it private or rename it.`
			);
		if (typeof manifest.version !== 'string' || manifest.version === '')
			refuse(`${name} has no version in ${relative}/package.json.`);
		checkRoute(`${name}'s publishConfig.registry`, manifest.publishConfig?.registry, expected);
	}
	const versions = new Set(publishable.map((pkg) => pkg.manifest.version));
	if (versions.size > 1) {
		const each = publishable.map((pkg) => `${pkg.manifest.name} ${pkg.manifest.version}`);
		refuse(`the ${SCOPE} packages must share one version, but they are ${each.join(', ')}.`);
	}
	return publishable;
}

// ---------------------------------------------------------------------------------------------
// Versions

/**
 * @param {string} version
 * @returns {{ major: number, minor: number, patch: number, pre: string[] } | undefined}
 */
export function parseVersion(version) {
	const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
	if (!match) return undefined;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		pre: match[4] === undefined ? [] : match[4].split('.')
	};
}

/** @param {string} version */
export function isPrerelease(version) {
	return (parseVersion(version)?.pre.length ?? 0) > 0;
}

/**
 * Semver precedence, for sorting.
 * @param {string} a
 * @param {string} b
 */
export function compareVersions(a, b) {
	const x = parseVersion(a);
	const y = parseVersion(b);
	if (!x || !y) return a < b ? -1 : a > b ? 1 : 0;
	for (const key of /** @type {const} */ (['major', 'minor', 'patch']))
		if (x[key] !== y[key]) return x[key] - y[key];
	if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length - x.pre.length;
	for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
		const p = x.pre[i];
		const q = y.pre[i];
		if (p === undefined) return -1;
		if (q === undefined) return 1;
		if (p === q) continue;
		const pn = /^\d+$/.test(p);
		const qn = /^\d+$/.test(q);
		if (pn && qn) return Number(p) - Number(q);
		if (pn) return -1;
		if (qn) return 1;
		return p < q ? -1 : 1;
	}
	return 0;
}

// ---------------------------------------------------------------------------------------------
// The release plan, from `changeset status --output`

/**
 * @typedef {{ name: string, type: string, oldVersion: string, newVersion: string, changesets?: string[] }} StatusRelease
 * @typedef {{ id: string, releases: { name: string, type: string }[] }} StatusChangeset
 * @typedef {{ changesets?: StatusChangeset[], releases?: StatusRelease[], preState?: { mode?: string, tag?: string } }} Status
 * @typedef {{ pending: boolean, current: string, version: string, releases: StatusRelease[] }} Plan
 */

/**
 * Refuses to publish to public npm from anywhere but GitHub Actions, except the first time: npm
 * can only trust the workflow for a package that exists, so a maintainer publishes it once by hand.
 * @param {Record<string, string | undefined>} env
 * @param {RegistryState[]} states
 */
export function checkPublisher(env, states) {
	if (env.GITHUB_ACTIONS || states.every((state) => state.versions.length === 0)) return;
	refuse(
		'--publish runs in GitHub Actions (.github/workflows/release.yml); only the very first release is published by hand.'
	);
}

/**
 * Reads the plan and refuses a step from 0.x to 1.0 nobody asked for with --major, packages bumped
 * apart, or a prerelease other than `next`. With nothing pending, the version is the current one.
 * @param {Status} status
 * @param {WorkspacePackage[]} publishable
 * @param {boolean} [major] --major was given
 * @returns {Plan}
 */
export function checkPlan(status, publishable, major = false) {
	const names = new Set(publishable.map((pkg) => pkg.manifest.name));
	const current = publishable[0].manifest.version;
	const releases = (status.releases ?? []).filter(
		(release) => names.has(release.name) && release.type !== 'none'
	);
	for (const release of releases) {
		const from = parseVersion(release.oldVersion);
		const to = parseVersion(release.newVersion);
		if (!major && from?.major === 0 && (release.type === 'major' || (to && to.major > 0))) {
			const majors = (status.changesets ?? [])
				.filter((changeset) =>
					changeset.releases.some((r) => r.type === 'major' && names.has(r.name))
				)
				.map((changeset) => `.changeset/${changeset.id}.md`);
			const source = majors.length > 0 ? majors.join(', ') : 'a pending changeset';
			refuse(
				`${source} makes ${release.name} a major release (${release.oldVersion} to ${release.newVersion}); use minor or patch, or run with --major when this is meant to be 1.0.`
			);
		}
	}
	if (releases.length === 0) return { pending: false, current, version: current, releases };
	const bumped = new Map(releases.map((release) => [release.name, release.newVersion]));
	for (const pkg of publishable)
		if (!bumped.has(pkg.manifest.name)) bumped.set(pkg.manifest.name, pkg.manifest.version);
	const versions = new Set(bumped.values());
	if (versions.size > 1) {
		const each = [...bumped].map(([name, version]) => `${name} to ${version}`);
		refuse(
			`the pending changesets bump the ${SCOPE} packages apart (${each.join(', ')}); they must move together ("fixed" in .changeset/config.json).`
		);
	}
	const version = [...versions][0];
	const parsed = parseVersion(version);
	if (!parsed) refuse(`the planned version ${version} isn't a semver version.`);
	if (parsed.pre.length > 0 && parsed.pre[0] !== 'next')
		refuse(
			`the planned version ${version} is a "${parsed.pre[0]}" prerelease; Knead prereleases use the "next" tag only.`
		);
	return { pending: true, current, version, releases };
}

/**
 * Refuses a version this script would not publish: not semver, or a non-`next` prerelease.
 * @param {string} version
 */
export function checkReleaseVersion(version) {
	const parsed = parseVersion(version);
	if (!parsed) refuse(`the version ${version} isn't a semver version.`);
	if (parsed.pre.length > 0 && parsed.pre[0] !== 'next')
		refuse(`${version} is a "${parsed.pre[0]}" prerelease; Knead prereleases use "next" only.`);
}

// ---------------------------------------------------------------------------------------------
// Dist-tags

/**
 * @typedef {{ name: string, versions: string[], distTags: Record<string, string> }} RegistryState
 * @typedef {{ name: string, publishTag: 'next' | 'latest', tags: Record<string, string> }} TagPlan
 */

/**
 * Prereleases publish to `next`; while a package has no stable version, `latest` moves to the
 * same prerelease. A stable release publishes to `latest` and moves `next` to it too.
 *
 * On public npm a release sets only the tag it publishes on: a job there has no login that could
 * move a second one, and a prerelease must not become what `npm install` gives everyone.
 * @param {string} version
 * @param {RegistryState[]} states
 * @param {string} [registry]
 * @returns {TagPlan[]}
 */
export function distTagPlan(version, states, registry = '') {
	return states.map((state) => {
		if (isPublicNpm(registry)) {
			const publishTag = isPrerelease(version) ? 'next' : 'latest';
			return { name: state.name, publishTag, tags: { [publishTag]: version } };
		}
		if (!isPrerelease(version))
			return { name: state.name, publishTag: 'latest', tags: { latest: version, next: version } };
		const hasStable = state.versions.some((v) => v !== version && !isPrerelease(v));
		/** @type {Record<string, string>} */
		const tags = { next: version };
		if (!hasStable) tags.latest = version;
		return { name: state.name, publishTag: 'next', tags };
	});
}

/**
 * The dist-tags a plan still has to set, as [tag, version] pairs.
 * @param {TagPlan} plan
 * @param {Record<string, string>} current
 */
export function missingTags(plan, current) {
	return Object.entries(plan.tags).filter(([tag, version]) => current[tag] !== version);
}

// ---------------------------------------------------------------------------------------------
// Dependency walk

/**
 * @typedef {{ name: string, version: string, license: string, dir: string, usedBy: Set<string>, licenseTexts: { file: string, text: string }[], notices: { file: string, text: string }[], repository?: string, font: boolean }} Dependency
 * @typedef {{ name: string, range: string, optional: boolean, of: string }} Peer
 */

/**
 * Where `name` resolves from `fromDir`, walking `node_modules` up the way Node does (Bun's
 * isolated layout keeps each package's dependencies beside it under node_modules/.bun).
 * @param {string} fromDir a real path
 * @param {string} name
 */
export function resolvePackageDir(fromDir, name) {
	let dir = fromDir;
	for (;;) {
		if (path.basename(dir) !== 'node_modules') {
			const candidate = path.join(dir, 'node_modules', ...name.split('/'));
			if (existsSync(path.join(candidate, 'package.json'))) return realpathSync(candidate);
		}
		const parent = path.dirname(dir);
		if (parent === dir) return undefined;
		dir = parent;
	}
}

/** @param {unknown} license */
function licenseOf(license) {
	if (typeof license === 'string') return license;
	if (license && typeof license === 'object' && 'type' in license) return String(license.type);
	return '';
}

/** @param {Record<string, any>} manifest */
function manifestLicense(manifest) {
	const single = licenseOf(manifest.license);
	if (single) return single;
	if (Array.isArray(manifest.licenses) && manifest.licenses.length > 0) {
		const all = manifest.licenses.map(licenseOf).filter(Boolean);
		return all.length > 1 ? all.map((l) => `(${l})`).join(' AND ') : (all[0] ?? '');
	}
	return '';
}

/** @param {Record<string, any>} manifest */
function repositoryOf(manifest) {
	const repo =
		typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url;
	if (typeof repo === 'string' && repo !== '')
		return repo.replace(/^git\+/, '').replace(/\.git$/, '');
	return typeof manifest.homepage === 'string' ? manifest.homepage : undefined;
}

const LICENSE_FILE = /^(licen[cs]e|copying)([.-].*)?$/i;
const NOTICE_FILE = /^notice([.-].*)?$/i;

/**
 * @param {string} dir
 * @param {RegExp} pattern
 */
function readTopFiles(dir, pattern) {
	return readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isFile() && pattern.test(entry.name))
		.map((entry) => entry.name)
		.sort()
		.map((file) => ({ file, text: readText(path.join(dir, file)) }));
}

/** @param {string} file */
function readText(file) {
	return readFileSync(file, 'utf8').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
}

export const FONT_EXTENSIONS = ['.woff', '.woff2', '.ttf', '.otf', '.eot'];

/** @param {string} file */
export function isFontFile(file) {
	return FONT_EXTENSIONS.includes(path.extname(file).toLowerCase());
}

/**
 * A package that ships fonts and nothing else but their CSS and metadata, so OFL-1.1 may cover it.
 * @param {string} dir
 */
export function isFontPackage(dir) {
	let fonts = 0;
	/** @param {string} current */
	const walk = (current) => {
		for (const entry of readdirSync(current, { withFileTypes: true })) {
			if (entry.name === 'node_modules') continue;
			const full = path.join(current, entry.name);
			if (entry.isDirectory()) {
				if (!walk(full)) return false;
				continue;
			}
			if (isFontFile(entry.name)) fonts++;
			else if (
				!/\.(css|json|md|txt)$/i.test(entry.name) &&
				!LICENSE_FILE.test(entry.name) &&
				!NOTICE_FILE.test(entry.name) &&
				!/^readme/i.test(entry.name)
			)
				return false;
		}
		return true;
	};
	return walk(dir) && fonts > 0;
}

/**
 * Every package the publishable packages ship with, through `dependencies` and installed
 * `optionalDependencies`, recursively, plus the publishable packages' peers (installed by the
 * app, so listed by name and range only). Workspace siblings are Knead's own and not listed.
 * @param {WorkspacePackage[]} publishable
 * @returns {{ dependencies: Dependency[], peers: Peer[] }}
 */
export function collectDependencies(publishable) {
	const own = new Set(publishable.map((pkg) => pkg.manifest.name));
	/** @type {Map<string, Dependency>} */
	const found = new Map();
	/** @type {Peer[]} */
	const peers = [];
	for (const pkg of publishable) {
		const root = realpathSync(pkg.dir);
		const optionalPeers = pkg.manifest.peerDependenciesMeta ?? {};
		for (const [name, range] of Object.entries(pkg.manifest.peerDependencies ?? {}))
			if (!own.has(name))
				peers.push({
					name,
					range: String(range),
					optional: optionalPeers[name]?.optional === true,
					of: pkg.manifest.name
				});
		/** @type {[string, Record<string, any>, string[]][]} */
		const queue = [[root, pkg.manifest, [pkg.manifest.name]]];
		const seen = new Set();
		while (queue.length > 0) {
			const [dir, manifest, chain] = /** @type {[string, Record<string, any>, string[]]} */ (
				queue.shift()
			);
			const wanted = [
				...Object.keys(manifest.dependencies ?? {}).map((name) => [name, false]),
				...Object.keys(manifest.optionalDependencies ?? {}).map((name) => [name, true])
			];
			for (const [name, optional] of /** @type {[string, boolean][]} */ (wanted)) {
				if (own.has(name)) continue;
				const depDir = resolvePackageDir(dir, name);
				if (depDir === undefined) {
					if (optional) continue;
					refuse(
						`${name}, a dependency of ${chain.join(' > ')}, isn't installed, so its license can't be checked; run bun install.`
					);
				}
				if (seen.has(depDir)) continue;
				seen.add(depDir);
				const depManifest = JSON.parse(readFileSync(path.join(depDir, 'package.json'), 'utf8'));
				const key = `${depManifest.name}@${depManifest.version}`;
				let dep = found.get(key);
				if (!dep) {
					dep = {
						name: depManifest.name,
						version: depManifest.version,
						license: manifestLicense(depManifest),
						dir: depDir,
						usedBy: new Set(),
						licenseTexts: readTopFiles(depDir, LICENSE_FILE),
						notices: readTopFiles(depDir, NOTICE_FILE),
						repository: repositoryOf(depManifest),
						font: false
					};
					found.set(key, dep);
				}
				dep.usedBy.add(pkg.manifest.name);
				queue.push([depDir, depManifest, [...chain, depManifest.name]]);
			}
		}
	}
	for (const dep of found.values()) if (/OFL/i.test(dep.license)) dep.font = isFontPackage(dep.dir);
	const dependencies = [...found.values()].sort(byNameThenVersion);
	peers.sort((a, b) => (a.name === b.name ? cmp(a.of, b.of) : cmp(a.name, b.name)));
	return { dependencies, peers };
}

/**
 * @param {string} a
 * @param {string} b
 */
function cmp(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * @param {{ name: string, version: string }} a
 * @param {{ name: string, version: string }} b
 */
function byNameThenVersion(a, b) {
	return a.name === b.name ? compareVersions(a.version, b.version) : cmp(a.name, b.name);
}

// ---------------------------------------------------------------------------------------------
// License policy

/** Allowed for any shipped code. */
export const LICENSE_ALLOWLIST = ['MIT', 'Apache-2.0', 'ISC'];

/** Allowed only for fonts (a font package, or a vendored entry of font files). */
export const FONT_LICENSES = ['OFL-1.1'];

/**
 * Named, reasoned exceptions to the allowlist, matched by package name and exact license.
 * @type {{ name: string, license: string, reason: string }[]}
 */
export const LICENSE_EXCEPTIONS = [
	{
		name: 'tslib',
		license: '0BSD',
		reason:
			"TypeScript's runtime helpers, pulled in by motion. 0BSD grants every right MIT does with no condition at all, not even keeping the notice, so it is at least as permissive as the allowlist."
	}
];

/**
 * Parses a simple SPDX expression (identifiers, AND, OR, WITH and parentheses).
 * @param {string} expression
 * @returns {any} a tree of { or }, { and } and { id } nodes, or undefined when it doesn't parse
 */
export function parseSpdx(expression) {
	const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
	let i = 0;
	const peek = () => tokens[i];
	const atom = () => {
		const token = tokens[i++];
		if (token === '(') {
			const inner = or();
			if (tokens[i++] !== ')') throw new Error('unbalanced');
			return inner;
		}
		if (token === undefined || token === ')' || /^(AND|OR|WITH)$/i.test(token))
			throw new Error('expected a license');
		if (peek()?.toUpperCase() === 'WITH') {
			i++;
			const exception = tokens[i++];
			if (exception === undefined) throw new Error('expected an exception');
			return { id: `${token} WITH ${exception}` };
		}
		return { id: token };
	};
	const and = () => {
		const parts = [atom()];
		while (peek()?.toUpperCase() === 'AND') {
			i++;
			parts.push(atom());
		}
		return parts.length === 1 ? parts[0] : { and: parts };
	};
	const or = () => {
		const parts = [and()];
		while (peek()?.toUpperCase() === 'OR') {
			i++;
			parts.push(and());
		}
		return parts.length === 1 ? parts[0] : { or: parts };
	};
	try {
		if (tokens.length === 0) return undefined;
		const tree = or();
		return i === tokens.length ? tree : undefined;
	} catch {
		return undefined;
	}
}

/**
 * @param {any} tree
 * @param {(id: string) => boolean} allowed
 * @returns {boolean}
 */
function satisfies(tree, allowed) {
	if (tree.or) return tree.or.some((/** @type {any} */ part) => satisfies(part, allowed));
	if (tree.and) return tree.and.every((/** @type {any} */ part) => satisfies(part, allowed));
	return allowed(tree.id);
}

/**
 * Whether a license may ship: an allowlisted SPDX expression (OFL-1.1 only for fonts), or a named
 * exception.
 * @param {{ name: string, version: string, license: string, font?: boolean }} item
 * @returns {{ ok: true, exception?: { reason: string } } | { ok: false }}
 */
export function checkLicense(item) {
	const exception = LICENSE_EXCEPTIONS.find(
		(entry) => entry.name === item.name && entry.license === item.license
	);
	if (exception) return { ok: true, exception: { reason: exception.reason } };
	const tree = parseSpdx(item.license);
	if (!tree) return { ok: false };
	const allowed = [...LICENSE_ALLOWLIST, ...(item.font ? FONT_LICENSES : [])].map((id) =>
		id.toLowerCase()
	);
	return satisfies(tree, (id) => allowed.includes(id.toLowerCase())) ? { ok: true } : { ok: false };
}

/**
 * Refuses a dependency outside the policy or without a license text to ship.
 * @param {Dependency[]} dependencies
 */
export function checkDependencyLicenses(dependencies) {
	for (const dep of dependencies) {
		const result = checkLicense(dep);
		if (!result.ok) {
			const fontOnly =
				/OFL/i.test(dep.license) && !dep.font ? ' (OFL-1.1 is allowed for fonts only)' : '';
			refuse(
				`${dep.name}@${dep.version} is licensed ${dep.license || 'with no license field'}, which isn't allowed${fontOnly}; allowed: ${LICENSE_ALLOWLIST.join(', ')}, and OFL-1.1 for fonts.`
			);
		}
		if (dep.licenseTexts.length === 0 && !result.exception)
			refuse(`${dep.name}@${dep.version} ships no LICENSE file, so its notice can't be kept.`);
	}
}

// ---------------------------------------------------------------------------------------------
// Vendored third-party files (packages/<pkg>/third-party.json, optional)

/**
 * @typedef {{ name: string, version: string, source: string, license: string, files: string[], licenseFile?: string, changes?: string }} VendoredEntry
 */

/**
 * The vendored entries a package declares, or none without a third-party.json.
 * @param {string} dir
 * @param {string} packageName
 * @returns {VendoredEntry[]}
 */
export function readVendored(dir, packageName) {
	const file = path.join(dir, 'third-party.json');
	if (!existsSync(file)) return [];
	let data;
	try {
		data = JSON.parse(readFileSync(file, 'utf8'));
	} catch {
		refuse(`${packageName}'s third-party.json isn't valid JSON.`);
	}
	const entries = data?.vendored;
	if (!Array.isArray(entries)) refuse(`${packageName}'s third-party.json has no "vendored" list.`);
	for (const entry of entries) {
		const label = `${packageName}'s third-party.json entry ${entry?.name ?? '(unnamed)'}`;
		for (const key of ['name', 'version', 'source', 'license'])
			if (typeof entry?.[key] !== 'string' || entry[key] === '') refuse(`${label} has no ${key}.`);
		if (
			!Array.isArray(entry.files) ||
			entry.files.length === 0 ||
			!entry.files.every((/** @type {unknown} */ f) => typeof f === 'string' && f !== '')
		)
			refuse(`${label} lists no files.`);
		if (entry.licenseFile !== undefined && typeof entry.licenseFile !== 'string')
			refuse(`${label} has a licenseFile that isn't a path.`);
		if (entry.changes !== undefined && typeof entry.changes !== 'string')
			refuse(`${label} has changes that aren't a note.`);
	}
	return entries;
}

/**
 * Refuses a vendored entry whose license isn't allowed (OFL-1.1 only when every file is a font).
 * @param {VendoredEntry[]} entries
 * @param {string} packageName
 */
export function checkVendoredLicenses(entries, packageName) {
	for (const entry of entries) {
		const font = entry.files.every(isFontFile);
		if (!checkLicense({ ...entry, font }).ok) {
			const fontOnly =
				/OFL/i.test(entry.license) && !font ? ' (OFL-1.1 is allowed for fonts only)' : '';
			refuse(
				`${entry.name}@${entry.version}, vendored in ${packageName}, is licensed ${entry.license}, which isn't allowed${fontOnly}.`
			);
		}
	}
}

/** The note a changed Apache-2.0 file must carry (Apache-2.0 section 4b). */
export const CHANGE_NOTE = 'Changed for Knead';

/**
 * Refuses a font file in a tarball unless an OFL-1.1 vendored entry lists it and that entry's
 * license file is in the tarball too.
 * @param {Map<string, Buffer>} files tarball paths relative to the package root
 * @param {VendoredEntry[]} entries
 * @param {string} packageName
 */
export function checkFonts(files, entries, packageName) {
	for (const file of files.keys()) {
		if (!isFontFile(file)) continue;
		const entry = entries.find(
			(e) => e.files.includes(file) && /^OFL-1\.1$/i.test(e.license.trim())
		);
		if (!entry)
			refuse(
				`${packageName}'s tarball ships the font ${file}, which no OFL-1.1 entry in its third-party.json covers.`
			);
		if (!entry.licenseFile || !files.has(entry.licenseFile))
			refuse(
				`${packageName}'s tarball ships the font ${file}, but its OFL-1.1 license file ${entry.licenseFile ?? '(none named)'} isn't in the tarball.`
			);
	}
}

/**
 * Refuses a vendored entry's file missing from the tarball, and a changed Apache-2.0 file that
 * doesn't say it was changed.
 * @param {Map<string, Buffer>} files
 * @param {VendoredEntry[]} entries
 * @param {string} packageName
 */
export function checkVendoredFiles(files, entries, packageName) {
	for (const entry of entries) {
		for (const file of entry.files) {
			const content = files.get(file);
			if (content === undefined)
				refuse(`${packageName}'s tarball is missing ${file}, vendored from ${entry.name}.`);
			const apache = parseSpdx(entry.license);
			const isApache = apache
				? satisfies(apache, (id) => id.toLowerCase() === 'apache-2.0')
				: false;
			if (isApache && entry.changes && !content.toString('utf8').includes(CHANGE_NOTE))
				refuse(
					`${packageName}'s ${file} is changed from ${entry.name} (Apache-2.0) but doesn't say "${CHANGE_NOTE}".`
				);
		}
		if (entry.licenseFile !== undefined && !files.has(entry.licenseFile))
			refuse(
				`${packageName}'s tarball is missing ${entry.licenseFile}, the license file for ${entry.name}.`
			);
	}
}

// ---------------------------------------------------------------------------------------------
// The licenses file

export const LICENSES_FILE = 'THIRD_PARTY_LICENSES.md';

/** @param {string} text */
function fence(text) {
	const longest = Math.max(3, ...(text.match(/`+/g) ?? []).map((run) => run.length));
	return '`'.repeat(Math.max(4, longest + 1));
}

/** @param {string} text */
function cell(text) {
	return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

/**
 * One file per release, identical in every tarball, in a deterministic order.
 * @param {{ version: string, packages: string[], dependencies: Dependency[], peers: Peer[], vendored: { packageName: string, entry: VendoredEntry, text?: string }[] }} input
 */
export function licensesMarkdown({ version, packages, dependencies, peers, vendored }) {
	const lines = [];
	const names = [...packages].sort();
	lines.push(`# Third-party licenses for Knead ${version}`);
	lines.push('');
	lines.push(
		`This file ships, identical, in every package of Knead ${version}: ${names.map((n) => `\`${n}\``).join(', ')}. It lists every third-party package they depend on, with its license text, the third-party files they carry, and the peers the app installs. Knead's own code is under the MIT license, in each package's LICENSE.`
	);
	lines.push('');
	lines.push('## Dependencies');
	lines.push('');
	if (dependencies.length === 0) {
		lines.push('None.');
	} else {
		lines.push('| Package | Version | License | Used by |');
		lines.push('| --- | --- | --- | --- |');
		for (const dep of dependencies)
			lines.push(
				`| ${cell(dep.name)} | ${cell(dep.version)} | ${cell(dep.license)} | ${[...dep.usedBy].sort().join(', ')} |`
			);
	}
	lines.push('');
	lines.push('## Vendored files');
	lines.push('');
	const sortedVendored = [...vendored].sort((a, b) =>
		a.packageName === b.packageName
			? byNameThenVersion(a.entry, b.entry)
			: cmp(a.packageName, b.packageName)
	);
	if (sortedVendored.length === 0) {
		lines.push('None.');
	} else {
		lines.push('| Package | Version | License | In | Files |');
		lines.push('| --- | --- | --- | --- | --- |');
		for (const { packageName, entry } of sortedVendored)
			lines.push(
				`| ${cell(entry.name)} | ${cell(entry.version)} | ${cell(entry.license)} | ${packageName} | ${entry.files.map((f) => `\`${cell(f)}\``).join(', ')} |`
			);
	}
	lines.push('');
	lines.push('## Peer dependencies');
	lines.push('');
	if (peers.length === 0) {
		lines.push('None.');
	} else {
		lines.push('Installed by the app, not shipped in these packages.');
		lines.push('');
		lines.push('| Package | Range | Peer of |');
		lines.push('| --- | --- | --- |');
		for (const peer of peers)
			lines.push(
				`| ${cell(peer.name)} | ${cell(peer.range)}${peer.optional ? ' (optional)' : ''} | ${peer.of} |`
			);
	}
	lines.push('');
	lines.push('## License texts');
	for (const dep of dependencies) {
		lines.push('');
		lines.push(`### ${dep.name}@${dep.version}`);
		lines.push('');
		const exception = checkLicense(dep);
		const note =
			exception.ok && exception.exception
				? ` Accepted as a named exception: ${exception.exception.reason}`
				: '';
		lines.push(
			`License: ${dep.license}.${dep.repository ? ` Source: ${dep.repository}.` : ''}${note}`
		);
		for (const { file, text } of [...dep.licenseTexts, ...dep.notices]) {
			const marks = fence(text);
			lines.push('');
			lines.push(`${file}:`);
			lines.push('');
			lines.push(marks);
			lines.push(text);
			lines.push(marks);
		}
	}
	for (const { packageName, entry, text } of sortedVendored) {
		lines.push('');
		lines.push(`### ${entry.name}@${entry.version} (vendored in ${packageName})`);
		lines.push('');
		lines.push(
			`License: ${entry.license}. Source: ${entry.source}. Files: ${entry.files.map((f) => `\`${f}\``).join(', ')}.`
		);
		if (entry.changes) {
			lines.push('');
			lines.push(`Changed for Knead: ${entry.changes}`);
		}
		if (text !== undefined) {
			const marks = fence(text);
			lines.push('');
			lines.push(`${entry.licenseFile}:`);
			lines.push('');
			lines.push(marks);
			lines.push(text);
			lines.push(marks);
		}
	}
	lines.push('');
	return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------
// Tarballs

/**
 * The files in a .tgz, by path relative to the package root (npm and Bun put everything under
 * `package/`). Reads the tar format directly with node:zlib, so no system tar is needed.
 * @param {Buffer} gz
 * @returns {Map<string, Buffer>}
 */
export function readTarball(gz) {
	const tar = gunzipSync(gz);
	/** @type {Map<string, Buffer>} */
	const files = new Map();
	let offset = 0;
	/** @type {string | undefined} */
	let longName;
	/** @type {string | undefined} */
	let paxPath;
	const field = (
		/** @type {Buffer} */ header,
		/** @type {number} */ start,
		/** @type {number} */ length
	) => {
		const raw = header.subarray(start, start + length);
		const end = raw.indexOf(0);
		return raw.subarray(0, end === -1 ? raw.length : end).toString('utf8');
	};
	while (offset + 512 <= tar.length) {
		const header = tar.subarray(offset, offset + 512);
		if (header.every((byte) => byte === 0)) break;
		const sizeField = header.subarray(124, 136);
		let size = 0;
		if (sizeField[0] & 0x80) {
			for (let i = 1; i < sizeField.length; i++) size = size * 256 + sizeField[i];
		} else {
			size = parseInt(field(header, 124, 12).trim() || '0', 8);
		}
		const type = String.fromCharCode(header[156] || 48);
		const prefix = field(header, 345, 155);
		const shortName = field(header, 0, 100);
		const body = tar.subarray(offset + 512, offset + 512 + size);
		offset += 512 + Math.ceil(size / 512) * 512;
		if (type === 'L') {
			longName = body.toString('utf8').replace(/\0+$/, '');
			continue;
		}
		if (type === 'x') {
			for (const record of body.toString('utf8').split('\n')) {
				const match = /^\d+ path=(.*)$/.exec(record);
				if (match) paxPath = match[1];
			}
			continue;
		}
		if (type === 'g') continue;
		let name = paxPath ?? longName ?? (prefix ? `${prefix}/${shortName}` : shortName);
		longName = undefined;
		paxPath = undefined;
		if (type !== '0' && type !== '7') continue;
		name = name.replace(/^\.\//, '');
		const slash = name.indexOf('/');
		files.set(slash === -1 ? name : name.slice(slash + 1), Buffer.from(body));
	}
	return files;
}

/**
 * Checks a packed tarball before it is published.
 * @param {Map<string, Buffer>} files
 * @param {{ name: string, version: string, registry: string, requireChangelog: boolean, licenses: string, dependencies: Dependency[], vendored: VendoredEntry[] }} expect
 */
export function inspectTarball(files, expect) {
	const label = `${expect.name}'s tarball`;
	const raw = files.get('package.json');
	if (!raw) refuse(`${label} has no package.json.`);
	const manifest = JSON.parse(raw.toString('utf8'));
	if (manifest.name !== expect.name) refuse(`${label} is named ${manifest.name}.`);
	if (manifest.version !== expect.version)
		refuse(`${label} is version ${manifest.version}, not ${expect.version}.`);
	checkRoute(
		`${label}'s publishConfig.registry`,
		manifest.publishConfig?.registry,
		expect.registry
	);
	for (const field of [
		'dependencies',
		'peerDependencies',
		'optionalDependencies',
		'devDependencies'
	])
		for (const [dep, spec] of Object.entries(manifest[field] ?? {}))
			if (String(spec).startsWith('workspace:'))
				refuse(`${label} still has ${field} ${dep}: ${spec}; Bun should have written the version.`);
	// AD-10: an app gets one copy of each @kneadui package only if every sibling pins the
	// release's exact version. A range or another version would let two copies resolve.
	for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies'])
		for (const [dep, spec] of Object.entries(manifest[field] ?? {}))
			if (dep.startsWith(`${SCOPE}/`) && spec !== expect.version)
				refuse(
					`${label} has ${field} ${dep}: ${spec}, not exactly ${expect.version}; ` +
						'every @kneadui dependency must be the release version.'
				);
	for (const file of ['LICENSE', 'NOTICE'])
		if (!files.has(file)) refuse(`${label} has no ${file}.`);
	if (expect.requireChangelog && !files.has('CHANGELOG.md'))
		refuse(`${label} has no CHANGELOG.md.`);
	const licenses = files.get(LICENSES_FILE);
	if (!licenses) refuse(`${label} has no ${LICENSES_FILE}.`);
	const text = licenses.toString('utf8');
	if (text !== expect.licenses) refuse(`${label}'s ${LICENSES_FILE} isn't this release's.`);
	for (const dep of expect.dependencies)
		if (!text.includes(`### ${dep.name}@${dep.version}`))
			refuse(`${label}'s ${LICENSES_FILE} doesn't name ${dep.name}@${dep.version}.`);
	checkFonts(files, expect.vendored, expect.name);
	checkVendoredFiles(files, expect.vendored, expect.name);
	return { files: files.size };
}
