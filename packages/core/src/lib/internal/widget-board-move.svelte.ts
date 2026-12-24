// One widget being moved: picked up, proposed in another place, then dropped or put back. Whatever
// moves it (the pointer, the keyboard or the context menu) goes through here, so each way
// proposes the same layouts and emits the same intent. The proposal is local. The app's layout
// stays the confirmed one until the app sends another.
import { moveWidget, sameOrder } from './widget-board-edit.js';
import { visibleIds } from './widget-board-plan.js';
import type { WidgetBoardLayout } from './widget-board-layout.js';

export type BoardStep = 'earlier' | 'later';

export interface BoardMoveOptions {
	/** The app's current layout for the form shown, or `undefined` while there is no board. */
	layout: () => WidgetBoardLayout | undefined;
	/** A drop that changed the order: called once, with the step a menu asked for. */
	commit: (id: string, layout: WidgetBoardLayout, step: BoardStep | undefined) => void;
	/** A drop where it was picked up, which changes nothing. */
	kept: (id: string) => void;
}

export interface BoardMove {
	/** The widget picked up. */
	readonly id: string | undefined;
	/** The layout proposed, while it differs from the app's. */
	readonly proposed: WidgetBoardLayout | undefined;
	pick(id: string): boolean;
	/** Proposes `target`'s place, or with none the place it came from. Says whether that moved it. */
	to(target?: string): boolean;
	drop(step?: BoardStep): void;
	cancel(): void;
}

export function createBoardMove(options: BoardMoveOptions): BoardMove {
	let picked = $state.raw<{ id: string; from: WidgetBoardLayout }>();
	let proposed = $state.raw<WidgetBoardLayout>();

	function cancel() {
		picked = undefined;
		proposed = undefined;
	}

	return {
		get id() {
			return picked?.id;
		},
		get proposed() {
			return proposed;
		},
		pick(id) {
			const from = options.layout();
			if (picked || !from || !visibleIds(from).includes(id)) return false;
			picked = { id, from };
			return true;
		},
		to(target) {
			if (!picked) return false;
			const shown = proposed ?? picked.from;
			const next = target === undefined ? picked.from : moveWidget(shown, picked.id, target);
			if (sameOrder(next, shown)) return false;
			proposed = sameOrder(next, picked.from) ? undefined : next;
			return true;
		},
		drop(step) {
			const id = picked?.id;
			const layout = proposed;
			cancel();
			if (id === undefined) return;
			if (layout) options.commit(id, layout, step);
			else options.kept(id);
		},
		cancel
	};
}
