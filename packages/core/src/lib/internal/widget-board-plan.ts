// Internal, host-independent WidgetBoard policy. The caller explicitly owns
// allocated dimensions, fit-event inputs and policy; no host defaults here.
import {
	isWidgetBoardPreferredSize,
	reconcileWidgetBoardLayout,
	type WidgetBoardLayout,
	type WidgetBoardPreferredSize
} from './widget-board-layout.js';
import { packWidgetBoard, type WidgetBoardPackingInput } from './widget-board-packing.js';

export type BoardSize = WidgetBoardPreferredSize | 'H';
export type BoardRectangle = readonly [x: number, y: number, width: number, height: number];
export type HeaderPolicy = 'never' | 'last-resort' | 'priority';
export interface BoardLayoutInput {
	readonly saved: unknown;
	readonly defaults: WidgetBoardLayout;
}
export interface WideBoardInput extends BoardLayoutInput {
	readonly grid: WidgetBoardPackingInput['grid'];
	readonly priorities: readonly string[];
	readonly headers: HeaderPolicy;
	readonly stateBudget: number;
}
type Decoded = ReturnType<typeof reconcileWidgetBoardLayout>;
type PackingFit = Extract<ReturnType<typeof packWidgetBoard>, { status: 'fit' }>;
type Placement = PackingFit['placements'][number];
type Overflow = { readonly ids: readonly string[]; readonly rectangle: BoardRectangle };
type WideDecision = Decoded &
	(
		| {
				status: 'fit';
				states: number;
				tier: 'S' | 'H' | 'overflow';
				placements: readonly Placement[];
				overflow: Overflow | null;
		  }
		| { status: 'infeasible' | 'undetermined'; states: number }
	);
const positiveInteger = (v: number) => Number.isSafeInteger(v) && v > 0;
const nonnegative = (v: number) => Number.isFinite(v) && v >= 0;

function validateGrid(grid: WideBoardInput['grid']) {
	if (
		!Array.isArray(grid) ||
		grid.length !== 2 ||
		!grid.every(positiveInteger) ||
		!Number.isSafeInteger(grid[0] * grid[1])
	)
		throw new TypeError('Invalid logical grid');
}
function visibleInventory(input: WideBoardInput) {
	const decoded = reconcileWidgetBoardLayout(input.saved, input.defaults);
	if (decoded.layout.formFactor !== 'wide') throw new TypeError('Expected wide layout');
	const visible = visibleIds(decoded.layout);
	if (
		!Array.isArray(input.priorities) ||
		input.priorities.length !== visible.length ||
		new Set(input.priorities).size !== visible.length ||
		input.priorities.some((id) => !visible.includes(id))
	)
		throw new TypeError('Invalid visible shrink order');
	return { ...decoded, visible };
}
export function visibleIds(layout: WidgetBoardLayout): string[] {
	const hidden = new Set(layout.hidden);
	return layout.order.filter((id) => !hidden.has(id));
}

/** Apply an explicit policy to the accepted bounded ordered packing kernel. */
export function planWideBoard(input: WideBoardInput): WideDecision {
	validateGrid(input.grid);
	if (!['never', 'last-resort', 'priority'].includes(input.headers))
		throw new TypeError('Explicit header policy required');
	if (!Number.isSafeInteger(input.stateBudget) || input.stateBudget < 0)
		throw new TypeError('Invalid state budget');
	const { layout, source, visible } = visibleInventory(input);
	const capacity = input.grid[0] * input.grid[1];
	const inventory = visible.map((id) => ({ id, preferred: layout.preferredSizes[id] }));
	let states = 0;
	// The exact omitted suffix consumes one real cell; no fake widget ID.
	if (visible.length > capacity && input.headers !== 'never') {
		const rectangleAt = (index: number): BoardRectangle => [
			index % input.grid[0],
			Math.floor(index / input.grid[0]),
			1,
			1
		];
		return {
			status: 'fit',
			source,
			layout,
			states,
			tier: 'overflow',
			placements: visible
				.slice(0, capacity - 1)
				.map((id, i) => ({ id, size: 'H', rectangle: rectangleAt(i) })),
			overflow: { ids: visible.slice(capacity - 1), rectangle: rectangleAt(capacity - 1) }
		};
	}
	const floors: readonly ('S' | 'H')[] =
		input.headers === 'priority' ? ['H'] : input.headers === 'last-resort' ? ['S', 'H'] : ['S'];
	for (const floor of floors) {
		if (inventory.length * (floor === 'S' ? 2 : 1) > capacity) continue;
		const packed = packWidgetBoard({
			grid: input.grid,
			widgets: inventory.map((widget) => ({ ...widget, floor })),
			shrinkOrder: input.priorities,
			protectedSize: null,
			stateBudget: input.stateBudget - states
		});
		states += packed.states;
		if (packed.status === 'fit')
			return {
				status: 'fit',
				source,
				layout,
				states,
				tier: floor,
				placements: packed.placements,
				overflow: null
			};
		// Never reinterpret uncertainty as permission to fold another tier.
		if (packed.status === 'undetermined') return { status: 'undetermined', source, layout, states };
	}
	return { status: 'infeasible', source, layout, states };
}

/** Feasibility query only; no edit is committed by a fit. */
export function planProtectedBoard(
	input: WideBoardInput,
	request: NonNullable<WidgetBoardPackingInput['protectedSize']>
): Decoded & ReturnType<typeof packWidgetBoard> {
	validateGrid(input.grid);
	const { layout, source, visible } = visibleInventory(input);
	if (!request || !visible.includes(request.id) || !isWidgetBoardPreferredSize(request.size))
		throw new TypeError('Resize requires a visible widget and S/M/L');
	const result = packWidgetBoard({
		grid: input.grid,
		widgets: visible.map((id) => ({ id, preferred: layout.preferredSizes[id], floor: 'S' })),
		shrinkOrder: input.priorities,
		protectedSize: request,
		stateBudget: input.stateBudget
	});
	return { ...result, source, layout };
}
export type NarrowRow =
	| { kind: 'small'; ids: readonly string[]; unusedSlots: number }
	| { kind: 'full'; ids: readonly [string]; size: 'M' | 'L' };
export function planNarrowBoard(input: BoardLayoutInput): Decoded & { rows: readonly NarrowRow[] } {
	const { layout, source } = reconcileWidgetBoardLayout(input.saved, input.defaults);
	if (layout.formFactor !== 'narrow') throw new TypeError('Expected narrow layout');
	const rows: NarrowRow[] = [];
	let pair: string[] = [];
	const flush = () => {
		if (pair.length) rows.push({ kind: 'small', ids: pair, unusedSlots: 2 - pair.length });
		pair = [];
	};
	for (const id of visibleIds(layout)) {
		const size = layout.preferredSizes[id];
		if (size === 'S') {
			pair.push(id);
			if (pair.length === 2) flush();
		} else {
			flush();
			rows.push({ kind: 'full', ids: [id], size });
		}
	}
	flush();
	return { source, layout, rows };
}

export interface WideAllocation {
	readonly width: number;
	readonly height: number;
	readonly columns: number;
	readonly rows: number;
	readonly leadColumns: number;
	readonly columnGap: number;
	readonly rowGap: number;
	readonly minLogicalWidth: number;
	readonly minHeaderHeight: number;
}
type Projection =
	| { status: 'unavailable'; reason: 'insufficient-operable-space' }
	| {
			status: 'available';
			grid: readonly [number, number];
			lead: BoardRectangle | null;
			cellWidth: number;
			halfRow: number;
			rect(rectangle: BoardRectangle): BoardRectangle;
	  };
export function projectBoardAllocation(input: WideAllocation): Projection {
	const {
		width,
		height,
		columns,
		rows,
		leadColumns,
		columnGap,
		rowGap,
		minLogicalWidth,
		minHeaderHeight
	} = input;
	if (
		![width, height, columnGap, rowGap, minLogicalWidth, minHeaderHeight].every(nonnegative) ||
		!positiveInteger(columns) ||
		columns % 2 !== 0 ||
		!positiveInteger(rows) ||
		!Number.isSafeInteger(leadColumns) ||
		leadColumns < 0 ||
		leadColumns >= columns ||
		leadColumns % 2 !== 0 ||
		!Number.isSafeInteger(rows * 2) ||
		!Number.isSafeInteger((columns - leadColumns) * rows)
	)
		throw new TypeError('Invalid allocation');
	const column = (width - (columns - 1) * columnGap) / columns;
	const row = (height - (rows - 1) * rowGap) / rows;
	const cellWidth = 2 * column + columnGap;
	const halfRow = (row - rowGap) / 2;
	const x0 = leadColumns * (column + columnGap);
	if (
		![column, row, cellWidth, halfRow, x0].every(Number.isFinite) ||
		column <= 0 ||
		halfRow <= 0 ||
		cellWidth < minLogicalWidth ||
		halfRow < minHeaderHeight
	)
		return { status: 'unavailable', reason: 'insufficient-operable-space' };
	const grid = [(columns - leadColumns) / 2, rows * 2] as const;
	const lead: BoardRectangle | null = leadColumns ? [0, 0, x0 - columnGap, height] : null;
	const rect = ([x, y, w, h]: BoardRectangle): BoardRectangle => {
		if (
			![x, y, w, h].every(Number.isSafeInteger) ||
			x < 0 ||
			y < 0 ||
			w < 1 ||
			h < 1 ||
			w > grid[0] - x ||
			h > grid[1] - y
		)
			throw new TypeError('Logical rectangle outside allocation');
		const projected: BoardRectangle = [
			x0 + x * (cellWidth + columnGap),
			y * (halfRow + rowGap),
			w * cellWidth + (w - 1) * columnGap,
			h * halfRow + (h - 1) * rowGap
		];
		if (!projected.every(Number.isFinite)) throw new TypeError('Invalid projected rectangle');
		return projected;
	};
	return { status: 'available', grid, lead, cellWidth, halfRow, rect };
}

export interface NarrowAllocation {
	readonly width: number;
	readonly columnGap: number;
	readonly rowGap: number;
	readonly minLogicalWidth: number;
}
export type BoardFitInput = BoardLayoutInput &
	(
		| {
				readonly form: 'wide';
				readonly allocation: WideAllocation;
				readonly priorities: readonly string[];
				readonly headers: HeaderPolicy;
				readonly stateBudget: number;
		  }
		| { readonly form: 'narrow'; readonly allocation: NarrowAllocation }
	);
export interface RenderedTile {
	readonly id: string;
	readonly size: BoardSize;
	readonly rectangle?: BoardRectangle;
	readonly row?: number;
	readonly column?: number;
	readonly span?: number;
}
export interface BoardPlan extends Decoded {
	readonly status: 'fit' | 'unavailable' | 'infeasible' | 'undetermined';
	readonly visible: readonly string[];
	readonly tiles: readonly RenderedTile[];
	readonly lead: BoardRectangle | null;
	readonly overflow: Overflow | null;
}

/** One immutable fit-event snapshot. Content and open callbacks are not inputs. */
export function planWidgetBoard(input: BoardFitInput): BoardPlan {
	const decoded = reconcileWidgetBoardLayout(input.saved, input.defaults);
	if (decoded.layout.formFactor !== input.form)
		throw new TypeError('Allocation and layout form must match');
	const visible = visibleIds(decoded.layout);
	const base = { ...decoded, visible, tiles: [], lead: null, overflow: null };
	if (input.form === 'narrow') {
		const { width, columnGap, rowGap, minLogicalWidth } = input.allocation;
		if (![width, columnGap, rowGap, minLogicalWidth].every(nonnegative))
			throw new TypeError('Invalid allocation');
		const half = (width - columnGap) / 2;
		if (half <= 0 || half < minLogicalWidth) return { ...base, status: 'unavailable' };
		const narrow = planNarrowBoard({ saved: decoded.layout, defaults: input.defaults });
		const tiles = narrow.rows.flatMap((row, y) =>
			row.ids.map((id, x) => ({
				id,
				size: decoded.layout.preferredSizes[id],
				row: y + 1,
				column: row.kind === 'full' ? 1 : x + 1,
				span: row.kind === 'full' ? 2 : 1
			}))
		);
		return { ...base, status: 'fit', tiles };
	}
	const allocation = projectBoardAllocation(input.allocation);
	if (allocation.status === 'unavailable') return { ...base, status: 'unavailable' };
	const wide = planWideBoard({ ...input, grid: allocation.grid });
	if (wide.status !== 'fit') return { ...base, status: wide.status };
	return {
		...base,
		status: 'fit',
		lead: allocation.lead,
		tiles: wide.placements.map((p) => ({
			id: p.id,
			size: p.size,
			rectangle: allocation.rect(p.rectangle)
		})),
		overflow: wide.overflow
			? { ids: wide.overflow.ids, rectangle: allocation.rect(wide.overflow.rectangle) }
			: null
	};
}
