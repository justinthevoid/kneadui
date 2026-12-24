// WidgetBoard by keyboard, with no DOM: which slot is next in a direction, and the words the board
// says. The board's own fit decides where a move really puts a widget.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	moveWidget,
	neighbour,
	type BoardDirection
} from '../src/lib/internal/widget-board-edit.ts';
import { boardAllocation, boardFit } from '../src/lib/internal/widget-board-host.ts';
import type { WidgetBoardLayout } from '../src/lib/internal/widget-board-layout.ts';
import * as words from '../src/lib/internal/widget-board-speech.ts';

const home = (
	formFactor: 'wide' | 'narrow',
	sizes: Record<string, 'S' | 'M' | 'L'>,
	hidden: string[] = []
): WidgetBoardLayout => ({
	version: 1,
	formFactor,
	order: Object.keys(sizes),
	preferredSizes: sizes,
	hidden
});
/** The order after one step, or undefined at an edge. */
function step(layout: WidgetBoardLayout, id: string, direction: BoardDirection, rtl = false) {
	const wide = layout.formFactor === 'wide';
	const allocation = boardAllocation({
		width: wide ? 1652 : 358,
		top: 140,
		hostWidth: wide ? 1748 : 390,
		hostHeight: wide ? 1014 : 844,
		bottomInset: wide ? 112 : 0,
		bottomSpace: 20,
		height: undefined,
		lead: true,
		columnGap: 24,
		rowGap: 20,
		stackGap: 14,
		textScale: 1
	});
	const items = layout.order.map((each) => ({ id: each, label: each }));
	const fitted = (next: WidgetBoardLayout) =>
		boardFit({
			allocation,
			items,
			defaults: { wide: layout, narrow: layout },
			saved: { [layout.formFactor]: next },
			changed: id
		});
	const target = neighbour(layout, id, direction, fitted, rtl);
	return target && moveWidget(layout, id, target).order.join(' ');
}

// weather | projects
// today   | machines
//         | log
const wide = home('wide', { weather: 'L', projects: 'L', today: 'L', machines: 'M', log: 'M' });

test('on the wide board a step goes to the slot beside, above or below', () => {
	assert.equal(step(wide, 'weather', 'right'), 'projects weather today machines log');
	assert.equal(step(wide, 'weather', 'down'), 'projects today weather machines log');
	// Straight down, which is two places later in the list.
	assert.equal(step(wide, 'projects', 'down'), 'weather today machines projects log');
	assert.equal(step(wide, 'today', 'up'), 'today weather projects machines log');
	assert.equal(step(wide, 'today', 'right'), 'weather projects machines today log');
	assert.equal(step(wide, 'log', 'up'), 'weather projects today log machines');
	assert.equal(step(wide, 'log', 'left'), 'weather projects log today machines');
});

test('at an edge there is no slot, rather than one on another row', () => {
	assert.equal(step(wide, 'weather', 'left'), undefined);
	assert.equal(step(wide, 'weather', 'up'), undefined);
	assert.equal(step(wide, 'projects', 'right'), undefined);
	assert.equal(step(wide, 'today', 'left'), undefined);
	assert.equal(step(wide, 'log', 'down'), undefined);
});

test('right-to-left text swaps left and right', () => {
	assert.equal(step(wide, 'weather', 'left', true), 'projects weather today machines log');
	assert.equal(step(wide, 'weather', 'right', true), undefined);
});

test('stacked, up and down move and left and right only swap a pair', () => {
	const narrow = home('narrow', { weather: 'L', today: 'L', machines: 'S', log: 'S', notes: 'M' });
	assert.equal(step(narrow, 'weather', 'down'), 'today weather machines log notes');
	assert.equal(step(narrow, 'weather', 'right'), undefined);
	assert.equal(step(narrow, 'weather', 'up'), undefined);
	assert.equal(step(narrow, 'machines', 'right'), 'weather today log machines notes');
	assert.equal(step(narrow, 'machines', 'left'), undefined);
	assert.equal(step(narrow, 'log', 'left'), 'weather today log machines notes');
	assert.equal(step(narrow, 'machines', 'up'), 'weather machines today log notes');
	assert.equal(step(narrow, 'machines', 'down'), 'weather today log notes machines');
});

test('the words name the place among the widgets that show, and what is beside it', () => {
	const layout = home('wide', { weather: 'S', today: 'S', projects: 'S' }, ['today']);
	const name = (id: string) => id[0].toUpperCase() + id.slice(1);
	assert.equal(
		words.movedWords(layout, 'projects', name, 'right'),
		'Projects moved right. Now 2 of 2, after Weather.'
	);
	assert.equal(
		words.movedWords(layout, 'weather', name, 'earlier'),
		'Weather moved earlier. Now 1 of 2, before Projects.'
	);
	assert.equal(words.edgeWords('Weather', 'down', undefined), "Weather can't go further down.");
	assert.equal(
		words.editingWords(undefined),
		'Editing home. Drag a widget, or focus one and press Space to pick it up.'
	);
});

test('the widgets that gave up room are named once, with a size when they share it', () => {
	const name = (id: string) => id.toUpperCase();
	const before = new Map([
		['a', 'M'],
		['b', 'L'],
		['c', 'L'],
		['d', 'S']
	] as const);
	const say = (after: Record<string, 'H' | 'S' | 'M' | 'L'>) =>
		words.shrankWords(before, new Map(Object.entries(after)), 'a', name);
	assert.equal(say({ a: 'S', b: 'L', c: 'L', d: 'M' }), '');
	// Made smaller, it asked nobody for room.
	assert.equal(say({ a: 'S', b: 'M', c: 'L', d: 'S' }), ' B shrank to Medium to fit.');
	assert.equal(say({ a: 'L', b: 'M', c: 'L', d: 'S' }), ' B shrank to Medium to make room.');
	assert.equal(say({ a: 'L', b: 'M', c: 'M', d: 'S' }), ' B and C shrank to Medium to make room.');
	assert.equal(say({ a: 'L', b: 'M', c: 'S', d: 'H' }), ' B, C and D shrank to make room.');
	assert.equal(
		say({ a: 'L', b: 'L', c: 'L', d: 'H' }),
		' D shrank to a header strip to make room.'
	);
});
