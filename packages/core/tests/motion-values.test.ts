import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// DESIGN.md's motion values are theme tokens, the old names follow them (AD-15), the
// character variants set the new names, and structure.css turns reduced into 120ms fades and
// none into stillness.
const theme = readFileSync(new URL('../../theme-knead/theme.css', import.meta.url), 'utf8');
const structure = readFileSync(new URL('../src/lib/styles/structure.css', import.meta.url), 'utf8');
const motion = readFileSync(new URL('../src/lib/motion/motion.svelte.ts', import.meta.url), 'utf8');

function declarations(css: string, opening: string): Record<string, string> {
	const start = css.indexOf(opening);
	assert.notEqual(start, -1, `missing ${opening}`);
	const body = css.slice(start + opening.length, css.indexOf('}', start + opening.length));
	const values: Record<string, string> = {};
	for (const match of body.matchAll(/(--knead-[a-z0-9-]+):\s*([^;]+);/g))
		values[match[1]] = match[2].replace(/\s*!important/, '').trim();
	return values;
}

const base = declarations(theme, '\t[data-knead-theme] {\n');

test("the motion tokens are DESIGN.md's", () => {
	assert.deepEqual(
		Object.fromEntries(
			[
				'duration-fast',
				'duration-medium',
				'duration-slow',
				'stagger',
				'ease',
				'spring-duration',
				'spring-bounce',
				'spring-css',
				'lift-duration',
				'lift-scale',
				'jiggle-swing',
				'jiggle-angle',
				'long-press',
				'drag-threshold',
				'reflow-dwell'
			].map((name) => [name, base[`--knead-${name}`]])
		),
		{
			'duration-fast': '120ms',
			'duration-medium': '240ms',
			'duration-slow': '420ms',
			stagger: '40ms',
			ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
			'spring-duration': '420ms',
			'spring-bounce': '0.12',
			'spring-css': 'cubic-bezier(0.2, 0.9, 0.3, 1.06)',
			'lift-duration': '160ms',
			'lift-scale': '1.04',
			'jiggle-swing': '300ms',
			'jiggle-angle': '0.32deg',
			'long-press': '500ms',
			'drag-threshold': '6px',
			'reflow-dwell': '110ms'
		}
	);
	assert.equal(base['--knead-duration-normal'], 'var(--knead-duration-medium)');
	assert.ok(base['--knead-press-scale']);
});

test('the character variants set the new duration names', () => {
	for (const character of ['precise', 'expressive']) {
		const values = declarations(theme, `[data-knead-theme][data-character='${character}'] {\n`);
		for (const name of ['fast', 'medium', 'slow'])
			assert.ok(values[`--knead-duration-${name}`], `${character} sets ${name}`);
		assert.ok(!('--knead-duration-normal' in values), `${character} leaves the old name to follow`);
	}
});

test('reduced is a 120ms fade everywhere, and none is still', () => {
	const reduced = declarations(structure, "[data-knead-theme][data-motion='reduced'] {\n");
	for (const name of ['fast', 'medium', 'slow', 'normal'])
		assert.equal(reduced[`--knead-duration-${name}`], '120ms', `reduced ${name}`);
	assert.equal(reduced['--knead-stagger'], '0ms');
	assert.equal(reduced['--knead-lift-scale'], '1');
	const none = declarations(structure, "[data-knead-theme][data-motion='none'] {\n");
	for (const name of ['fast', 'medium', 'slow', 'normal'])
		assert.equal(none[`--knead-duration-${name}`], '0ms', `none ${name}`);
	// Reduced keeps only opacity transitions, at 120ms; none cancels every transition.
	assert.match(
		structure,
		/\[data-motion='reduced'\] \*::after \{\s*animation: none !important;\s*transition-property: opacity !important;\s*transition-duration: 120ms !important;/
	);
	assert.match(
		structure,
		/\[data-motion='none'\] \*::after \{\s*animation: none !important;\s*transition: none !important;/
	);
	// The module's fade is the same fixed 120ms.
	assert.match(motion, /export const reducedFade = 120;/);
});

test('the module offers one loop, the jiggle, and play() never repeats', () => {
	const infinite = [...motion.matchAll(/Infinity/g)].length;
	assert.equal(infinite, 1, 'Infinity appears once, in jiggle');
	assert.match(motion, /function jiggle\([\s\S]*?Infinity,\s*'alternate'/);
	assert.match(motion, /function play\([\s\S]*?return start\(element, keyframes, timing\);/);
});
