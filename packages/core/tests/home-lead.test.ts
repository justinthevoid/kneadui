import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadColumn, leadFit } from '../src/lib/internal/home-lead.ts';

test('every card shows while they all fit, exactly included', () => {
	assert.equal(leadFit([100, 100, 100], 324, 12, 44), 3);
	assert.equal(leadFit([], 0, 12, 44), 0);
	assert.equal(leadFit([100, 100], Infinity, 12, 44), 2);
});

test('cards fold from the end, and "+ N more" gets its room', () => {
	// Two cards alone would fit in 230, but not with the button under them.
	assert.equal(leadFit([100, 100, 100], 230, 12, 44), 1);
	assert.equal(leadFit([100, 100, 100], 268, 12, 44), 2);
});

test('the most pressing card always shows', () => {
	assert.equal(leadFit([400, 100], 200, 12, 44), 1);
	assert.equal(leadFit([400], 200, 12, 44), 1);
});

test('one column keeps every pinned card and fills up most pressing first', () => {
	const shown = (pinned: boolean[], atLeast?: number) =>
		[...leadColumn(pinned, atLeast)].sort((a, b) => a - b);
	assert.deepEqual(shown([false, true, false, false, true], 3), [0, 1, 4]);
	assert.deepEqual(shown([true, true, true, false], 2), [0, 1, 2]);
	assert.deepEqual(shown([false, false], 5), [0, 1]);
	assert.deepEqual(shown([], 3), []);
});

test('one column always shows a card, whatever minimum it is given', () => {
	for (const least of [undefined, 0, -2, NaN])
		assert.deepEqual([...leadColumn([false, false], least)], [0]);
});
