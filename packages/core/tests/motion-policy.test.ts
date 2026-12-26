// The motion policy (AD-8, AD-14): restrictions only tighten, and the document root counts only
// with the same marker structure.css matches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	elementCeiling,
	parseTime,
	resolveMotionPolicy,
	rootPreference
} from '../src/lib/motion/policy.ts';
import type { MotionPreference, ResolvedMotion } from '../src/lib/types.ts';

const preferences: MotionPreference[] = ['system', 'reduced', 'none'];
const ceilings: ResolvedMotion[] = ['full', 'reduced', 'none'];
const rank: Record<ResolvedMotion, number> = { full: 0, reduced: 1, none: 2 };

test('every preference, ceiling and system query resolves to the tightest of them', () => {
	for (const preference of preferences) {
		for (const ceiling of ceilings) {
			for (const system of [false, true]) {
				const asked: ResolvedMotion =
					preference === 'system' ? (system ? 'reduced' : 'full') : preference;
				const floor: ResolvedMotion = system ? 'reduced' : 'full';
				const expected = [ceiling, floor].reduce((a, b) => (rank[b] > rank[a] ? b : a), asked);
				assert.equal(
					resolveMotionPolicy(preference, ceiling, system),
					expected,
					`${preference} under ${ceiling}, system reduced ${system}`
				);
			}
		}
	}
});

test('nothing forces full motion past a restriction', () => {
	assert.equal(resolveMotionPolicy('system', 'none', false), 'none');
	assert.equal(resolveMotionPolicy('system', 'reduced', false), 'reduced');
	assert.equal(resolveMotionPolicy('system', 'full', true), 'reduced');
	assert.equal(resolveMotionPolicy('reduced', 'none', false), 'none');
	assert.equal(resolveMotionPolicy('none', 'full', false), 'none');
	assert.equal(resolveMotionPolicy('system', 'full', false), 'full');
});

/** A stand-in for the document root with only the attribute API rootPreference reads. */
function root(attributes: Record<string, string>): Element {
	return {
		hasAttribute: (name: string) => name in attributes,
		getAttribute: (name: string) => attributes[name] ?? null
	} as unknown as Element;
}

test('the root asks for reduced or no motion only beside data-knead-theme', () => {
	assert.equal(rootPreference(root({ 'data-knead-theme': '', 'data-motion': 'none' })), 'none');
	assert.equal(
		rootPreference(root({ 'data-knead-theme': '', 'data-motion': 'reduced' })),
		'reduced'
	);
	assert.equal(rootPreference(root({ 'data-motion': 'none' })), 'system', 'no marker, ignored');
	assert.equal(rootPreference(root({ 'data-knead-theme': '', 'data-motion': 'full' })), 'system');
	assert.equal(rootPreference(root({ 'data-knead-theme': '', 'data-motion': 'fast' })), 'system');
	assert.equal(rootPreference(root({ 'data-knead-theme': '' })), 'system');
	assert.equal(rootPreference(null), 'system');
});

/**
 * A stand-in for an element inside marked ancestors carrying `motions`, innermost first; each
 * one's parent finds the next.
 */
function inside(...motions: string[]): Element {
	const chain = (index: number): Element | null => {
		if (index >= motions.length) return null;
		const holder = root({ 'data-knead-theme': '', 'data-motion': motions[index] });
		return Object.assign(holder, { parentElement: finder(index + 1) });
	};
	const finder = (index: number) =>
		({
			closest(selector: string) {
				assert.equal(selector, '[data-knead-theme][data-motion]');
				return chain(index);
			}
		}) as unknown as Element;
	return finder(0);
}

test('an element is capped by the tightest data-knead-theme with data-motion around it', () => {
	assert.equal(elementCeiling(inside('none')), 'none');
	assert.equal(elementCeiling(inside('reduced')), 'reduced');
	assert.equal(elementCeiling(inside('full')), 'full');
	assert.equal(elementCeiling(inside('fast')), 'full', 'an unknown value restricts nothing');
	assert.equal(elementCeiling(inside('full', 'none')), 'none', 'an outer restriction counts');
	assert.equal(elementCeiling(inside('full', 'reduced', 'full')), 'reduced');
	assert.equal(elementCeiling(inside('reduced', 'none')), 'none');
	assert.equal(elementCeiling(inside()), 'full', 'no marked ancestor');
	assert.equal(elementCeiling({} as Element), 'full', 'no closest');
	assert.equal(elementCeiling(null), 'full');
	assert.equal(elementCeiling(undefined), 'full');
});

test('a CSS time reads its first entry in milliseconds, or nothing', () => {
	assert.equal(parseTime('200ms'), 200);
	assert.equal(parseTime('0.2s'), 200);
	assert.equal(parseTime('.5s'), 500);
	assert.equal(parseTime('0ms'), 0);
	assert.equal(parseTime('120ms, 1s'), 120);
	assert.equal(parseTime(' 1.5S '), 1500);
	for (const value of ['', 'auto', 'var(--knead-duration-medium)', '-1s', '200', 'ms', null]) {
		assert.equal(parseTime(value), undefined, String(value));
	}
	assert.equal(parseTime(undefined), undefined);
});
