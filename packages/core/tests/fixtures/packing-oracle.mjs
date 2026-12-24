// An exact, slow packing solver, written apart from the board's own, that its tests compare with.
// @ts-nocheck
const ranks = ['H', 'S', 'M', 'L'];
export const shapes = Object.freeze(
	[
		[1, 1],
		[1, 2],
		[2, 2],
		[2, 4]
	].map(Object.freeze)
);

function requireInput(condition, message) {
	if (!condition) throw new TypeError(message);
}

export function solvePacking({
	grid,
	preferred,
	shrinkOrder,
	floor = 'H',
	protectedIndex = -1,
	stateBudget = 250_000
}) {
	requireInput(
		Array.isArray(grid) && grid.length === 2 && grid.every((x) => Number.isSafeInteger(x) && x > 0),
		'Positive integer research grid required'
	);
	const [width, height] = grid;
	const capacity = width * height;
	requireInput(capacity <= 256, 'Research grid exceeds 256 logical cells');
	requireInput(
		Array.isArray(preferred) &&
			preferred.length <= 64 &&
			preferred.every((x) => ['S', 'M', 'L'].includes(x)),
		'Research preferences must be S/M/L, at most 64'
	);
	const n = preferred.length;
	requireInput(
		Array.isArray(shrinkOrder) &&
			shrinkOrder.length === n &&
			new Set(shrinkOrder).size === n &&
			shrinkOrder.every((i) => Number.isInteger(i) && i >= 0 && i < n),
		'Shrink order must be a full permutation'
	);
	requireInput(floor === 'S' || floor === 'H', 'Floor must be S or H');
	requireInput(
		Number.isInteger(protectedIndex) && protectedIndex >= -1 && protectedIndex < n,
		'Invalid protected index'
	);
	requireInput(
		Number.isSafeInteger(stateBudget) && stateBudget >= 0,
		'Invalid research state budget'
	);

	const ceiling = preferred.map((x) => ranks.indexOf(x));
	const minimum = ceiling.map((rank, i) => (i === protectedIndex ? rank : ranks.indexOf(floor)));
	const weights = Array(n);
	shrinkOrder.forEach((index, place) => {
		weights[index] = 1n << BigInt(2 * place);
	});
	const full = (1n << BigInt(capacity)) - 1n;
	const area = shapes.map(([w, h]) => w * h);
	const placements = Array.from({ length: capacity }, (_, index) => {
		const x = index % width,
			y = Math.floor(index / width);
		return shapes.map(([w, h]) => {
			if (x + w > width || y + h > height) return null;
			let mask = 0n;
			for (let dy = 0; dy < h; dy++)
				for (let dx = 0; dx < w; dx++) mask |= 1n << BigInt((y + dy) * width + x + dx);
			return { mask, rectangle: [x, y, w, h] };
		});
	});
	const suffixArea = Array(n + 1).fill(0);
	for (let i = n - 1; i >= 0; i--) suffixArea[i] = suffixArea[i + 1] + area[minimum[i]];
	const memo = Array.from({ length: n }, () => new Map());
	let states = 0,
		memoHits = 0,
		areaPrunes = 0,
		placementRejects = 0;
	const exhausted = Symbol('research budget exhausted');
	const earliest = (mask) => {
		const free = full ^ mask;
		return free ? (free & -free).toString(2).length - 1 : -1;
	};

	// Additive base-4 digits make lexicographic priority scoring exact. The
	// most pressing widget occupies the highest digit, with no carries.
	function visit(i, mask, used) {
		if (i === n) return { score: 0n };
		const cache = memo[i];
		if (cache.has(mask)) {
			memoHits++;
			return cache.get(mask);
		}
		if (states >= stateBudget) throw exhausted;
		states++;
		let best = null;
		if (capacity - used < suffixArea[i]) areaPrunes++;
		else {
			const index = earliest(mask);
			if (index >= 0) {
				for (let rank = ceiling[i]; rank >= minimum[i]; rank--) {
					const placement = placements[index][rank];
					if (!placement || placement.mask & mask) {
						placementRejects++;
						continue;
					}
					const nextMask = mask | placement.mask;
					const tail = visit(i + 1, nextMask, used + area[rank]);
					if (!tail) continue;
					const score = BigInt(rank) * weights[i] + tail.score;
					if (!best || score > best.score)
						best = { score, rank, nextMask, rectangle: placement.rectangle };
				}
			}
		}
		cache.set(mask, best);
		return best;
	}
	const stats = () => ({ states, memoHits, areaPrunes, placementRejects });
	try {
		const result = visit(0, 0n, 0);
		if (!result) return { status: 'infeasible', stats: stats() };
		const sizes = [],
			rectangles = [];
		let mask = 0n;
		for (let i = 0; i < n; i++) {
			const step = memo[i].get(mask);
			sizes.push(ranks[step.rank]);
			rectangles.push(step.rectangle.slice());
			mask = step.nextMask;
		}
		return { status: 'fit', sizes, rectangles, stats: stats() };
	} catch (error) {
		if (error !== exhausted) throw error;
		// Unknown is not an infeasible edit. Never return a partially qualified layout.
		return { status: 'undetermined', stats: stats() };
	}
}
