// Edit mode's decisions, as plain functions with no DOM, so node tests reach them: where a moved
// widget lands, what a new size, hiding and adding do to the layout, whether a size has room, what
// the pointer is over, when that counts, and how fast an edge scrolls. The pointer runtime is
// widget-board-drag.svelte.ts.
import {
	planProtectedBoard,
	planWidgetBoard,
	projectBoardAllocation,
	visibleIds,
	type BoardFitInput,
	type BoardRectangle,
	type BoardSize,
	type RenderedTile
} from './widget-board-plan.js';
import type { WidgetBoardLayout, WidgetBoardPreferredSize } from './widget-board-layout.js';

/**
 * EXPERIENCE.md's interaction values that have no motion token. `edgeSpeed` is the one it doesn't
 * give: a reviewable default, in CSS pixels per second at the very edge.
 */
export const editDefaults = {
	/** Moving more than this before the long-press is up cancels it. */
	pressSlop: 8,
	/** Holding a widget this near the top or bottom edge scrolls the stacked board. */
	edgeBand: 64,
	edgeSpeed: 900
} as const;

/**
 * The layout with `id` in `target`'s place and every widget between them one place along. Hidden
 * widgets keep their own places in the order.
 */
export function moveWidget(
	layout: WidgetBoardLayout,
	id: string,
	target: string
): WidgetBoardLayout {
	const visible = visibleIds(layout);
	const from = visible.indexOf(id);
	const to = visible.indexOf(target);
	if (from < 0 || to < 0 || from === to) return layout;
	visible.splice(from, 1);
	visible.splice(to, 0, id);
	const hidden = new Set(layout.hidden);
	let next = 0;
	return {
		...layout,
		order: layout.order.map((each) => (hidden.has(each) ? each : visible[next++]))
	};
}

export type BoardDirection = 'left' | 'right' | 'up' | 'down';

/** Where each widget shows, in steps that only have to compare with each other. */
function placesOf(fit: BoardFitInput): Map<string, { x: number; y: number }> {
	return new Map(
		planWidgetBoard(fit).tiles.map(({ id, rectangle, row, column }) => [
			id,
			{ x: rectangle?.[0] ?? column ?? 0, y: rectangle?.[1] ?? row ?? 0 }
		])
	);
}

/**
 * The widget whose place takes `id` to the neighbouring slot in a direction, or `undefined` at that
 * edge. Moving a widget packs the board again, so it asks where each new place would really put it,
 * then picks the one that stays most in line, and of those the nearest.
 */
export function neighbour(
	layout: WidgetBoardLayout,
	id: string,
	direction: BoardDirection,
	fitted: (layout: WidgetBoardLayout) => BoardFitInput,
	rtl = false
): string | undefined {
	const from = placesOf(fitted(layout)).get(id);
	if (!from) return;
	const sideways = direction === 'left' || direction === 'right';
	const forward = sideways ? (direction === 'right') !== rtl : direction === 'down';
	let best: { target: string; aside: number; along: number } | undefined;
	for (const target of visibleIds(layout)) {
		if (target === id) continue;
		const to = placesOf(fitted(moveWidget(layout, id, target))).get(id);
		if (!to) continue;
		const [dx, dy] = [to.x - from.x, to.y - from.y];
		const along = (sideways ? dx : dy) * (forward ? 1 : -1);
		const aside = Math.abs(sideways ? dy : dx);
		if (along < 0.5) continue;
		if (!best || aside < best.aside - 0.5 || (aside < best.aside + 0.5 && along < best.along - 0.5))
			best = { target, aside, along };
	}
	return best?.target;
}

export function sameOrder(a: WidgetBoardLayout, b: WidgetBoardLayout): boolean {
	return a.order.length === b.order.length && a.order.every((id, index) => id === b.order[index]);
}

export function resizeWidget(
	layout: WidgetBoardLayout,
	id: string,
	size: WidgetBoardPreferredSize
): WidgetBoardLayout {
	return { ...layout, preferredSizes: { ...layout.preferredSizes, [id]: size } };
}

/** Hiding keeps the widget, its size and its place in the order. */
export function hideWidget(layout: WidgetBoardLayout, id: string): WidgetBoardLayout {
	if (!visibleIds(layout).includes(id)) return layout;
	return { ...layout, hidden: [...layout.hidden, id] };
}

/** A hidden widget comes back at the end, at the size it had. */
export function addWidget(layout: WidgetBoardLayout, id: string): WidgetBoardLayout {
	if (!layout.hidden.includes(id)) return layout;
	return {
		...layout,
		order: [...layout.order.filter((each) => each !== id), id],
		hidden: layout.hidden.filter((each) => each !== id)
	};
}

/** Two layouts that show the same board. The order hidden widgets were hidden in doesn't count. */
export function sameLayout(a: WidgetBoardLayout, b: WidgetBoardLayout): boolean {
	return (
		a.formFactor === b.formFactor &&
		sameOrder(a, b) &&
		a.order.every((id) => a.preferredSizes[id] === b.preferredSizes[id]) &&
		a.hidden.length === b.hidden.length &&
		a.hidden.every((id) => b.hidden.includes(id))
	);
}

export const boardSizes = ['S', 'M', 'L'] as const;
export const sizeNames = { S: 'Small', M: 'Medium', L: 'Large' } as const;
/** The name of any size a widget can show at. */
export const shownName = (size: BoardSize) => (size === 'H' ? 'Header strip' : sizeNames[size]);

/**
 * Whether the board can show the widget at `size` with every other one as small as S. The stacked
 * board scrolls, so there everything has room.
 */
export function hasRoom(fit: BoardFitInput, id: string, size: WidgetBoardPreferredSize): boolean {
	if (fit.form === 'narrow') return true;
	const board = projectBoardAllocation(fit.allocation);
	if (board.status !== 'available') return false;
	return planProtectedBoard({ ...fit, grid: board.grid }, { id, size }).status === 'fit';
}

/**
 * Why a size was refused, and what would help: the largest smaller size with room, unless the
 * widget already has it.
 */
export function refusal(
	fit: BoardFitInput,
	id: string,
	size: WidgetBoardPreferredSize,
	shown: string
): string {
	const smaller = boardSizes.slice(0, boardSizes.indexOf(size)).reverse();
	const other = smaller.find((each) => hasRoom(fit, id, each));
	const help =
		other && other !== shown ? `Hide a widget or pick ${sizeNames[other]}.` : 'Hide a widget.';
	return `No room for ${sizeNames[size]}. ${help}`;
}

/** A slot's resting box in the board, whatever is animating. */
export interface BoardBox {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

export function boxAt(boxes: readonly BoardBox[], x: number, y: number): string | undefined {
	return boxes.find(
		(box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height
	)?.id;
}

/**
 * Turns what the pointer is over into a target once it has stayed there for the dwell. After the
 * board reflows, whatever slid under the pointer is not a target until the pointer has left it, so
 * a small widget dragged over a large one doesn't swap back and forth. `still` names the one place
 * that never slides, so a pointer that reached it before the next frame did go there itself.
 */
export function createDwell(dwell: number, still?: string) {
	let over: string | undefined;
	let since = 0;
	let reflowed = false;
	let ignored: string | undefined;
	return {
		/** Called on every frame of a drag; returns a target once, when its dwell is up. */
		at(under: string | undefined, now: number): string | undefined {
			if (reflowed) {
				reflowed = false;
				ignored = under === still ? undefined : under;
			}
			if (under !== ignored) ignored = undefined;
			if (under === undefined || under === ignored) {
				over = undefined;
				return;
			}
			if (under !== over) {
				over = under;
				since = now;
			}
			if (now - since < dwell) return;
			over = undefined;
			reflowed = true;
			return under;
		}
	};
}

/**
 * How fast the page scrolls, in CSS pixels per second, for a pointer at `y` between a scroller's
 * edges: nothing outside the bands, and faster the nearer the edge.
 */
export function edgeScroll(y: number, top: number, bottom: number): number {
	const band = Math.min(editDefaults.edgeBand, (bottom - top) / 2);
	if (!(band > 0)) return 0;
	const up = Math.min(1, (top + band - y) / band);
	const down = Math.min(1, (y - (bottom - band)) / band);
	if (up > 0) return -up * editDefaults.edgeSpeed;
	return down > 0 ? down * editDefaults.edgeSpeed : 0;
}

export type BoardGuide =
	{ readonly rectangle: BoardRectangle } | { readonly row: number; readonly column: number };

/** The board's 2x1 cells: the grid when wide, the two halves of each row when stacked. */
export function boardGuides(fit: BoardFitInput, tiles: readonly RenderedTile[]): BoardGuide[] {
	if (fit.form === 'narrow') {
		const rows = Math.max(0, ...tiles.map((tile) => tile.row ?? 0));
		return Array.from({ length: rows * 2 }, (_, index) => ({
			row: Math.floor(index / 2) + 1,
			column: (index % 2) + 1
		}));
	}
	const board = projectBoardAllocation(fit.allocation);
	if (board.status !== 'available') return [];
	const [columns, halfRows] = board.grid;
	return Array.from({ length: (columns * halfRows) / 2 }, (_, index) => ({
		rectangle: board.rect([index % columns, Math.floor(index / columns) * 2, 1, 2])
	}));
}
