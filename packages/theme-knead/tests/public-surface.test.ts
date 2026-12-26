import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
	baseSelector,
	baseTokenNames,
	declaredProperties,
	layerOrder,
	missingNames,
	readSurface,
	recordFile,
	rules,
	themeFile,
	withoutComments
} from '../scripts/public-surface.mjs';

const recorded = JSON.parse(readFileSync(recordFile, 'utf8'));
const css = readFileSync(themeFile, 'utf8');

/** Every declaration that isn't a --knead-* custom property. */
const leaks = (source: string) =>
	declaredProperties(source).filter((name) => !name.startsWith('--knead-'));

/**
 * What breaks the theme's layering: no order statement, or anything beside its one
 * `@layer knead.theme` block, found by brace matching. Unlayered or extra-layer tokens would beat
 * the host layer and layered app overrides.
 */
function layerProblems(source: string): string[] {
	const css = withoutComments(source).trim();
	if (!css.startsWith(layerOrder)) return [`theme.css must open with ${layerOrder}`];
	const rest = css.slice(layerOrder.length).trim();
	const head = '@layer knead.theme {';
	if (!rest.startsWith(head))
		return [`expected ${head} after the order, found: ${rest.slice(0, 40)}`];
	let depth = 0;
	let end = -1;
	for (let i = head.length - 1; i < rest.length && end === -1; i++) {
		if (rest[i] === '{') depth++;
		if (rest[i] === '}' && --depth === 0) end = i;
	}
	const body = rest.slice(head.length, end);
	const problems = [];
	const outside = end === -1 ? 'an unclosed block' : rest.slice(end + 1).trim();
	if (outside) problems.push(`outside knead.theme: ${outside}`);
	if (/@layer/.test(body)) problems.push('another layer inside knead.theme');
	return problems;
}

/** Every declaration marked !important: theme values must lose to the host layer and to apps. */
const importantNames = (source: string) =>
	[...withoutComments(source).matchAll(/([\w-]+)\s*:[^;{}]*!\s*important/g)].map((m) => m[1]);

/** Tokens a variant rule declares that the base rule doesn't, so the default theme lacks them. */
function variantOnly(source: string): string[] {
	const base = new Set(baseTokenNames(source));
	const names = rules(source)
		.filter((rule) => rule.selector !== baseSelector)
		.flatMap((rule) => rule.names)
		.filter((name) => !base.has(name));
	return [...new Set(names)].sort();
}

test('every recorded token and subpath is still part of the theme (AD-15)', () => {
	const missing = missingNames(recorded, readSurface());
	assert.deepEqual(
		missing,
		[],
		`Public names disappeared: ${missing.join(', ')}. Keep a working alias until the next major version, ` +
			'or regenerate public-surface.json deliberately with `bun run surface`.'
	);
});

test('the theme declares only --knead-* custom properties (AD-16)', () => {
	const found = leaks(css);
	assert.deepEqual(found, [], `theme.css declares more than tokens: ${found.join(', ')}`);
});

test('a declaration that is not a --knead-* token is named', () => {
	const leaky = css.replace(
		'--knead-space-6: 1.5rem;',
		'--knead-space-6: 1.5rem;\n\t\tcolor: red;'
	);
	assert.notEqual(leaky, css, 'the fixture changed theme.css');
	assert.deepEqual(leaks(leaky), ['color']);
});

test('the theme opens with the layer order and keeps its values in knead.theme (AD-16)', () => {
	const problems = layerProblems(css);
	assert.deepEqual(problems, [], problems.join('; '));
});

test('an unlayered rule after the theme block, or a second layer, is named', () => {
	const unlayered = layerProblems(`${css}\n[data-knead-theme] { --knead-text: red; }\n`);
	assert.deepEqual(unlayered, ['outside knead.theme: [data-knead-theme] { --knead-text: red; }']);
	const layered = layerProblems(`${css}\n@layer knead.host { a { --knead-text: red; } }\n`);
	assert.deepEqual(layered, [
		'outside knead.theme: @layer knead.host { a { --knead-text: red; } }'
	]);
	const nested = css.replace(
		'@layer knead.theme {',
		'@layer knead.theme {\n\t@layer x { a { b: c; } }'
	);
	assert.deepEqual(layerProblems(nested), ['another layer inside knead.theme']);
});

test('the theme marks nothing !important (AD-16)', () => {
	const found = importantNames(css);
	assert.deepEqual(found, [], `theme.css marks these !important: ${found.join(', ')}`);
});

test('an !important theme token is named', () => {
	const important = css.replace('--knead-focus: #0074e2;', '--knead-focus: #0074e2 !important;');
	assert.notEqual(important, css, 'the fixture changed theme.css');
	assert.deepEqual(importantNames(important), ['--knead-focus']);
});

test('every token a variant declares is also in the base rule', () => {
	const found = variantOnly(css);
	assert.deepEqual(found, [], `Variants declare tokens the base rule lacks: ${found.join(', ')}`);
});

test('a token dropped from the base rule only is named, even when a variant keeps it', () => {
	const spacing = '\t\t--knead-space-6: 1.5rem;\n';
	const ink = '\t\t--knead-on-accent: var(--knead-surface-desk);\n';
	const dropped = css.replace(spacing, '').replace(ink, '');
	assert.equal(
		dropped.length,
		css.length - spacing.length - ink.length,
		'the fixture dropped both'
	);
	assert.deepEqual(variantOnly(dropped), ['--knead-on-accent', '--knead-space-6']);
	const current = { subpaths: recorded.subpaths, tokens: baseTokenNames(dropped) };
	assert.deepEqual(missingNames(recorded, current), [
		'tokens --knead-on-accent',
		'tokens --knead-space-6'
	]);
});

test('the theme has no Tailwind and imports nothing', () => {
	assert.doesNotMatch(css, /@apply|@tailwind|tailwindcss|@import/);
	const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
	assert.equal(manifest.dependencies, undefined, 'no dependencies (AD-10)');
	assert.equal(manifest.peerDependencies, undefined, 'no peer dependencies (AD-10)');
});

test('a dropped token is named, and an added one is not', () => {
	const current = readSurface();
	const reduced = structuredClone(current);
	reduced.tokens = reduced.tokens.filter((name: string) => name !== '--knead-accent');
	reduced.tokens.push('--knead-something-new');
	assert.deepEqual(missingNames(current, reduced), ['tokens --knead-accent']);
});
