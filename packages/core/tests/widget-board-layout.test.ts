import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	reconcileWidgetBoardLayout,
	type WidgetBoardLayout
} from '../src/lib/internal/widget-board-layout.js';

const defaults = {
	version: 1,
	formFactor: 'wide',
	order: Object.freeze(['one', 'two', 'three', 'four']),
	preferredSizes: Object.freeze({ one: 'S', two: 'M', three: 'L', four: 'S' }),
	hidden: Object.freeze(['two', 'four'])
} as const satisfies WidgetBoardLayout;
Object.freeze(defaults);

const saved = Object.freeze({
	version: 1,
	formFactor: 'wide',
	order: Object.freeze(['two', 'removed', 'one']),
	preferredSizes: Object.freeze({ two: 'S', removed: 'L', one: 'M' }),
	hidden: Object.freeze(['removed', 'one'])
});

test('reconcile in saved order, discard removed records, append defaults and keep visibility', () => {
	const result = reconcileWidgetBoardLayout(saved, defaults);
	assert.deepEqual(result, {
		source: 'saved',
		layout: {
			version: 1,
			formFactor: 'wide',
			order: ['two', 'one', 'three', 'four'],
			preferredSizes: { two: 'S', one: 'M', three: 'L', four: 'S' },
			hidden: ['one', 'four']
		}
	});
	assert.deepEqual(saved.order, ['two', 'removed', 'one']);
	assert.deepEqual(saved.hidden, ['removed', 'one']);
	assert.deepEqual(defaults.order, ['one', 'two', 'three', 'four']);
});

test('a malformed snapshot falls back as a whole, including removed and hidden records', () => {
	const unreadable = Proxy.revocable({}, {});
	unreadable.revoke();
	let accessorReads = 0;
	for (const snapshot of [
		undefined,
		null,
		42,
		JSON.stringify(saved),
		[],
		{ ...saved, version: 2 },
		{ ...saved, version: 0 },
		{ ...saved, version: '1' },
		{ ...saved, formFactor: 'narrow' },
		{ ...saved, formFactor: 'desktop' },
		{ ...saved, order: ['two', 'two', 'one'] },
		{ ...saved, order: ['two', '', 'one'] },
		{ ...saved, order: ['two', ' ', 'one'] },
		{ ...saved, order: ['two', 42, 'one'] },
		{ ...saved, order: Array(3) },
		{ ...saved, preferredSizes: { two: 'S', one: 'M' } },
		{ ...saved, preferredSizes: { ...saved.preferredSizes, removed: 'H' } },
		{ ...saved, preferredSizes: { ...saved.preferredSizes, extra: 'S' } },
		{ ...saved, preferredSizes: Object.create(saved.preferredSizes) },
		{ ...saved, hidden: ['one', 'one'] },
		{ ...saved, hidden: ['three'] },
		{ ...saved, hidden: [true] },
		{ ...saved, hidden: 'one' },
		{ ...saved, hidden: Array(2) },
		{ ...saved, displaySizes: {} },
		{
			...saved,
			get hidden() {
				accessorReads++;
				return saved.hidden;
			}
		},
		unreadable.proxy
	]) {
		const result = reconcileWidgetBoardLayout(snapshot, defaults);
		assert.deepEqual(result, { source: 'default', layout: defaults });
		assert.notEqual(result.layout.order, defaults.order);
		assert.notEqual(result.layout.preferredSizes, defaults.preferredSizes);
		assert.notEqual(result.layout.hidden, defaults.hidden);
	}
	assert.equal(accessorReads, 0);
});

test('same-factor narrow snapshots and empty inventories are valid', () => {
	const narrow = { ...defaults, formFactor: 'narrow' } as const;
	const empty = { ...narrow, order: [], preferredSizes: {}, hidden: [] };
	assert.equal(reconcileWidgetBoardLayout(empty, narrow).source, 'saved');
	assert.deepEqual(reconcileWidgetBoardLayout(empty, narrow).layout, narrow);
	assert.deepEqual(reconcileWidgetBoardLayout({ ...saved, formFactor: 'narrow' }, empty), {
		source: 'saved',
		layout: empty
	});
});

test('IDs matching object property names remain ordinary widget IDs', () => {
	const snapshot = {
		version: 1,
		formFactor: 'wide',
		order: ['constructor', 'toString', '__proto__'],
		preferredSizes: { ['__proto__']: 'M', constructor: 'L', toString: 'S' },
		hidden: ['__proto__']
	} as const;
	const result = reconcileWidgetBoardLayout(snapshot, snapshot);
	assert.equal(result.source, 'saved');
	assert.deepEqual(result.layout, snapshot);
	assert.equal(Object.getPrototypeOf(result.layout.preferredSizes), Object.prototype);
	assert.equal(result.layout.preferredSizes['__proto__'], 'M');
});

test('malformed caller defaults are rejected explicitly', () => {
	assert.throws(
		() => reconcileWidgetBoardLayout(saved, { ...defaults, hidden: ['unknown'] }),
		TypeError
	);
});
