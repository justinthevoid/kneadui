// Reads @kneadui/host's public surface from source (AD-15): the package.json subpath exports
// and the names each entry exports, type-only exports included. Host has no components, tokens
// or data attributes of its own; the port's events and capability names are core's record.
//
//   node scripts/public-surface.mjs          print the current surface
//   node scripts/public-surface.mjs --write  record it in public-surface.json
//
// Recording is a deliberate step: tests/public-surface.test.ts fails when a recorded name
// disappears, and adding names never fails it.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Dev-time only: core's script parses export lists, and the host tarball ships neither file.
import { exportNames } from '../../core/scripts/public-surface.mjs';

/** @typedef {{ subpaths: string[]; exports: Record<string, string[]> }} HostSurface */

export const hostRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const recordFile = path.join(hostRoot, 'public-surface.json');

/**
 * The source file behind a built entry: ./dist/stubs/index.js -> src/lib/stubs/index.ts.
 * @param {string} root
 * @param {string} built
 */
function sourceOf(root, built) {
	return path.join(root, built.replace(/^\.\/dist\//, 'src/lib/').replace(/\.js$/, '.ts'));
}

/**
 * Reads the current surface from host's source.
 * @param {string} [root]
 * @returns {HostSurface}
 */
export function readSurface(root = hostRoot) {
	const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
	const subpaths = Object.keys(manifest.exports ?? {}).sort();
	/** @type {Record<string, string[]>} */
	const exports = {};
	for (const subpath of subpaths) {
		const entry = manifest.exports[subpath];
		const built = typeof entry === 'string' ? entry : (entry.svelte ?? entry.default);
		exports[subpath] = exportNames(readFileSync(sourceOf(root, built), 'utf8'));
	}
	return { subpaths, exports };
}

/**
 * Lists every recorded name the current surface no longer has, as "<kind> <name>".
 * @param {HostSurface} recorded
 * @param {HostSurface} current
 */
export function missingNames(recorded, current) {
	const missing = [];
	const have = new Set(current.subpaths);
	for (const subpath of recorded.subpaths)
		if (!have.has(subpath)) missing.push(`subpaths ${subpath}`);
	for (const [subpath, names] of Object.entries(recorded.exports)) {
		const exported = new Set(current.exports[subpath] ?? []);
		for (const name of names) if (!exported.has(name)) missing.push(`exports ${subpath} ${name}`);
	}
	return missing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const surface = readSurface();
	const json = `${JSON.stringify(surface, null, '\t')}\n`;
	if (process.argv.includes('--write')) {
		writeFileSync(recordFile, json);
		console.log(`Recorded the public surface in ${path.relative(process.cwd(), recordFile)}.`);
	} else {
		process.stdout.write(json);
	}
}
