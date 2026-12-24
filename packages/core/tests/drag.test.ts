// Drawer's drag to dismiss: what a release decides, before any DOM. A release past a
// quarter of the panel, or a fling, dismisses; anything shorter springs back. The policy picks how:
// full springs, reduced fades out or snaps back, none jumps to the end state.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	dragOffset,
	dragTranslate,
	flingVelocity,
	releaseDismisses,
	releaseMotion,
	releaseVelocity,
	springOptions,
	towardEdge
} from '../src/lib/motion/drag.ts';

const threshold = 6;

test('a drag measures toward its edge: down for bottom, right for right, left for left', () => {
	assert.equal(towardEdge('bottom', 30, 80), 80);
	assert.equal(towardEdge('right', 80, 30), 80);
	assert.equal(towardEdge('left', -80, 30), 80);
	assert.equal(towardEdge('left', 80, 0), -80);
});

test('the panel follows the finger toward the edge, never away from it', () => {
	assert.equal(dragOffset(42), 42);
	assert.equal(dragOffset(-42), 0);
	assert.equal(dragOffset(Number.NaN), 0);
});

test('past a quarter of the panel dismisses; less springs back', () => {
	const size = 400;
	assert.equal(releaseDismisses({ offset: 100, size, velocity: 0, threshold }), true);
	assert.equal(releaseDismisses({ offset: 99, size, velocity: 0, threshold }), false);
	assert.equal(releaseDismisses({ offset: 20, size, velocity: 0.1, threshold }), false);
});

test('a fling dismisses a short drag, but not a press inside the threshold', () => {
	const size = 400;
	assert.equal(releaseDismisses({ offset: 20, size, velocity: flingVelocity, threshold }), true);
	assert.equal(releaseDismisses({ offset: 4, size, velocity: 3, threshold }), false);
	// A fling away from the edge is no fling.
	assert.equal(releaseDismisses({ offset: 20, size, velocity: -2, threshold }), false);
});

test('a tiny panel still needs more than the drag threshold', () => {
	assert.equal(releaseDismisses({ offset: 6, size: 8, velocity: 0, threshold }), false);
	assert.equal(releaseDismisses({ offset: 7, size: 8, velocity: 0, threshold }), true);
	// An unmeasured panel dismisses only by a fling.
	assert.equal(releaseDismisses({ offset: 300, size: 0, velocity: 0, threshold }), false);
});

test('each policy releases its own way', () => {
	assert.equal(releaseMotion('full', true), 'spring-out');
	assert.equal(releaseMotion('full', false), 'spring-back');
	assert.equal(releaseMotion('reduced', true), 'fade-out');
	assert.equal(releaseMotion('reduced', false), 'snap-back');
	assert.equal(releaseMotion('none', true), 'jump-out');
	assert.equal(releaseMotion('none', false), 'snap-back');
});

test('the translate moves the panel toward its edge, and nothing is left at rest', () => {
	assert.equal(dragTranslate('bottom', 24), '0 24px');
	assert.equal(dragTranslate('right', 24), '24px 0');
	assert.equal(dragTranslate('left', 24), '-24px 0');
	assert.equal(dragTranslate('bottom', 0), undefined);
});

test('the release speed is the last 100ms of movement, in px per ms', () => {
	const samples = [
		{ distance: 0, time: 0 },
		{ distance: 10, time: 200 },
		{ distance: 40, time: 250 },
		{ distance: 100, time: 300 }
	];
	assert.equal(releaseVelocity(samples), (100 - 10) / 100);
	assert.equal(releaseVelocity([{ distance: 5, time: 0 }]), 0);
});

test("the house spring (0.42s, bounce 0.12) maps onto Svelte's per-frame spring", () => {
	const spring = springOptions(420, 0.12);
	// Motion: stiffness (2π / 0.504)² ≈ 155.4 per s², damping 2 · 0.88 · √155.4 ≈ 21.9 per s.
	assert.ok(Math.abs(spring.stiffness - 155.4 / 3600) < 0.001, `stiffness ${spring.stiffness}`);
	assert.ok(Math.abs(spring.damping - 21.94 / 60) < 0.002, `damping ${spring.damping}`);
	// More bounce, less damping; within Svelte's 0 to 1.
	assert.ok(springOptions(420, 0.3).damping < spring.damping);
	assert.ok(springOptions(1, 0).stiffness <= 1 && springOptions(1, 0).damping <= 1);
});
