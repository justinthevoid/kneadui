import {
	isWidgetBoardId,
	isWidgetBoardPreferredSize,
	type WidgetBoardPreferredSize
} from './widget-board-layout.js';

const sizes = ['H', 'S', 'M', 'L'] as const;
const shapes = [
	[1, 1],
	[1, 2],
	[2, 2],
	[2, 4]
] as const;
type Size = (typeof sizes)[number];

export interface WidgetBoardPackingInput {
	readonly grid: readonly [columns: number, rows: number];
	/** Visible widgets in reading order. */
	readonly widgets: readonly {
		readonly id: string;
		readonly preferred: WidgetBoardPreferredSize;
		readonly floor: Size;
	}[];
	/** Full permutation, starting with the widget that gives way first. */
	readonly shrinkOrder: readonly string[];
	/** An edit can request a different size from the saved preference. */
	readonly protectedSize: { readonly id: string; readonly size: WidgetBoardPreferredSize } | null;
	readonly stateBudget: number;
}

interface Placement {
	readonly id: string;
	readonly size: Size;
	readonly rectangle: readonly [x: number, y: number, width: number, height: number];
}

type PackingResult =
	| { status: 'fit'; placements: readonly Placement[]; states: number }
	| { status: 'infeasible'; states: number }
	| { status: 'undetermined'; states: number };

interface SearchFrame {
	anchor: number;
	nextRank: number;
}

/** Bounded feasibility and priority comparison on a caller-supplied logical grid. */
export function packWidgetBoard(input: WidgetBoardPackingInput): PackingResult {
	const { grid, widgets, shrinkOrder, protectedSize, stateBudget } = input;
	if (!Array.isArray(grid) || grid.length !== 2) throw new TypeError('Invalid widget board grid');
	const [columns, rows] = grid;
	const capacity = columns * rows;
	if (
		!Number.isSafeInteger(columns) ||
		columns < 1 ||
		!Number.isSafeInteger(rows) ||
		rows < 1 ||
		!Number.isSafeInteger(capacity)
	)
		throw new TypeError('Invalid widget board grid');
	if (!Number.isSafeInteger(stateBudget) || stateBudget < 0) {
		throw new TypeError('Invalid widget board state budget');
	}
	if (
		!Array.isArray(widgets) ||
		!Array.isArray(shrinkOrder) ||
		shrinkOrder.length !== widgets.length
	) {
		throw new TypeError('Invalid widget board inventory or shrink order');
	}

	const count = widgets.length;
	const indices = new Map<string, number>();
	const minimum: number[] = [];
	const maximum: number[] = [];
	for (const [index, widget] of widgets.entries()) {
		if (
			!widget ||
			!isWidgetBoardId(widget.id) ||
			indices.has(widget.id) ||
			!isWidgetBoardPreferredSize(widget.preferred)
		) {
			throw new TypeError('Invalid widget board widget or preference');
		}
		const floor = sizes.indexOf(widget.floor);
		const preferred = sizes.indexOf(widget.preferred);
		if (floor < 0 || floor > preferred) throw new TypeError('Invalid widget board size floor');
		indices.set(widget.id, index);
		minimum.push(floor);
		maximum.push(preferred);
	}

	const priority: number[] = [];
	const seen = new Set<number>();
	for (const id of shrinkOrder) {
		const index = indices.get(id);
		if (index === undefined || seen.has(index))
			throw new TypeError('Invalid widget board shrink order');
		seen.add(index);
		priority.push(index);
	}
	priority.reverse();

	if (protectedSize !== null) {
		const index = indices.get(protectedSize?.id);
		if (index === undefined || !isWidgetBoardPreferredSize(protectedSize?.size)) {
			throw new TypeError('Invalid widget board protected size');
		}
		const rank = sizes.indexOf(protectedSize.size);
		if (rank < minimum[index]) throw new TypeError('Protected size is below its floor');
		minimum[index] = maximum[index] = rank;
	}
	if (count === 0) return { status: 'fit', placements: [], states: 0 };

	const remainingArea = [0];
	for (let index = count - 1; index >= 0; index--) {
		const [width, height] = shapes[minimum[index]];
		remainingArea.push(remainingArea.at(-1)! + width * height);
	}

	const occupied = new Set<number>();
	const frames: SearchFrame[] = [];
	const path: { rank: number; placement: Placement; cells: number[] }[] = [];
	let best: typeof path | undefined;
	let states = 0;

	function canImprove(): boolean {
		if (!best) return true;
		// Unplaced widgets can contribute at most their allowed size. Compare in
		// caller priority order while exploring geometries in reading order.
		for (const index of priority) {
			const upper = path[index]?.rank ?? maximum[index];
			if (upper !== best[index].rank) return upper > best[index].rank;
		}
		return false;
	}

	function enter(anchor: number): 'open' | 'closed' | 'exhausted' {
		const index = path.length;
		if (!canImprove()) return 'closed';
		if (index === count) {
			best = path.slice();
			return 'closed';
		}
		if (states === stateBudget) return 'exhausted';
		states++;
		if (capacity - occupied.size < remainingArea[count - index]) return 'closed';
		while (occupied.has(anchor)) anchor++;
		frames.push({ anchor, nextRank: maximum[index] });
		return 'open';
	}

	function undoPlacement() {
		for (const cell of path.pop()!.cells) occupied.delete(cell);
	}

	// The stack holds one frame per explored prefix, without recursive call depth.
	if (enter(0) === 'exhausted') return { status: 'undetermined', states };
	while (frames.length > 0) {
		const index = path.length;
		const frame = frames.at(-1)!;
		if (frame.nextRank < minimum[index]) {
			frames.pop();
			if (path.length) undoPlacement();
			continue;
		}

		const rank = frame.nextRank--;
		const [width, height] = shapes[rank];
		const x = frame.anchor % columns;
		const y = Math.floor(frame.anchor / columns);
		if (width > columns - x || height > rows - y) continue;
		const cells: number[] = [];
		for (let dy = 0; dy < height; dy++) {
			for (let dx = 0; dx < width; dx++) cells.push(frame.anchor + dy * columns + dx);
		}
		if (cells.some((cell) => occupied.has(cell))) continue;
		for (const cell of cells) occupied.add(cell);
		path.push({
			rank,
			placement: { id: widgets[index].id, size: sizes[rank], rectangle: [x, y, width, height] },
			cells
		});
		const next = enter(frame.anchor);
		if (next === 'exhausted') return { status: 'undetermined', states };
		if (next === 'closed') undoPlacement();
	}
	return best
		? { status: 'fit', placements: best.map((step) => step.placement), states }
		: { status: 'infeasible', states };
}
