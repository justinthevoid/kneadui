// The keyboard side of edit mode, on a focused widget: Space or Enter picks it up and drops it, the
// arrow keys take it to the neighbouring slot, S, M and L resize it and Delete hides it. Every place
// it proposes goes through the board's one move (widget-board-move.svelte.ts).
import { neighbour, type BoardDirection } from './widget-board-edit.js';
import type { BoardMove } from './widget-board-move.svelte.js';
import type { BoardFitInput } from './widget-board-plan.js';
import type { WidgetBoardLayout, WidgetBoardPreferredSize } from './widget-board-layout.js';

export interface BoardKeysOptions {
	move: BoardMove;
	/** The element around the board. */
	area: () => HTMLElement | undefined;
	/** The app's layout for the form shown. */
	layout: () => WidgetBoardLayout | undefined;
	/** The fit a layout would have, with `id` as the widget just moved. */
	fitted: (layout: WidgetBoardLayout, id: string) => BoardFitInput;
	onpick: (id: string) => void;
	/** The widget is proposed in a new place. */
	onmove: (id: string, direction: BoardDirection) => void;
	/** There is no slot further that way. */
	onedge: (id: string, direction: BoardDirection) => void;
	onsize: (id: string, size: WidgetBoardPreferredSize) => void;
	onhide: (id: string) => void;
}

export interface BoardKeys {
	/** The widget picked up from the keyboard. */
	readonly held: string | undefined;
	/**
	 * The order the tiles keep in the document meanwhile. Moving the focused one there would drop its
	 * focus, and a screen reader would read it again on every step.
	 */
	readonly order: readonly string[] | undefined;
	/** A press on a widget. Only one with no `detail` is the keyboard's or a screen reader's. */
	press(id: string, event: MouseEvent): void;
	key(id: string, event: KeyboardEvent): void;
	/** Puts a held widget back. Says whether one was held. */
	cancel(): boolean;
}

const arrows: Readonly<Record<string, BoardDirection>> = {
	ArrowLeft: 'left',
	ArrowRight: 'right',
	ArrowUp: 'up',
	ArrowDown: 'down'
};
const sizes: Readonly<Record<string, WidgetBoardPreferredSize>> = { s: 'S', m: 'M', l: 'L' };

export function createBoardKeys(options: BoardKeysOptions): BoardKeys {
	const { move } = options;
	let held = $state<string>();
	let order = $state.raw<readonly string[]>();

	function release() {
		held = undefined;
		order = undefined;
	}

	function step(id: string, direction: BoardDirection, repeated: boolean) {
		const area = options.area();
		const layout = move.proposed ?? options.layout();
		if (!area || !layout) return;
		const view = area.ownerDocument.defaultView!;
		const rtl = view.getComputedStyle(area).direction === 'rtl';
		const fitted = (each: WidgetBoardLayout) => options.fitted(each, id);
		const target = neighbour(layout, id, direction, fitted, rtl);
		if (target !== undefined && move.to(target)) options.onmove(id, direction);
		// A key held down against the edge says so once.
		else if (!repeated) options.onedge(id, direction);
	}

	return {
		get held() {
			return held;
		},
		get order() {
			return order;
		},
		press(id, event) {
			if (event.detail !== 0) return;
			if (held === id) {
				release();
				move.drop();
				return;
			}
			const tiles = [...(options.area()?.querySelectorAll<HTMLElement>('[data-board-tile]') ?? [])];
			if (!move.pick(id)) return;
			held = id;
			order = tiles.map((tile) => tile.dataset.boardTile!);
			// A screen reader can press a widget without focusing it.
			tiles.find((tile) => tile.dataset.boardTile === id)?.focus({ preventScroll: true });
			options.onpick(id);
		},
		key(id, event) {
			if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
			const { key, repeat } = event;
			// Held down, Enter would pick the widget up and drop it over and over.
			if (key === 'Enter' && repeat) return event.preventDefault();
			const direction = arrows[key];
			if (held === id && direction) {
				event.preventDefault();
				step(id, direction, repeat);
			}
			if (move.id !== undefined || repeat) return;
			const size = sizes[key.toLowerCase()];
			if (size) options.onsize(id, size);
			// The key marked delete on a Mac laptop is Backspace.
			else if (key === 'Delete' || key === 'Backspace') {
				event.preventDefault();
				options.onhide(id);
			}
		},
		cancel() {
			if (held === undefined) return false;
			release();
			move.cancel();
			return true;
		}
	};
}
