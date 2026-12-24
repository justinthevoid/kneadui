import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	planWidgetBoard,
	projectBoardAllocation,
	planProtectedBoard,
	type BoardFitInput,
	type WideAllocation
} from '../src/lib/internal/widget-board-plan.ts';
import type {
	WidgetBoardLayout,
	WidgetBoardPreferredSize
} from '../src/lib/internal/widget-board-layout.ts';

const snapshot = (
	formFactor: WidgetBoardLayout['formFactor'],
	sizes: WidgetBoardPreferredSize[],
	hidden: string[] = []
): WidgetBoardLayout => {
	const order = sizes.map((_, i) => 'w' + i);
	return {
		version: 1,
		formFactor,
		order,
		preferredSizes: Object.fromEntries(order.map((id, i) => [id, sizes[i]])),
		hidden
	};
};
const allocation: WideAllocation = {
	width: 560,
	height: 320,
	columns: 4,
	rows: 2,
	leadColumns: 0,
	columnGap: 16,
	rowGap: 12,
	minLogicalWidth: 120,
	minHeaderHeight: 44
};
function wide(
	sizes: WidgetBoardPreferredSize[],
	hidden: string[] = []
): Extract<BoardFitInput, { form: 'wide' }> {
	const defaults = snapshot('wide', sizes, hidden);
	return {
		form: 'wide',
		allocation,
		defaults,
		saved: defaults,
		priorities: defaults.order.filter((id) => !hidden.includes(id)).reverse(),
		headers: 'last-resort',
		stateBudget: 10000
	};
}
test('canonical renderer plan preserves distinct preferred/displayed size and exact projected rectangles', () => {
	const input = wide(['M', 'S', 'S', 'S']);
	const before = JSON.stringify(input);
	const plan = planWidgetBoard({ ...input, headers: 'priority' });
	assert.equal(plan.status, 'fit');
	assert.deepEqual(
		plan.tiles.map((p) => p.size),
		['M', 'S', 'H', 'H']
	);
	assert.deepEqual(
		plan.tiles.map((p) => p.id),
		input.defaults.order
	);
	assert.deepEqual(plan.layout.preferredSizes, input.defaults.preferredSizes);
	assert.equal(JSON.stringify(input), before);
	for (const tile of plan.tiles) {
		const [x, y, w, h] = tile.rectangle!;
		assert.ok(x >= 0 && y >= 0 && x + w <= allocation.width && y + h <= allocation.height);
	}
});
test('visible inventory survives overflow, unavailable and unknown fit without exposing hidden records', () => {
	const input = wide(['L', 'M', 'L', 'M', 'S', 'L'], ['w1']);
	const overflow = planWidgetBoard({
		...input,
		allocation: { ...allocation, rows: 1, height: 160 }
	});
	assert.deepEqual(
		overflow.tiles.map((t) => t.id),
		['w0', 'w2', 'w3']
	);
	assert.deepEqual(overflow.overflow?.ids, ['w4', 'w5']);
	const unavailable = planWidgetBoard({ ...input, allocation: { ...allocation, width: 10 } });
	assert.equal(unavailable.status, 'unavailable');
	assert.deepEqual(unavailable.visible, ['w0', 'w2', 'w3', 'w4', 'w5']);
	const unknown = planWidgetBoard({ ...wide(['M', 'M']), stateBudget: 0 });
	assert.equal(unknown.status, 'undetermined');
	assert.deepEqual(unknown.tiles, []);
	assert.equal(unknown.overflow, null);
});
test('narrow groups retain the singleton half cell and natural full rows with explicit minima', () => {
	const defaults = snapshot('narrow', ['S', 'M', 'S', 'S', 'L']);
	const input = {
		form: 'narrow',
		allocation: { width: 390, columnGap: 12, rowGap: 12, minLogicalWidth: 100 },
		defaults,
		saved: defaults
	} as const;
	const plan = planWidgetBoard(input);
	assert.equal(plan.status, 'fit');
	assert.deepEqual(
		plan.tiles.map((t) => [t.row, t.column, t.span]),
		[
			[1, 1, 1],
			[2, 1, 2],
			[3, 1, 1],
			[3, 2, 1],
			[4, 1, 2]
		]
	);
	assert.equal(
		planWidgetBoard({ ...input, allocation: { ...input.allocation, width: 200 } }).status,
		'unavailable'
	);
});
test('future saved version reconciles to defaults without mutation; protected refusal cannot fold', () => {
	const input = wide(['M', 'S', 'S', 'S']);
	const future = { ...input.defaults, version: 99 };
	const plan = planWidgetBoard({ ...input, saved: future });
	assert.equal(plan.source, 'default');
	assert.deepEqual(plan.layout, input.defaults);
	assert.equal(future.version, 99);
	assert.equal(
		planProtectedBoard({ ...input, grid: [2, 4] }, { id: 'w0', size: 'L' }).status,
		'infeasible'
	);
});
test('finite overflow and unsafe derived grid dimensions never become usable geometry', () => {
	assert.throws(
		() => projectBoardAllocation({ ...allocation, rows: Number.MAX_SAFE_INTEGER }),
		/Invalid allocation/
	);
	assert.equal(
		projectBoardAllocation({ ...allocation, width: 1, height: 1, columnGap: Number.MAX_VALUE })
			.status,
		'unavailable'
	);
	assert.throws(
		() => planWidgetBoard({ ...wide(['S']), allocation: { ...allocation, width: NaN } }),
		/Invalid allocation/
	);
	assert.throws(
		() => planWidgetBoard({ ...wide(['S']), defaults: snapshot('narrow', ['S']) }),
		/form must match/
	);
});
