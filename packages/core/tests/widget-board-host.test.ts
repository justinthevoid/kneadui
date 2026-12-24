import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
	boardAllocation,
	boardDefaults,
	boardFit,
	shrinkOrder,
	type BoardMeasure,
	type WidgetBoardItem
} from '../src/lib/internal/widget-board-host.ts';
import { planWidgetBoard } from '../src/lib/internal/widget-board-plan.ts';
import type {
	WidgetBoardLayout,
	WidgetBoardPreferredSize
} from '../src/lib/internal/widget-board-layout.ts';

const layout = (
	formFactor: 'wide' | 'narrow',
	sizes: Record<string, WidgetBoardPreferredSize>
): WidgetBoardLayout => ({
	version: 1,
	formFactor,
	order: Object.keys(sizes),
	preferredSizes: sizes,
	hidden: []
});
// EXPERIENCE.md's default layouts.
const defaults = {
	wide: layout('wide', { weather: 'L', projects: 'L', today: 'L', machines: 'M', earlier: 'M' }),
	narrow: layout('narrow', { weather: 'L', today: 'L', projects: 'L', machines: 'S', earlier: 'S' })
};
const items: WidgetBoardItem[] = [
	{ id: 'weather', label: 'Weather' },
	{ id: 'projects', label: 'Projects', level: 'pressing' },
	{ id: 'today', label: 'Today' },
	{ id: 'machines', label: 'Machines' },
	{ id: 'earlier', label: 'Earlier today', shrinkFirst: true }
];
/** A board that fills a host's container: 48px margins, a 140px page header, 20px kept below. */
const measure = (
	hostWidth: number,
	hostHeight: number,
	patch: Partial<BoardMeasure> = {}
): BoardMeasure => ({
	width: hostWidth - 2 * 48,
	top: 140,
	hostWidth,
	hostHeight,
	bottomInset: 112,
	bottomSpace: 20,
	height: undefined,
	lead: true,
	columnGap: boardDefaults.columnGap,
	rowGap: boardDefaults.rowGap,
	stackGap: boardDefaults.stackGap,
	textScale: 1,
	...patch
});
const plan = (m: BoardMeasure, list = items, saved?: { wide?: unknown; narrow?: unknown }) =>
	planWidgetBoard(boardFit({ allocation: boardAllocation(m), items: list, defaults, saved }));
const sizes = (m: BoardMeasure, list = items) => plan(m, list).tiles.map((tile) => tile.size);
const grid = (m: BoardMeasure) => {
	const { form, allocation } = boardAllocation(m);
	return form === 'wide' ? [allocation.columns, allocation.rows] : form;
};

test('columns follow the container: 12 from 1360px, 8 from 960px, one stack below', () => {
	assert.deepEqual(grid(measure(1992, 996)), [12, 3]);
	assert.deepEqual(grid(measure(1748, 1014)), [12, 4]);
	assert.deepEqual(grid(measure(1654, 940)), [12, 3]);
	assert.deepEqual(grid(measure(1440, 900)), [12, 3]);
	assert.deepEqual(grid(measure(1360, 900)), [12, 3]);
	assert.deepEqual(grid(measure(1359, 900)), [8, 3]);
	assert.deepEqual(grid(measure(960, 900)), [8, 3]);
	assert.equal(grid(measure(959, 900)), 'narrow');
	assert.equal(grid(measure(390, 844, { width: 358 })), 'narrow');
});

test('rows are min(4, floor((height + 20) / 188)), and fewer than two stack', () => {
	const rows = (height: number) => {
		const shape = grid(measure(1992, 996, { height }));
		return typeof shape === 'string' ? shape : shape[1];
	};
	assert.deepEqual([355, 356, 543, 544, 731, 732, 3000].map(rows), ['narrow', 2, 2, 3, 3, 4, 4]);
});

test('the board uses its own box in a column of a wide page, and with no host size', () => {
	assert.deepEqual(grid(measure(1992, 996, { width: 900 })), [8, 3]);
	assert.equal(grid(measure(1992, 996, { width: 358 })), 'narrow');
	assert.deepEqual(grid(measure(1992, 996, { hostWidth: undefined })), [12, 3]);
});

test('the inset comes off the host height once, and an explicit height is left alone', () => {
	const height = (m: BoardMeasure) => {
		const { form, allocation } = boardAllocation(m);
		return form === 'wide' ? allocation.height : undefined;
	};
	assert.equal(height(measure(1992, 996)), 996 - 140 - 112 - 20);
	assert.equal(height(measure(1992, 996, { bottomSpace: 0 })), 996 - 140 - 112);
	assert.equal(height(measure(1992, 996, { height: 500 })), 500);
});

test('text at twice the size counts as half the container', () => {
	assert.equal(grid(measure(1440, 900, { textScale: 2 })), 'narrow');
	assert.equal(grid(measure(1992, 700, { textScale: 1.5 })), 'narrow');
});

test("the theme's gaps are the board's defaults", () => {
	const theme = readFileSync(new URL('../../theme-knead/theme.css', import.meta.url), 'utf8');
	assert.match(theme, new RegExp(`--knead-board-column-gap: ${boardDefaults.columnGap}px;`));
	assert.match(theme, new RegExp(`--knead-board-row-gap: ${boardDefaults.rowGap}px;`));
});

test('first to shrink, then quiet from the end, then pressing, the one just changed last', () => {
	const order = defaults.wide.order;
	assert.deepEqual(shrinkOrder(order, items), [
		'earlier',
		'machines',
		'today',
		'weather',
		'projects'
	]);
	assert.deepEqual(shrinkOrder(order, items, 'machines'), [
		'earlier',
		'today',
		'weather',
		'projects',
		'machines'
	]);
	assert.deepEqual(shrinkOrder(order, []), [...order].reverse());
});

test('four rows hold the default layout with no hole; each lost row steps down in order', () => {
	assert.deepEqual(sizes(measure(1748, 1014)), ['L', 'L', 'L', 'M', 'M']);
	assert.deepEqual(sizes(measure(2560, 1440)), ['L', 'L', 'L', 'M', 'M']);
	// Three rows are again exactly full.
	assert.deepEqual(sizes(measure(1992, 996)), ['L', 'L', 'M', 'S', 'S']);
	assert.deepEqual(sizes(measure(1992, 700)), ['S', 'L', 'S', 'S', 'S']);
	assert.deepEqual(sizes(measure(1088, 846)), ['M', 'S', 'S', 'S', 'S']);
	assert.deepEqual(sizes(measure(1088, 700)), ['S', 'S', 'S', 'H', 'H']);
	// Growing back is the same fit, so the sizes return.
	assert.deepEqual(sizes(measure(1748, 1014)), ['L', 'L', 'L', 'M', 'M']);
});

test('the pressing widget keeps its size over an earlier quiet one', () => {
	const pressing = (id: string) =>
		items.map((item) => ({ ...item, level: item.id === id ? 'pressing' : 'quiet' }) as const);
	assert.equal(sizes(measure(1992, 700), pressing('projects'))[1], 'L');
	assert.equal(sizes(measure(1992, 700), pressing('today'))[2], 'L');
});

test('an unreadable or newer saved layout shows the default and is not written to', () => {
	const newer = Object.freeze({ ...defaults.wide, version: 2, order: ['earlier'] });
	for (const wide of [newer, 'nonsense', null, 7]) {
		const shown = plan(measure(1992, 996), items, { wide });
		assert.deepEqual(
			shown.tiles.map((tile) => tile.id),
			defaults.wide.order
		);
	}
	assert.equal(newer.version, 2);
});

test('a widget the saved layout lacks joins at the end at its default size', () => {
	const wide = layout('wide', { today: 'S', weather: 'S', projects: 'S', machines: 'S' });
	assert.deepEqual(
		plan(measure(1992, 996), items, { wide }).tiles.map(({ id, size }) => [id, size]),
		[
			['today', 'S'],
			['weather', 'S'],
			['projects', 'S'],
			['machines', 'S'],
			['earlier', 'M']
		]
	);
});

test('the phone stacks in its own order with two small widgets side by side', () => {
	const phone = plan(measure(390, 844, { width: 358 }));
	assert.deepEqual(
		phone.tiles.map(({ id, row, column, span }) => [id, row, column, span]),
		[
			['weather', 1, 1, 2],
			['today', 2, 1, 2],
			['projects', 3, 1, 2],
			['machines', 4, 1, 1],
			['earlier', 4, 2, 1]
		]
	);
});

test('a layout that names a widget the app did not pass is a clear error', () => {
	assert.throws(() => plan(measure(1992, 996), items.slice(1)), /no widget for: weather/);
});
