// Knead's CSS sits in declared layers (AD-16, AD-17): structure, then the theme, then the host
// mapping, then the parts. Every source opens with the same order statement, because layer order
// is set by first appearance and Vite can load a part's CSS before the app's stylesheet.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const order = '@layer knead.structure, knead.theme, knead.host, knead.parts;';
const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = path.join(coreRoot, 'src/lib');
const components = path.join(lib, 'components');
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const structure = withoutComments(readFileSync(path.join(lib, 'styles/structure.css'), 'utf8'));

/** The body of each `<at-rule> {` block in css, matched to its closing brace. */
function blocks(css: string, atRule: string): string[] {
	const bodies = [];
	for (let at = css.indexOf(`${atRule} {`); at !== -1; at = css.indexOf(`${atRule} {`, at + 1)) {
		const open = css.indexOf('{', at);
		let depth = 0;
		for (let i = open; i < css.length; i++) {
			if (css[i] === '{') depth++;
			if (css[i] === '}' && --depth === 0) {
				bodies.push(css.slice(open + 1, i));
				break;
			}
		}
	}
	return bodies;
}

/** The property name of every declaration in css. */
function declaredProperties(css: string): string[] {
	const names = [];
	for (const block of withoutComments(css).matchAll(/\{([^{}]*)\}/g)) {
		for (const part of block[1].split(';')) {
			const colon = part.indexOf(':');
			if (colon !== -1) names.push(part.slice(0, colon).trim());
		}
	}
	return names;
}

/**
 * The colour tokens a host may map, listed by name; anything else (shadow, radius, sizing, type,
 * motion) is a leak, however colour-like its name.
 */
const colourTokens = new Set(
	[
		'bg',
		'surface',
		'surface-desk',
		'surface-resting',
		'surface-raised',
		'surface-floating',
		'surface-muted',
		'text',
		'text-muted',
		'text-secondary',
		'text-tertiary',
		'border',
		'rule',
		'surface-sunk',
		'scrim',
		'edit-guide',
		'accent',
		'accent-hover',
		'on-accent',
		'focus',
		'danger',
		'danger-surface',
		'elevation-flat-surface',
		'elevation-raised-surface',
		'elevation-floating-surface',
		...['neutral', 'info', 'success', 'warning', 'danger', 'stale'].flatMap((tone) =>
			['edge', 'surface', 'text'].map((part) => `tone-${tone}-${part}`)
		)
	].map((name) => `--knead-${name}`)
);

/** Host-layer declarations that aren't colour tokens. */
function hostLeaks(css: string): string[] {
	const host = blocks(css, '@layer knead.host').map((body) => `{${body}}`);
	return host.flatMap(declaredProperties).filter((name) => !colourTokens.has(name));
}

/**
 * Structure-layer declarations that must be !important but aren't: token overrides, and the motion
 * cancels (animation, transition, scroll-behavior) under the reduced, none and system queries.
 * Without !important a theme, host or part rule beats them.
 */
const policyProperty = /^(--knead-|animation|transition|scroll-behavior)/;

function weakOverrides(css: string): string[] {
	const names = [];
	for (const body of blocks(css, '@layer knead.structure')) {
		for (const block of `{${body}}`.matchAll(/\{([^{}]*)\}/g)) {
			for (const part of block[1].split(';')) {
				const colon = part.indexOf(':');
				const name = part.slice(0, colon).trim();
				if (colon !== -1 && policyProperty.test(name) && !/!important\s*$/.test(part))
					names.push(name);
			}
		}
	}
	return names;
}

/** Names each component whose `<style>` doesn't open with the order and wrap all in knead.parts. */
function unlayeredStyles(sources: Record<string, string>): string[] {
	return Object.entries(sources)
		.filter(([, source]) => {
			const style = source.match(/<style[^>]*>([\s\S]*?)<\/style>/);
			if (!style) return false;
			const css = withoutComments(style[1]).trim();
			if (!css.startsWith(order)) return true;
			const rest = css.slice(order.length).trim();
			if (!rest.startsWith('@layer knead.parts {')) return true;
			const [parts] = blocks(rest, '@layer knead.parts');
			return rest !== `@layer knead.parts {${parts}}`;
		})
		.map(([file]) => file);
}

const componentSources = Object.fromEntries(
	readdirSync(components)
		.filter((file) => file.endsWith('.svelte'))
		.map((file) => [file, readFileSync(path.join(components, file), 'utf8')])
);

test('every component style opens with the layer order and sits in knead.parts', () => {
	const styled = Object.values(componentSources).filter((source) => /<style[^>]*>/.test(source));
	assert.ok(styled.length >= 26, 'the components still carry their styles');
	const unlayered = unlayeredStyles(componentSources);
	assert.deepEqual(unlayered, [], `Styles outside the declared layers: ${unlayered.join(', ')}`);
});

test('a style without the order statement or the knead.parts wrapper is named', () => {
	const style = (css: string) => `<script lang="ts"></script>\n\n<style>\n${css}\n</style>\n`;
	assert.deepEqual(
		unlayeredStyles({
			'Layered.svelte': style(`\t${order}\n\n\t@layer knead.parts {\n\t\t.a { color: red; }\n\t}`),
			'NoOrder.svelte': style('\t@layer knead.parts {\n\t\t.a { color: red; }\n\t}'),
			'NoWrapper.svelte': style(`\t${order}\n\n\t.a { color: red; }`),
			'Outside.svelte': style(`\t${order}\n\n\t@layer knead.parts {\n\t}\n\t.a { color: red; }`),
			'Lang.svelte': '<style lang="css">\n\t.a { color: red; }\n</style>\n'
		}),
		['NoOrder.svelte', 'NoWrapper.svelte', 'Outside.svelte', 'Lang.svelte']
	);
});

test('structure.css opens with the layer order and holds only structure and host', () => {
	const css = structure.trim();
	assert.ok(css.startsWith(order), `structure.css must open with ${order}`);
	const layers = [...css.slice(order.length).matchAll(/@layer\s+([\w.]+)/g)].map((m) => m[1]);
	assert.deepEqual(layers, ['knead.structure', 'knead.host']);
});

test('the host layer maps colours only, so the house depth and radius stay (AD-16)', () => {
	assert.equal(blocks(structure, '@layer knead.host').length, 1, 'one host layer');
	const leaks = hostLeaks(structure);
	assert.deepEqual(leaks, [], `The host layer declares more than colours: ${leaks.join(', ')}`);
});

test('a shadow, elevation, radius, sizing or colour-named token in the host layer is named', () => {
	const selector = "[data-knead-theme]:is([data-host='chatgpt'], [data-host-colors]) {";
	assert.ok(structure.includes(selector), 'the fixture finds the host mapping');
	const leaky = structure.replace(
		selector,
		selector +
			'\n\t\t--knead-radius-lg: 1.25rem;\n\t\t--knead-shadow-sm: none;\n\t\t--knead-elevation-raised: none;\n\t\t--knead-player-padding: 1rem;\n\t\t--knead-text-size: 2rem;\n\t\t--knead-surface-padding: 0;'
	);
	assert.deepEqual(hostLeaks(leaky), [
		'--knead-radius-lg',
		'--knead-shadow-sm',
		'--knead-elevation-raised',
		'--knead-player-padding',
		'--knead-text-size',
		'--knead-surface-padding'
	]);
});

test('every token override and motion cancel in the structure layer is !important', () => {
	const weak = weakOverrides(structure);
	assert.deepEqual(weak, [], `Structure overrides without !important: ${weak.join(', ')}`);
});

test('a structure token override without !important is named', () => {
	const weak = structure.replace(
		'--knead-border: var(--knead-text-secondary, var(--knead-text-muted)) !important;',
		'--knead-border: var(--knead-text-secondary, var(--knead-text-muted));'
	);
	assert.notEqual(weak, structure, 'the fixture changed structure.css');
	assert.deepEqual(weakOverrides(weak), ['--knead-border']);
});

test('a motion cancel without !important is named, under the attribute and the system query', () => {
	// The data-motion block's declarations sit two tabs deep; the media query's sit three deep.
	const attribute = structure.replace(
		'\t\tanimation: none !important;\n\t\ttransition: none !important;',
		'\t\tanimation: none;\n\t\ttransition: none !important;'
	);
	assert.notEqual(attribute, structure, 'the attribute fixture changed structure.css');
	assert.deepEqual(weakOverrides(attribute), ['animation']);
	const media = structure.replace(
		'\t\t\tanimation: none !important;\n\t\t\ttransition-property: opacity !important;',
		'\t\t\tanimation: none !important;\n\t\t\ttransition-property: opacity;'
	);
	assert.notEqual(media, structure, 'the media fixture changed structure.css');
	assert.deepEqual(weakOverrides(media), ['transition-property']);
});

test('core carries no house values and no Tailwind', () => {
	const tokens = new Set(declaredProperties(blocks(structure, '@layer knead.structure')[0]));
	for (const token of ['--knead-radius-lg', '--knead-space-4', '--knead-font-body']) {
		assert.ok(!tokens.has(token), `${token} belongs to the theme`);
	}
	const files = (dir: string): string[] =>
		readdirSync(dir).flatMap((name) => {
			const full = path.join(dir, name);
			return statSync(full).isDirectory() ? files(full) : [full];
		});
	const tailwind = [...files(lib), path.join(coreRoot, 'package.json')].filter((file) =>
		/@apply|@tailwind|tailwindcss/.test(readFileSync(file, 'utf8'))
	);
	assert.deepEqual(tailwind, [], `Tailwind in core: ${tailwind.join(', ')}`);
});
