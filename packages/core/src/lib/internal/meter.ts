/** Where a meter value sits relative to its supplied low/high thresholds. */
export type MeterRegion = 'low' | 'middle' | 'high';
/** Native <meter> levels: optimum region, adjacent region, or the far region. */
export type MeterLevel = 'optimal' | 'suboptimal' | 'critical';

export interface MeterRange {
	value: number;
	min: number;
	max: number;
	low?: number;
	high?: number;
	optimum?: number;
}

export interface ResolvedMeter {
	value: number;
	min: number;
	max: number;
	low: number;
	high: number;
	optimum: number;
	/** 0–1 position of the clamped value inside min/max. */
	fraction: number;
	region: MeterRegion;
	level: MeterLevel;
}

function finite(value: number | undefined, fallback: number) {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number) {
	return Math.min(Math.max(value, min), max);
}

/**
 * Resolves thresholds with the HTML <meter> clamping rules and its optimum/sub-optimum
 * algorithm, so the visual level matches what a native meter would report.
 */
export function resolveMeter(range: MeterRange): ResolvedMeter {
	const min = finite(range.min, 0);
	const max = Math.max(min, finite(range.max, 1));
	const value = clamp(finite(range.value, min), min, max);
	const low = clamp(finite(range.low, min), min, max);
	const high = clamp(finite(range.high, max), low, max);
	const optimum = clamp(finite(range.optimum, min + (max - min) / 2), min, max);
	const fraction = max === min ? 0 : (value - min) / (max - min);
	const region: MeterRegion = value < low ? 'low' : value > high ? 'high' : 'middle';

	let level: MeterLevel;
	if (optimum < low) {
		level = value <= low ? 'optimal' : value <= high ? 'suboptimal' : 'critical';
	} else if (optimum > high) {
		level = value >= high ? 'optimal' : value >= low ? 'suboptimal' : 'critical';
	} else {
		level = value >= low && value <= high ? 'optimal' : 'suboptimal';
	}

	return { value, min, max, low, high, optimum, fraction, region, level };
}
