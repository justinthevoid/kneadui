// How the gallery's board fits its tiles to the space it has. Pure: no DOM, so the node tests run
// it on the sizes the stub hosts give. On a wide frame every tile shows at once, full (name,
// summary, preview) where they fit, else compact (name and state count); only when neither fits,
// or the frame is narrow (a phone), does the board scroll.

export type BoardMode = 'full' | 'compact' | 'scroll';

export interface BoardFit {
	readonly mode: BoardMode;
	readonly columns: number;
	readonly rows: number;
}

export interface BoardSpace {
	/** The board's own width and height, in CSS px. */
	readonly width: number;
	readonly height: number;
	/** How many tiles. */
	readonly count: number;
	/** The gap between tiles, both ways. */
	readonly gap: number;
	/**
	 * The frame's width, when the board is narrower than the frame (the page's padding): it decides
	 * whether the frame is narrow. The board's width when left out.
	 */
	readonly frameWidth?: number;
}

/** Below this frame width the board scrolls: a phone. */
export const narrowWidth = 640;
/** The smallest full tile. */
export const fullTile = { width: 188, height: 148 } as const;
/** The smallest compact tile. */
export const compactTile = { width: 148, height: 48 } as const;
/** A scrolling board's tiles: full ones, this tall, at least this wide. */
export const scrollTile = { width: 168, height: 168 } as const;

/**
 * The column count that gives tiles at least `min` both ways and makes them largest, measured as
 * `min(width * 0.75, height)`; the fewest columns on a tie. `undefined` when none does.
 */
function bestFit(space: BoardSpace, min: { width: number; height: number }) {
	const { width, height, count, gap } = space;
	let best: { columns: number; rows: number; score: number } | undefined;
	for (let columns = 1; columns <= count; columns += 1) {
		const rows = Math.ceil(count / columns);
		const tileWidth = (width - gap * (columns - 1)) / columns;
		const tileHeight = (height - gap * (rows - 1)) / rows;
		if (tileWidth < min.width || tileHeight < min.height) continue;
		const score = Math.min(tileWidth * 0.75, tileHeight);
		if (!best || score > best.score) best = { columns, rows, score };
	}
	return best && { columns: best.columns, rows: best.rows };
}

/** The board's mode and grid for a space. */
export function fitBoard(space: BoardSpace): BoardFit {
	const count = Math.max(0, Math.floor(space.count));
	const gap = Math.max(0, space.gap);
	const width = Math.max(0, space.width);
	const height = Math.max(0, space.height);
	const scroll = (): BoardFit => {
		const columns = Math.max(1, Math.floor((width + gap) / (scrollTile.width + gap)));
		return { mode: 'scroll', columns, rows: Math.max(1, Math.ceil(count / columns)) };
	};
	if (count === 0) return { mode: 'full', columns: 1, rows: 1 };
	if ((space.frameWidth ?? width) < narrowWidth) return scroll();
	const fitted = { width, height, count, gap };
	const full = bestFit(fitted, fullTile);
	if (full) return { mode: 'full', ...full };
	const compact = bestFit(fitted, compactTile);
	if (compact) return { mode: 'compact', ...compact };
	return scroll();
}
