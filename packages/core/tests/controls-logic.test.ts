import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveMeter } from '../src/lib/internal/meter.ts';
import { nextRovingIndex } from '../src/lib/internal/roving.ts';

test('a low optimum treats high usage as suboptimal, then critical', () => {
	const range = { min: 0, max: 100, low: 70, high: 90, optimum: 0 };
	assert.equal(resolveMeter({ ...range, value: 40 }).level, 'optimal');
	assert.equal(resolveMeter({ ...range, value: 80 }).level, 'suboptimal');
	assert.equal(resolveMeter({ ...range, value: 95 }).level, 'critical');
	assert.equal(resolveMeter({ ...range, value: 95 }).region, 'high');
});

test('a high optimum treats low values as suboptimal, then critical', () => {
	const range = { min: 0, max: 100, low: 20, high: 50, optimum: 100 };
	assert.equal(resolveMeter({ ...range, value: 80 }).level, 'optimal');
	assert.equal(resolveMeter({ ...range, value: 30 }).level, 'suboptimal');
	const empty = resolveMeter({ ...range, value: 5 });
	assert.equal(empty.level, 'critical');
	assert.equal(empty.region, 'low');
});

test('a middle optimum is only suboptimal outside the band', () => {
	const range = { min: 0, max: 10, low: 3, high: 7, optimum: 5 };
	assert.equal(resolveMeter({ ...range, value: 5 }).level, 'optimal');
	assert.equal(resolveMeter({ ...range, value: 1 }).level, 'suboptimal');
	assert.equal(resolveMeter({ ...range, value: 9 }).level, 'suboptimal');
});

test('meter values and thresholds clamp like a native meter and survive bad input', () => {
	const over = resolveMeter({ value: 150, min: 0, max: 100 });
	assert.equal(over.value, 100);
	assert.equal(over.fraction, 1);
	assert.equal(over.level, 'optimal');
	const inverted = resolveMeter({ value: 5, min: 10, max: 0, low: -5, high: 50 });
	assert.equal(inverted.max, 10);
	assert.equal(inverted.value, 10);
	assert.equal(inverted.low, 10);
	assert.equal(inverted.high, 10);
	assert.equal(inverted.fraction, 0);
	assert.equal(resolveMeter({ value: Number.NaN, min: 0, max: 4 }).value, 0);
});

test('roving navigation wraps, skips disabled items and honors Home/End', () => {
	const disabled = [false, true, false, false];
	assert.equal(nextRovingIndex('ArrowRight', 0, disabled), 2);
	assert.equal(nextRovingIndex('ArrowRight', 3, disabled), 0);
	assert.equal(nextRovingIndex('ArrowLeft', 0, disabled), 3);
	assert.equal(nextRovingIndex('ArrowLeft', 2, disabled), 0);
	assert.equal(nextRovingIndex('Home', 3, [true, false, false]), 1);
	assert.equal(nextRovingIndex('End', 0, [false, false, true]), 1);
	assert.equal(nextRovingIndex('Enter', 0, disabled), -1);
	assert.equal(nextRovingIndex('ArrowRight', 0, [true, true]), -1);
});

test('roving navigation follows orientation and right-to-left direction', () => {
	const none = [false, false, false];
	assert.equal(nextRovingIndex('ArrowLeft', 0, none, { rtl: true }), 1);
	assert.equal(nextRovingIndex('ArrowDown', 0, none, { orientation: 'vertical' }), 1);
	assert.equal(nextRovingIndex('ArrowRight', 0, none, { orientation: 'vertical' }), -1);
});
