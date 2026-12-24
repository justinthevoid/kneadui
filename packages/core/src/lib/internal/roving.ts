/** Keys that move a roving focus position within a one-dimensional composite widget. */
export type RovingKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

/**
 * Returns the index that a navigation key should move to, skipping disabled items and
 * wrapping at either end. Returns -1 when the key is not a navigation key or nothing is enabled.
 * Right-to-left layouts swap the horizontal arrows.
 */
export function nextRovingIndex(
	key: string,
	current: number,
	disabled: readonly boolean[],
	options: { orientation?: 'horizontal' | 'vertical'; rtl?: boolean } = {}
): number {
	const count = disabled.length;
	if (!count || disabled.every(Boolean)) return -1;
	const vertical = options.orientation === 'vertical';
	const forward = vertical ? 'ArrowDown' : options.rtl ? 'ArrowLeft' : 'ArrowRight';
	const backward = vertical ? 'ArrowUp' : options.rtl ? 'ArrowRight' : 'ArrowLeft';

	const scan = (start: number, step: 1 | -1) => {
		for (let offset = 0; offset < count; offset += 1) {
			const index = (((start + step * offset) % count) + count) % count;
			if (!disabled[index]) return index;
		}
		return -1;
	};

	if (key === 'Home') return scan(0, 1);
	if (key === 'End') return scan(count - 1, -1);
	const from = current >= 0 && current < count ? current : 0;
	if (key === forward) return scan(from + 1, 1);
	if (key === backward) return scan(from - 1, -1);
	return -1;
}
