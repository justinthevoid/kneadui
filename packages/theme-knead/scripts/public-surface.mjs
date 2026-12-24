// Reads @kneadui/theme-knead's public surface (AD-15): the package.json subpath exports and the
// --knead-* custom properties theme.css declares. The theme imports nothing from core.
//
//   node scripts/public-surface.mjs          print the current surface
//   node scripts/public-surface.mjs --write  record it in public-surface.json
//
// Recording is a deliberate step: tests/public-surface.test.ts fails when a recorded name
// disappears, and adding names never fails it.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @typedef {{ subpaths: string[]; tokens: string[] }} ThemeSurface */

export const themeRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const recordFile = path.join(themeRoot, 'public-surface.json');
export const themeFile = path.join(themeRoot, 'theme.css');

/** The layer order every Knead CSS source opens with (AD-16). */
export const layerOrder = '@layer knead.structure, knead.theme, knead.host, knead.parts;';

/** @param {Iterable<string>} names */
const sorted = (names) => [...new Set(names)].sort();

/** @param {string} css */
export const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * The property name of every declaration in a stylesheet, in source order.
 * @param {string} css
 */
export function declaredProperties(css) {
	const names = [];
	for (const block of withoutComments(css).matchAll(/\{([^{}]*)\}/g)) {
		for (const part of block[1].split(';')) {
			const colon = part.indexOf(':');
			if (colon !== -1) names.push(part.slice(0, colon).trim());
		}
	}
	return names;
}

/** The selector of the base rule, which gives the default light theme every token. */
export const baseSelector = '[data-knead-theme]';

/**
 * Each innermost rule in a stylesheet: its selector, trimmed, and the names it declares.
 * @param {string} css
 * @returns {{ selector: string; names: string[] }[]}
 */
export function rules(css) {
	return [...withoutComments(css).matchAll(/([^{}]*)\{([^{}]*)\}/g)].map((rule) => ({
		selector: rule[1].trim(),
		names: declaredProperties(`{${rule[2]}}`)
	}));
}

/**
 * The tokens the base `[data-knead-theme]` rule declares. Variants only adjust them, so a token
 * dropped from the base rule is gone from the default theme even when a variant still has it.
 * @param {string} css
 */
export const baseTokenNames = (css) =>
	sorted(
		rules(css)
			.filter((rule) => rule.selector === baseSelector)
			.flatMap((rule) => rule.names)
			.filter((name) => name.startsWith('--knead-'))
	);

/**
 * Reads the current surface from the package.
 * @param {string} [root]
 * @returns {ThemeSurface}
 */
export function readSurface(root = themeRoot) {
	const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
	return {
		subpaths: Object.keys(manifest.exports ?? {}).sort(),
		tokens: baseTokenNames(readFileSync(path.join(root, 'theme.css'), 'utf8'))
	};
}

/**
 * Lists every recorded name the current surface no longer has, as "<kind> <name>".
 * @param {ThemeSurface} recorded
 * @param {ThemeSurface} current
 */
export function missingNames(recorded, current) {
	const missing = [];
	for (const kind of /** @type {const} */ (['subpaths', 'tokens'])) {
		const have = new Set(current[kind]);
		for (const name of recorded[kind]) if (!have.has(name)) missing.push(`${kind} ${name}`);
	}
	return missing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const json = `${JSON.stringify(readSurface(), null, '\t')}\n`;
	if (process.argv.includes('--write')) {
		writeFileSync(recordFile, json);
		console.log(`Recorded the public surface in ${path.relative(process.cwd(), recordFile)}.`);
	} else {
		process.stdout.write(json);
	}
}
