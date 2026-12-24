/** The drawing box a sparkline's path is laid out in; the SVG stretches it to its own size. */
export const sparkBox = { width: 100, height: 32 } as const;

/** Room kept above and below the line so a round stroke at the top or bottom isn't clipped. */
const inset = 3;

export interface SparkPaths {
	/** The line through every point, left to right. Empty when there is nothing to draw. */
	readonly line: string;
	/** The same line closed down to the bottom, for the faint fill under it. */
	readonly area: string;
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * The line and area for a run of values, oldest first, spread evenly across the box and scaled
 * between their own lowest and highest. Values that aren't finite numbers are skipped. One value,
 * or values that are all the same, draw a flat line across the middle; none draw nothing.
 */
export function sparkPaths(values: readonly number[]): SparkPaths {
	const points = values.filter((value) => Number.isFinite(value));
	if (points.length === 0) return { line: '', area: '' };
	const { width, height } = sparkBox;
	const low = Math.min(...points);
	const high = Math.max(...points);
	const span = high - low;
	const y = (value: number) =>
		round(span === 0 ? height / 2 : inset + (1 - (value - low) / span) * (height - 2 * inset));
	const drawn = points.length === 1 ? [points[0]!, points[0]!] : points;
	const step = width / (drawn.length - 1);
	const coords = drawn.map((value, index) => `${round(index * step)} ${y(value)}`);
	const line = `M${coords.join(' L')}`;
	return { line, area: `${line} L${width} ${height} L0 ${height} Z` };
}
