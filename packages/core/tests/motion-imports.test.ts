// Every part animates through core's motion module (AD-8, AD-20). Outside src/lib/motion, nothing
// in core imports an animation engine or Svelte's motion helpers (svelte/transition,
// svelte/animate, svelte/motion with its Spring, Tween and prefersReducedMotion), calls .animate(
// or builds a KeyframeEffect itself, or queries prefers-reduced-motion from script.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = path.join(coreRoot, 'src/lib');
const motionDir = path.join(lib, 'motion');

/** Import specifiers only the motion module may use. */
const engine =
	/^(?:svelte\/transition|svelte\/animate|svelte\/motion|motion|@number-flow\/[^/]+|number-flow)(?:\/.*)?$/;

/** Each problem in one source, as "<file>: <what>". */
function leaks(file: string, source: string): string[] {
	const found = [];
	// Component styles may use the reduced-motion media query; only script code may not.
	const script = source.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
	for (const match of script.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*(['"`])([^'"`]+)\1/g)) {
		if (engine.test(match[2])) found.push(`${file}: imports ${match[2]}`);
	}
	if (/\bprefersReducedMotion\b/.test(script)) found.push(`${file}: uses prefersReducedMotion`);
	if (/prefers-reduced-motion/.test(script)) found.push(`${file}: queries prefers-reduced-motion`);
	if (/\.animate\b\s*(?:\?\.)?\s*\(/.test(script)) found.push(`${file}: calls .animate(`);
	if (/\banimate\s*\.\s*(?:call|apply)\b/.test(script)) {
		found.push(`${file}: calls animate.call or .apply`);
	}
	if (/\[\s*(['"`])animate\1\s*\]/.test(script)) found.push(`${file}: calls ['animate'](`);
	if (/\bKeyframeEffect\b/.test(script)) found.push(`${file}: uses KeyframeEffect`);
	return found;
}

function sources(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const file = path.join(dir, name);
		if (statSync(file).isDirectory()) return file === motionDir ? [] : sources(file);
		return /\.(svelte|ts|js)$/.test(name) ? [file] : [];
	});
}

/** Every problem across core's sources outside src/lib/motion. */
function coreLeaks(): string[] {
	return sources(lib).flatMap((file) =>
		leaks(path.relative(coreRoot, file).replaceAll(path.sep, '/'), readFileSync(file, 'utf8'))
	);
}

test('outside the motion module, core reaches no engine and animates nothing itself', () => {
	assert.ok(sources(lib).length > 20, 'the scan found core');
	assert.deepEqual(coreLeaks(), []);
});

test('the guard names each file that reaches past the motion module', () => {
	const fixture = `<script lang="ts">
	import { fly } from 'svelte/transition';
	import { flip } from "svelte/animate";
	import { animate } from 'motion';
	import { scroll } from 'motion/mini';
	import NumberFlow from '@number-flow/svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Tween } from 'svelte/motion';
	const lite = await import('number-flow/lite');
	node.animate([{ opacity: 0 }], 200);
</script>`;
	assert.deepEqual(leaks('components/Leaky.svelte', fixture), [
		'components/Leaky.svelte: imports svelte/transition',
		'components/Leaky.svelte: imports svelte/animate',
		'components/Leaky.svelte: imports motion',
		'components/Leaky.svelte: imports motion/mini',
		'components/Leaky.svelte: imports @number-flow/svelte',
		'components/Leaky.svelte: imports svelte/motion',
		'components/Leaky.svelte: imports svelte/motion',
		'components/Leaky.svelte: imports number-flow/lite',
		'components/Leaky.svelte: uses prefersReducedMotion',
		'components/Leaky.svelte: calls .animate('
	]);
	// Each way around the plain patterns, one per fixture so each is named on its own.
	const bypasses: [string, string][] = [
		['node.animate?.([{ opacity: 0 }], 200);', 'calls .animate('],
		[
			'Element.prototype.animate.call(node, [{ opacity: 0 }], 200);',
			'calls animate.call or .apply'
		],
		["node['animate']([{ opacity: 0 }], 200);", "calls ['animate']("],
		[
			'new Animation(new KeyframeEffect(node, [{ opacity: 0 }], 200)).play();',
			'uses KeyframeEffect'
		],
		['const engine = await import(`motion`);', 'imports motion'],
		["matchMedia('(prefers-reduced-motion: reduce)');", 'queries prefers-reduced-motion']
	];
	for (const [code, name] of bypasses) {
		assert.deepEqual(
			leaks('components/Sly.svelte', `<script lang="ts">\n\t${code}\n</script>`),
			[`components/Sly.svelte: ${name}`],
			code
		);
	}
	// Styles may use the media query.
	const fine = `<script lang="ts">
	import { useMotion } from '../motion/motion.svelte.js';
</script>

<style>
	@media (prefers-reduced-motion: reduce) {
		.part {
			transition: none;
		}
	}
</style>`;
	assert.deepEqual(leaks('components/Fine.svelte', fine), []);
});
