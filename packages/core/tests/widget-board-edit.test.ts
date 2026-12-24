import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	boardGuides,
	boxAt,
	createDwell,
	edgeScroll,
	moveWidget,
	sameOrder
} from '../src/lib/internal/widget-board-edit.ts';
import type { WidgetBoardLayout } from '../src/lib/internal/widget-board-layout.ts';

const layout = (order: string[], hidden: string[] = []): WidgetBoardLayout => ({
	version: 1,
	formFactor: 'wide',
	order,
	preferredSizes: Object.fromEntries(order.map((id) => [id, 'M' as const])),
	hidden
});

test('a moved widget takes the target place and the ones between step along', () => {
	const board = layout(['a', 'b', 'c', 'd']);
	assert.deepEqual(moveWidget(board, 'a', 'c').order, ['b', 'c', 'a', 'd']);
	assert.deepEqual(moveWidget(board, 'd', 'b').order, ['a', 'd', 'b', 'c']);
	assert.deepEqual(board.order, ['a', 'b', 'c', 'd']);
	assert.ok(sameOrder(moveWidget(moveWidget(board, 'a', 'b'), 'a', 'b'), board));
});

test('hidden widgets keep their places, and nothing moves to or from one', () => {
	const board = layout(['a', 'x', 'b', 'c'], ['x']);
	assert.deepEqual(moveWidget(board, 'a', 'c').order, ['b', 'x', 'c', 'a']);
	assert.equal(moveWidget(board, 'a', 'x'), board);
	assert.equal(moveWidget(board, 'x', 'a'), board);
	assert.equal(moveWidget(board, 'a', 'a'), board);
	assert.equal(moveWidget(board, 'a', 'gone'), board);
});

test('a box holds its own top left edge and not its far ones', () => {
	const boxes = [
		{ id: 'a', x: 0, y: 0, width: 10, height: 10 },
		{ id: 'b', x: 10, y: 0, width: 10, height: 10 }
	];
	assert.equal(boxAt(boxes, 0, 0), 'a');
	assert.equal(boxAt(boxes, 10, 5), 'b');
	assert.equal(boxAt(boxes, 20, 5), undefined);
});

test('a target counts once, after the pointer has stayed for the dwell', () => {
	const dwell = createDwell(110);
	assert.equal(dwell.at('b', 0), undefined);
	assert.equal(dwell.at('b', 100), undefined);
	// Leaving starts the wait again.
	assert.equal(dwell.at('c', 105), undefined);
	assert.equal(dwell.at('b', 120), undefined);
	assert.equal(dwell.at('b', 229), undefined);
	assert.equal(dwell.at('b', 230), 'b');
});

test('what slides under the pointer is no target until the pointer has left it', () => {
	const dwell = createDwell(110);
	dwell.at('b', 0);
	assert.equal(dwell.at('b', 110), 'b');
	assert.equal(dwell.at('c', 120), undefined);
	assert.equal(dwell.at('c', 900), undefined);
	assert.equal(dwell.at(undefined, 910), undefined);
	assert.equal(dwell.at('c', 920), undefined);
	assert.equal(dwell.at('c', 1030), 'c');
});

test('the place that never slides counts even when the pointer gets there before the next frame', () => {
	const dwell = createDwell(110, 'lead');
	dwell.at('b', 0);
	assert.equal(dwell.at('b', 110), 'b');
	assert.equal(dwell.at('lead', 120), undefined);
	assert.equal(dwell.at('lead', 230), 'lead');
});

test('the edges scroll within 64px, faster the nearer', () => {
	assert.equal(edgeScroll(400, 0, 800), 0);
	assert.equal(edgeScroll(64, 0, 800), 0);
	assert.ok(edgeScroll(40, 0, 800) < 0);
	assert.ok(edgeScroll(10, 0, 800) < edgeScroll(40, 0, 800));
	assert.ok(edgeScroll(790, 0, 800) > edgeScroll(760, 0, 800));
	// Past the edge is as fast as at it.
	assert.equal(edgeScroll(900, 0, 800), edgeScroll(800, 0, 800));
	assert.equal(edgeScroll(5, 0, 0), 0);
});

test('the stacked board shows two half cells for each row its widgets fill', () => {
	const fit = { form: 'narrow' } as Parameters<typeof boardGuides>[0];
	const tiles = [1, 2, 2].map((row, index) => ({ id: `w${index}`, size: 'S' as const, row }));
	assert.deepEqual(boardGuides(fit, tiles), [
		{ row: 1, column: 1 },
		{ row: 1, column: 2 },
		{ row: 2, column: 1 },
		{ row: 2, column: 2 }
	]);
});
