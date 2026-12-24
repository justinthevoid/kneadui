import { getContext, setContext } from 'svelte';

// BottomSheet is Drawer with side="bottom" under its own `data-knead="bottom-sheet"` hook (AD-15).
// BottomSheet marks the Drawer it renders through this context; that Drawer reads the mark and
// clears it, so a Drawer placed inside the sheet's content is a plain drawer again. Internal.
const key = Symbol('Knead UI bottom sheet');

/** Marks the next Drawer down the tree as a BottomSheet. */
export function markBottomSheet(): void {
	setContext(key, true);
}

/** Whether this Drawer renders a BottomSheet; clears the mark for the Drawer's own descendants. */
export function takeBottomSheetMark(): boolean {
	const marked = getContext<boolean | undefined>(key) === true;
	if (marked) setContext(key, false);
	return marked;
}
