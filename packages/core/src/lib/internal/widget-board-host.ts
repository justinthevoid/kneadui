// The public board's policy: it turns what the host port reports and the box the board really has
// into one fit input for the planner. Pure: no DOM and no window, so the caller passes every
// measurement in and the node tests run it at each recorded host size.
import { reconcileWidgetBoardLayout, type WidgetBoardLayout } from './widget-board-layout.js';
import { projectBoardAllocation, visibleIds, type BoardFitInput } from './widget-board-plan.js';

/** `pressing` is "Your call" or above; everything else is `quiet`. */
export type WidgetBoardLevel = 'quiet' | 'pressing';

export interface WidgetBoardItem {
	/** Stable, and the same id the layouts use. */
	readonly id: string;
	/** The widget's visible name. */
	readonly label: string;
	/** How pressing it is now. Read when the board fits, never on a data change. Default `quiet`. */
	readonly level?: WidgetBoardLevel;
	/** Gives way before every other widget, whatever its level. */
	readonly shrinkFirst?: boolean;
}

/** One layout for each form factor; they are independent. */
export interface WidgetBoardLayouts<T = WidgetBoardLayout> {
	readonly wide: T;
	readonly narrow: T;
}

/** What the caller measured, in CSS pixels. */
export interface BoardMeasure {
	/** The board's own allocated width. */
	readonly width: number;
	/** From the top of the host's container down to the top of the board. */
	readonly top: number;
	/** The host port's container size; `undefined` falls back to the board's own box. */
	readonly hostWidth: number | undefined;
	readonly hostHeight: number | undefined;
	/** What the host covers at the bottom. */
	readonly bottomInset: number;
	/** What the app keeps free under the board. */
	readonly bottomSpace: number;
	/** An explicit board height, already clear of the inset; replaces the host's height. */
	readonly height: number | undefined;
	readonly lead: boolean;
	readonly columnGap: number;
	readonly rowGap: number;
	/** The phone stack's gap, both ways. */
	readonly stackGap: number;
	/** The reader's text size over the browser's usual 16px. */
	readonly textScale: number;
}

export type BoardAllocation =
	| Pick<Extract<BoardFitInput, { form: 'wide' }>, 'form' | 'allocation'>
	| Pick<Extract<BoardFitInput, { form: 'narrow' }>, 'form' | 'allocation'>;

/**
 * The board's numbers, all in CSS pixels, in one place. They are reviewable defaults, set on
 * 2026-12-21 from ChatGPT's recorded sidebar (1748x1014 and 1992x996, 112 covered at the bottom);
 * Claude's and Codex's sizes are not measured yet. The gaps match the theme's
 * `--knead-board-column-gap` and `--knead-board-row-gap`, which win where a theme sets others.
 */
export const boardDefaults = {
	/** From this container width: 12 columns, 4 for the lead and 8 for the widgets. */
	twelveColumnsFrom: 1360,
	/** From this container width: 8 columns, 4 and 4. Below it: one stacked column. */
	eightColumnsFrom: 960,
	leadColumns: 4,
	/** The least a row may be, so fewer rows means more widgets step down the ladder. */
	minimumRow: 168,
	/** With fewer rows than this the board stacks. */
	fewestRows: 2,
	/** A taller container gets taller rows, not more of them. */
	mostRows: 4,
	columnGap: 24,
	rowGap: 20,
	/** The stacked column's gap, both ways. */
	stackGap: 14,
	/** The widest page margin on each side: a board this much narrower than its container fills it. */
	pageMargin: 96,
	/** The narrowest usable S, and the shortest usable header strip (a 44px target). */
	minimumSmall: 160,
	minimumHeader: 44,
	/** Half of a stacked pair narrower than this can't hold a word of text. */
	minimumPair: 96
} as const;
/** Distinct packing states a fit may explore; a five-widget board takes a few hundred. */
const stateBudget = 20_000;

/**
 * The board's grid for a measurement. The container's width decides the columns and the height
 * left above the inset decides the rows. Too narrow or too short stacks the widgets in one column
 * that scrolls. Larger text counts as a smaller container, so nothing is cut off at 200%.
 */
export function boardAllocation(measure: BoardMeasure): BoardAllocation {
	const width = Math.max(0, Math.floor(measure.width));
	const scale = Math.max(1, measure.textScale);
	// A board in one column of a wide page isn't a wide board, so its own box caps the host's width.
	const container =
		Math.min(measure.hostWidth ?? Infinity, width + 2 * boardDefaults.pageMargin) / scale;
	const stacked: BoardAllocation = {
		form: 'narrow',
		allocation: {
			width,
			columnGap: measure.stackGap,
			rowGap: measure.stackGap,
			minLogicalWidth: boardDefaults.minimumPair
		}
	};
	if (container < boardDefaults.eightColumnsFrom) return stacked;

	// The one place the inset is taken off. An explicit height is already clear of it.
	const height = Math.floor(
		measure.height ??
			(measure.hostHeight ?? 0) - measure.top - measure.bottomInset - measure.bottomSpace
	);
	const rows = Math.min(
		boardDefaults.mostRows,
		Math.floor((height + measure.rowGap) / (boardDefaults.minimumRow * scale + measure.rowGap))
	);
	if (rows < boardDefaults.fewestRows) return stacked;
	const allocation = {
		width,
		height,
		columns: container >= boardDefaults.twelveColumnsFrom ? 12 : 8,
		rows,
		leadColumns: measure.lead ? boardDefaults.leadColumns : 0,
		columnGap: measure.columnGap,
		rowGap: measure.rowGap,
		minLogicalWidth: boardDefaults.minimumSmall,
		minHeaderHeight: boardDefaults.minimumHeader
	};
	// Only a theme with far wider gaps gets here without a usable cell.
	if (projectBoardAllocation(allocation).status === 'unavailable') return stacked;
	return { form: 'wide', allocation };
}

/**
 * Who gives way first: widgets marked first to shrink, then quiet ones, then pressing ones, each
 * from the end of the order backwards; the widget just changed comes after all of them.
 */
export function shrinkOrder(
	visible: readonly string[],
	items: readonly WidgetBoardItem[],
	changed?: string
): string[] {
	const byId = new Map(items.map((item) => [item.id, item]));
	const turn = (id: string) => {
		if (id === changed) return 3;
		const item = byId.get(id);
		if (item?.shrinkFirst) return 0;
		return item?.level === 'pressing' ? 2 : 1;
	};
	// The sort is stable, so each turn keeps the order's end first.
	return [...visible].reverse().sort((a, b) => turn(a) - turn(b));
}

export interface BoardRequest {
	readonly allocation: BoardAllocation;
	readonly items: readonly WidgetBoardItem[];
	readonly defaults: WidgetBoardLayouts;
	readonly saved: Partial<WidgetBoardLayouts<unknown>> | undefined;
	readonly changed?: string;
}

/** The layout a form shows: the saved one, or the default where that can't be read. */
export function boardLayout(
	form: 'wide' | 'narrow',
	defaults: WidgetBoardLayouts,
	saved: Partial<WidgetBoardLayouts<unknown>> | undefined
): WidgetBoardLayout {
	return reconcileWidgetBoardLayout(saved?.[form], defaults[form]).layout;
}

/** One fit event's input: the levels are read here, so later data changes can't move anything. */
export function boardFit(request: BoardRequest): BoardFitInput {
	const { allocation, items, defaults, saved, changed } = request;
	const known = new Set(items.map((item) => item.id));
	const missing = defaults[allocation.form].order.filter((id) => !known.has(id));
	if (missing.length)
		throw new TypeError(`Knead: WidgetBoard has no widget for: ${missing.join(', ')}.`);
	const layout = boardLayout(allocation.form, defaults, saved);
	const shared = { saved: layout, defaults: defaults[allocation.form] };
	if (allocation.form === 'narrow') return { ...allocation, ...shared };
	return {
		...allocation,
		...shared,
		priorities: shrinkOrder(visibleIds(layout), items, changed),
		// A header strip only when even every widget at S doesn't fit (EXPERIENCE.md's ladder).
		headers: 'last-resort',
		stateBudget
	};
}
