// AD-10: only one copy of svelte, bits-ui and each @kneadui package may resolve.
// A second copy splits Svelte context and Bits UI's focus and layer stacks.
// AD-3: every @kneadui package ships at one version, so siblings depend on each other through
// workspace:* (Bun writes the exact version on pack).
//
//   node scripts/check-single-copy.mjs [path/to/bun.lock]
//
// Reads the lockfile's package entries ("name@version") and exits 1, naming each package
// and its versions, when one of those packages resolves to more than one version. Then reads
// the workspace manifests beside the lockfile and exits 1, naming them, when the @kneadui
// packages differ in version or a workspace lists a @kneadui package other than as workspace:*.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockfile = path.resolve(process.argv[2] ?? path.join(root, 'bun.lock'));

/** @param {string} name */
const guarded = (name) => name === 'svelte' || name === 'bits-ui' || name.startsWith('@kneadui/');

/**
 * bun.lock is JSONC: JSON that may carry comments and trailing commas.
 * @param {string} text
 */
function parseJsonc(text) {
	let out = '';
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === '"') {
			const start = i;
			for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++;
			out += text.slice(start, i + 1);
		} else if (char === '/' && text[i + 1] === '/') {
			while (i < text.length && text[i] !== '\n') i++;
			out += '\n';
		} else if (char === '/' && text[i + 1] === '*') {
			const end = text.indexOf('*/', i + 2);
			if (end === -1) throw new Error('a /* comment never ends');
			i = end + 1;
		} else if (char === ',' && /^\s*[}\]]/.test(text.slice(i + 1, i + 200))) {
			// Drop a trailing comma.
		} else {
			out += char;
		}
	}
	return JSON.parse(out);
}

/** @type {{ packages?: Record<string, unknown[]> }} */
let lock;
try {
	lock = parseJsonc(readFileSync(lockfile, 'utf8'));
} catch (error) {
	console.error(
		`Couldn't read ${path.relative(process.cwd(), lockfile) || lockfile} as a Bun lockfile: ${error.message}`
	);
	process.exit(1);
}

/** @type {Map<string, Set<string>>} */
const versions = new Map();
for (const entry of Object.values(lock.packages ?? {})) {
	const id = entry[0];
	if (typeof id !== 'string') continue;
	// The first @ after a scope's own: a version or source can hold more (git+ssh://git@...).
	const at = id.indexOf('@', 1);
	if (at <= 0) continue;
	const name = id.slice(0, at);
	if (!guarded(name)) continue;
	versions.set(name, (versions.get(name) ?? new Set()).add(id.slice(at + 1)));
}

const duplicates = [...versions].filter(([, found]) => found.size > 1);
const where = path.relative(process.cwd(), lockfile) || lockfile;

if (duplicates.length > 0) {
	console.error(`More than one copy resolves in ${where}:`);
	for (const [name, found] of duplicates)
		console.error(`  ${name}: ${[...found].sort().join(', ')}`);
	process.exit(1);
}

/**
 * The workspace manifests beside the lockfile: the root's, then each one its "workspaces"
 * patterns name ("dir/*" or an exact directory), as [relative directory, manifest].
 * @param {string} dir
 * @returns {[string, Record<string, any>][]}
 */
function workspaceManifests(dir) {
	const read = (/** @type {string} */ relative) =>
		JSON.parse(readFileSync(path.join(dir, relative, 'package.json'), 'utf8'));
	if (!existsSync(path.join(dir, 'package.json'))) return [];
	const root = read('.');
	/** @type {[string, Record<string, any>][]} */
	const manifests = [['.', root]];
	for (const pattern of root.workspaces ?? []) {
		const base = pattern.endsWith('/*') ? pattern.slice(0, -2) : undefined;
		if (base !== undefined && !existsSync(path.join(dir, base))) continue;
		const dirs =
			base === undefined
				? [pattern]
				: readdirSync(path.join(dir, base), { withFileTypes: true })
						.filter((entry) => entry.isDirectory())
						.map((entry) => `${base}/${entry.name}`);
		for (const relative of dirs.sort())
			if (existsSync(path.join(dir, relative, 'package.json')))
				manifests.push([relative, read(relative)]);
	}
	return manifests;
}

const manifests = workspaceManifests(path.dirname(lockfile));
// Only published packages share the version; a private @kneadui app (the showcase) keeps its own.
const siblings = manifests.filter(
	([, manifest]) => String(manifest.name ?? '').startsWith('@kneadui/') && manifest.private !== true
);
const siblingVersions = new Set(siblings.map(([, manifest]) => manifest.version));
const problems = [];
if (siblingVersions.size > 1) {
	const each = siblings.map(([, manifest]) => `${manifest.name} ${manifest.version}`);
	problems.push(`  the versions differ (AD-3): ${each.join(', ')}`);
}
for (const [relative, manifest] of manifests) {
	for (const field of ['dependencies', 'peerDependencies', 'devDependencies']) {
		for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
			if (name.startsWith('@kneadui/') && spec !== 'workspace:*')
				problems.push(`  ${relative}/package.json ${field} ${name}: ${spec}, not workspace:*`);
		}
	}
}
if (problems.length > 0) {
	console.error(`The @kneadui workspace packages beside ${where} don't line up:`);
	for (const line of problems) console.error(line);
	process.exit(1);
}

const summary = [...versions].map(([name, found]) => `${name}@${[...found][0]}`).sort();
console.log(`One copy each in ${where}: ${summary.join(', ') || 'none of the guarded packages'}.`);
if (siblings.length > 0) {
	const names = siblings.map(([, manifest]) => manifest.name).join(', ');
	console.log(
		`The @kneadui siblings share ${[...siblingVersions][0]} through workspace:*: ${names}.`
	);
}
