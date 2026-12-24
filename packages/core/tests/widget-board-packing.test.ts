import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
	packWidgetBoard,
	type WidgetBoardPackingInput
} from '../src/lib/internal/widget-board-packing.js';

type Widget = WidgetBoardPackingInput['widgets'][number];
type Grid = WidgetBoardPackingInput['grid'];
type Preferred = Widget['preferred'];
type Size = Widget['floor'];
type Rectangle = readonly [number, number, number, number];
type Witness = { sizes: Size[]; rectangles: readonly Rectangle[] };
type Reference =
	{ status: 'fit'; sizes: Size[]; rectangles: readonly Rectangle[] } | { status: 'infeasible' };

const require = createRequire(import.meta.url);
const { solvePacking } = require('./fixtures/packing-oracle.mjs') as {
	solvePacking(input: {
		grid: Grid;
		preferred: Preferred[];
		shrinkOrder: number[];
		floor: 'H' | 'S';
		protectedIndex: number;
		stateBudget: number;
	}): Reference | { status: 'undetermined' };
};
const fixture = require('./fixtures/widget-board-packing-cases.json') as {
	shapes: Record<Size, readonly [number, number]>;
	cases: {
		id: string;
		grid?: Grid;
		preferred: Preferred[];
		shrinkOrder?: number[];
		floor?: 'H' | 'S';
		protected?: { index: number; size: Preferred };
		expected?: Partial<Witness>;
		expectedFeasible?: Witness;
		proposedRestoration?: Witness;
	}[];
};
const ranks = ['H', 'S', 'M', 'L'] as const;

function query(grid: Grid, preferred: Preferred[], floor: Size = 'H'): WidgetBoardPackingInput {
	const widgets = preferred.map((size, index) => ({ id: `tile-${index}`, preferred: size, floor }));
	return {
		grid,
		widgets,
		shrinkOrder: widgets.map(({ id }) => id),
		protectedSize: null,
		stateBudget: 10000
	};
}

// Deliberately independent of the kernel's prefix search and pruning. Enumerate
// complete vectors, then draw each one on a plain rectangular cell array.
function draw(grid: Grid, sizes: readonly Size[]): readonly Rectangle[] | undefined {
	const [columns, rows] = grid;
	const cells = Array<boolean>(columns * rows).fill(false);
	const rectangles: Rectangle[] = [];
	for (const size of sizes) {
		const first = cells.indexOf(false);
		const [width, height] = fixture.shapes[size];
		const x = first % columns;
		const y = Math.floor(first / columns);
		if (first === -1 || x + width > columns || y + height > rows) return;
		for (let row = y; row < y + height; row++) {
			for (let column = x; column < x + width; column++) {
				if (cells[row * columns + column]) return;
				cells[row * columns + column] = true;
			}
		}
		rectangles.push([x, y, width, height]);
	}
	return rectangles;
}

function* vectors<T>(options: readonly (readonly T[])[]): Generator<T[]> {
	if (!options.length) {
		yield [];
		return;
	}
	for (const value of options[0]) {
		for (const tail of vectors(options.slice(1))) yield [value, ...tail];
	}
}

function* permutations<T>(items: readonly T[]): Generator<T[]> {
	if (!items.length) {
		yield [];
		return;
	}
	for (const [index, item] of items.entries()) {
		for (const tail of permutations(items.filter((_, i) => i !== index))) yield [item, ...tail];
	}
}

function exhaustive(input: WidgetBoardPackingInput): Reference {
	const preferenceOrder = [...input.shrinkOrder].reverse();
	const options = preferenceOrder.map((id) => {
		const widget = input.widgets.find((widget) => widget.id === id)!;
		return input.protectedSize?.id === id
			? [input.protectedSize.size]
			: ranks.slice(ranks.indexOf(widget.floor), ranks.indexOf(widget.preferred) + 1).reverse();
	});
	for (const candidate of vectors(options)) {
		const sizes = input.widgets.map(({ id }) => candidate[preferenceOrder.indexOf(id)]);
		const rectangles = draw(input.grid, sizes);
		if (rectangles) return { status: 'fit', sizes, rectangles };
	}
	return { status: 'infeasible' };
}

function compare(input: WidgetBoardPackingInput, floor?: 'H' | 'S') {
	const result = packWidgetBoard(input);
	assert.notEqual(result.status, 'undetermined');
	assert.ok(result.states <= input.stateBudget);
	const actual =
		result.status === 'fit'
			? {
					status: result.status,
					sizes: result.placements.map(({ size }) => size),
					rectangles: result.placements.map(({ rectangle }) => rectangle)
				}
			: { status: result.status };
	if (result.status === 'fit') {
		assert.deepEqual(
			result.placements.map(({ id }) => id),
			input.widgets.map(({ id }) => id)
		);
	}
	assert.deepEqual(actual, exhaustive(input), JSON.stringify(input));

	if (floor) {
		const oracle = solvePacking({
			grid: input.grid,
			preferred: input.widgets.map(({ id, preferred }) =>
				id === input.protectedSize?.id ? input.protectedSize.size : preferred
			),
			shrinkOrder: input.shrinkOrder.map((id) =>
				input.widgets.findIndex((widget) => widget.id === id)
			),
			protectedIndex: input.widgets.findIndex(({ id }) => id === input.protectedSize?.id),
			floor,
			stateBudget: input.stateBudget
		});
		if (oracle.status === 'fit') {
			assert.deepEqual(actual, {
				status: 'fit',
				sizes: oracle.sizes,
				rectangles: oracle.rectangles
			});
		} else {
			assert.equal(actual.status, oracle.status);
		}
	}
	return actual;
}

test('pinned packing cases cover exact occupancy, joint restoration and protected feasibility', () => {
	for (const entry of fixture.cases) {
		const { id, grid = [2, 4], preferred, floor = 'H' } = entry;
		const input = query(grid, preferred, floor);
		const protection = entry.protected;
		const protectedSize = protection
			? { id: input.widgets[protection.index].id, size: protection.size }
			: null;
		const shrinkOrder = entry.shrinkOrder?.map((index) => input.widgets[index].id) ?? [
			...input.shrinkOrder
		];
		if (protectedSize && !shrinkOrder.includes(protectedSize.id))
			shrinkOrder.push(protectedSize.id);

		if (id === 'P02' || id === 'P05') {
			const fixed = input.widgets.map((widget) => ({ ...widget, floor: widget.preferred }));
			assert.deepEqual(compare({ ...input, widgets: fixed }), { status: 'infeasible' });
		}
		if (id === 'P05') continue; // The optional narrow-row exception belongs to 4.3.
		const result = compare({ ...input, shrinkOrder, protectedSize }, floor);
		if (id === 'P01') assert.deepEqual(result, { status: 'fit', ...entry.expected });
		if (id === 'P03') {
			const { sizes, rectangles } = entry.proposedRestoration!;
			assert.deepEqual(result, { status: 'fit', sizes, rectangles });
		}
		if (id === 'P04') assert.deepEqual(result, { status: 'fit', ...entry.expectedFeasible });
		if (id === 'P06') assert.equal(result.status, 'infeasible');
	}
});

test('compare every priority and every protected position on small boards independently and with research', () => {
	let comparisons = 0;
	for (const grid of [
		[2, 4],
		[2, 6],
		[4, 4],
		[4, 6]
	] as const) {
		for (let count = 2; count <= 4; count++) {
			for (const preferred of vectors(
				Array.from({ length: count }, () => ['S', 'M', 'L'] as const)
			)) {
				const input = query(grid, preferred);
				for (const shrinkOrder of permutations(input.shrinkOrder)) {
					compare({ ...input, shrinkOrder }, 'H');
					comparisons++;
				}
				for (const widget of input.widgets) {
					const edit = query(grid, preferred, 'S');
					const protectedSize = { id: widget.id, size: widget.preferred };
					compare({ ...edit, shrinkOrder: [...edit.shrinkOrder].reverse(), protectedSize }, 'S');
					comparisons++;
				}
			}
		}
	}
	assert.equal(comparisons, 10188);
});

test('mixed widget floors and explicit sizes different from preferred agree with independent enumeration', () => {
	for (const preferred of vectors([
		['S', 'M', 'L'],
		['S', 'M', 'L'],
		['S', 'M', 'L']
	] as const)) {
		const input = query([3, 5], preferred);
		const widgets = input.widgets.map((widget, i): Widget => ({
			...widget,
			floor: i === 0 ? 'H' : i === 1 ? 'S' : widget.preferred
		}));
		for (const shrinkOrder of permutations(input.shrinkOrder)) {
			for (const size of ['S', 'M', 'L'] as const) {
				compare({ ...input, widgets, shrinkOrder, protectedSize: { id: widgets[1].id, size } });
			}
		}
	}
});

test('a free anchor cannot accept a rectangle that overlaps another tile', () => {
	const input = query([3, 5], ['S', 'L', 'M']);
	const widgets = input.widgets.map((widget): Widget => ({ ...widget, floor: widget.preferred }));
	assert.equal(compare({ ...input, widgets }).status, 'infeasible');
	assert.deepEqual(
		compare({ ...input, widgets: [widgets[0], widgets[1], { ...widgets[2], floor: 'S' }] }),
		{
			status: 'fit',
			sizes: ['S', 'L', 'S'],
			rectangles: [
				[0, 0, 1, 2],
				[1, 0, 2, 4],
				[0, 2, 1, 2]
			]
		}
	);
});

test('caller priority changes sizes without changing reading order', () => {
	const input = query([2, 4], ['M', 'M']);
	assert.deepEqual(compare(input), {
		status: 'fit',
		sizes: ['M', 'M'],
		rectangles: [
			[0, 0, 2, 2],
			[0, 2, 2, 2]
		]
	});
	const competing = query([2, 3], ['M', 'M']);
	// This fixture needs one widget to yield to H, and reversed priority yields a different witness.
	assert.notDeepEqual(
		compare(competing),
		compare({ ...competing, shrinkOrder: [...competing.shrinkOrder].reverse() })
	);
});

test('budgets cannot report infeasibility or release a provisional layout', () => {
	const input = query([2, 4], ['S', 'S', 'L']);
	for (let stateBudget = 0; stateBudget < 3; stateBudget++) {
		assert.deepEqual(packWidgetBoard({ ...input, stateBudget }), {
			status: 'undetermined',
			states: stateBudget
		});
	}
	assert.deepEqual(packWidgetBoard({ ...input, stateBudget: 3 }), {
		status: 'undetermined',
		states: 3
	});
	assert.equal(
		packWidgetBoard({
			...input,
			widgets: [...input.widgets.slice(0, 2), { ...input.widgets[2], preferred: 'M' }],
			stateBudget: 3
		}).status,
		'fit',
		'The same budget settles the provisional fit when its sizes are already maximal'
	);
	assert.deepEqual(compare(input), {
		status: 'fit',
		sizes: ['S', 'S', 'M'],
		rectangles: [
			[0, 0, 1, 2],
			[1, 0, 1, 2],
			[0, 2, 2, 2]
		]
	});
	const impossible = query([1, 1], ['M'], 'M');
	assert.equal(packWidgetBoard({ ...impossible, stateBudget: 0 }).status, 'undetermined');
	assert.equal(packWidgetBoard({ ...impossible, stateBudget: 1 }).status, 'infeasible');
	assert.deepEqual(packWidgetBoard({ ...query([1, 1], []), stateBudget: 0 }), {
		status: 'fit',
		placements: [],
		states: 0
	});
});

test('packing handles frozen input and grids larger than the research representation', () => {
	const input = query([2, 144], Array<Preferred>(72).fill('S'), 'S');
	for (const widget of input.widgets) Object.freeze(widget);
	Object.freeze(input.grid);
	Object.freeze(input.widgets);
	Object.freeze(input.shrinkOrder);
	Object.freeze(input);
	assert.deepEqual(packWidgetBoard(input), packWidgetBoard(input));
	assert.equal(compare(input).status, 'fit');
	const huge = packWidgetBoard(query([Number.MAX_SAFE_INTEGER, 1], ['S']));
	assert.equal(huge.status, 'fit');
	if (huge.status === 'fit') assert.deepEqual(huge.placements[0].rectangle, [0, 0, 1, 1]);
});

test('invalid caller constraints raise TypeError before any search', () => {
	const input = query([4, 4], ['L', 'M']);
	for (const patch of [
		{ grid: [0, 1] },
		{ grid: [1.5, 1] },
		{ grid: [2, Number.MAX_SAFE_INTEGER] },
		{ grid: [2] },
		{ grid: Array(2) },
		{ stateBudget: -1 },
		{ stateBudget: 0.5 },
		{ stateBudget: Infinity },
		{ stateBudget: undefined },
		{ widgets: Array(2) },
		{ widgets: [input.widgets[0], input.widgets[0]] },
		{ widgets: [{ id: '', preferred: 'S', floor: 'H' }, input.widgets[1]] },
		{ widgets: [{ id: 'tile-0', preferred: 'H', floor: 'H' }, input.widgets[1]] },
		{ widgets: [{ id: 'tile-0', preferred: 'M', floor: 'L' }, input.widgets[1]] },
		{ widgets: [{ id: 'tile-0', preferred: 'M' }, input.widgets[1]] },
		{ shrinkOrder: ['tile-0'] },
		{ shrinkOrder: ['tile-0', 'tile-0'] },
		{ shrinkOrder: ['tile-0', 'unknown'] },
		{ shrinkOrder: Array(2) },
		{ protectedSize: { id: 'unknown', size: 'M' } },
		{ protectedSize: { id: 'tile-0', size: 'H' } },
		{ protectedSize: undefined }
	]) {
		assert.throws(
			() => packWidgetBoard({ ...input, ...patch } as WidgetBoardPackingInput),
			TypeError
		);
	}
	const floor = query([4, 4], ['L'], 'M');
	assert.throws(
		() => packWidgetBoard({ ...floor, protectedSize: { id: 'tile-0', size: 'S' } }),
		TypeError
	);
});
