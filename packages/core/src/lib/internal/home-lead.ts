// How many of the lead's cards show in the column the board gives it (HomeLead).

/**
 * The first cards that fit, most pressing first. Room is kept for "+ N more" whenever some don't,
 * and the first card always shows.
 */
export function leadFit(
	heights: readonly number[],
	available: number,
	gap: number,
	more: number
): number {
	const heightOf = (count: number) =>
		heights.slice(0, count).reduce((sum, height) => sum + height, 0) + gap * Math.max(0, count - 1);
	if (heightOf(heights.length) <= available) return heights.length;
	let count = heights.length - 1;
	while (count > 1 && heightOf(count) + gap + more > available) count--;
	return Math.min(heights.length, Math.max(1, count));
}

/**
 * Which cards show where the page scrolls and the app asked for a short list: every pinned one,
 * then the most pressing of the rest until `atLeast` show. One always does. By index.
 */
export function leadColumn(pinned: readonly boolean[], atLeast = 1): ReadonlySet<number> {
	const shown = new Set(pinned.flatMap((stays, index) => (stays ? [index] : [])));
	const wanted = Math.max(1, atLeast || 0);
	for (let index = 0; index < pinned.length && shown.size < wanted; index++) shown.add(index);
	return shown;
}
