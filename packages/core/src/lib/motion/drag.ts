// The drag-to-dismiss decisions, as plain functions with no DOM, so node tests reach them. The
// runtime that tracks the pointer and drives the spring is drag.svelte.ts. Internal to core.
import type { ResolvedMotion } from '../types.js';

/** The edge a panel is docked to, and dragged toward to dismiss it. */
export type DragSide = 'bottom' | 'right' | 'left';

/**
 * A release this fast toward the edge (pixels per millisecond) dismisses however short the drag
 * was, as a flick does on a phone.
 */
export const flingVelocity = 0.5;

/**
 * How far a pointer has moved toward `side`'s edge, in pixels: positive toward the edge, negative
 * away from it.
 */
export function towardEdge(side: DragSide, dx: number, dy: number): number {
	if (side === 'bottom') return dy;
	return side === 'right' ? dx : -dx;
}

/** The panel's offset for a drag: it follows the finger toward the edge, never away from it. */
export function dragOffset(distance: number): number {
	return Number.isFinite(distance) && distance > 0 ? distance : 0;
}

export interface Release {
	/** How far the panel was dragged toward its edge, in pixels. */
	offset: number;
	/** The panel's size along the drag (height for bottom, width for the sides), in pixels. */
	size: number;
	/** The release speed toward the edge, in pixels per millisecond. */
	velocity: number;
	/** DESIGN.md's drag threshold (6px): less than this is a press, not a drag. */
	threshold: number;
}

/**
 * Whether a release dismisses: past a quarter of the panel (never less than the drag threshold),
 * or a fling toward the edge once the drag has passed the threshold. Anything else springs back.
 */
export function releaseDismisses({ offset, size, velocity, threshold }: Release): boolean {
	const floor = Math.max(0, threshold);
	if (!(offset > floor)) return false;
	if (velocity >= flingVelocity) return true;
	const quarter = Number.isFinite(size) && size > 0 ? size / 4 : Infinity;
	return offset >= Math.max(floor, quarter);
}

/**
 * What a release does under each policy. Under `full` the panel springs to its end (out past its
 * edge, or back open); under `reduced` it fades out over 120ms, or snaps back at once; under
 * `none` it jumps to its end state.
 */
export type ReleaseMotion = 'spring-out' | 'spring-back' | 'fade-out' | 'snap-back' | 'jump-out';

export function releaseMotion(policy: ResolvedMotion, dismiss: boolean): ReleaseMotion {
	if (policy === 'full') return dismiss ? 'spring-out' : 'spring-back';
	if (policy === 'reduced') return dismiss ? 'fade-out' : 'snap-back';
	return dismiss ? 'jump-out' : 'snap-back';
}

/** The CSS `translate` that moves a panel `offset` pixels toward `side`'s edge. */
export function dragTranslate(side: DragSide, offset: number): string | undefined {
	if (!(offset > 0)) return undefined;
	const px = Math.round(offset * 100) / 100;
	if (side === 'bottom') return `0 ${px}px`;
	return side === 'right' ? `${px}px 0` : `${-px}px 0`;
}

/**
 * Svelte's `Spring` options for the house spring, given as Motion gives it (DESIGN.md: a visual
 * duration and a bounce). Motion's spring has stiffness `(2π / (1.2 · duration))²` and damping
 * `2 · (1 − bounce) · √stiffness` per second, with unit mass; Svelte's integrates per frame at
 * 60fps, so stiffness divides by 60² and damping by 60.
 */
export function springOptions(durationMs: number, bounce: number) {
	const seconds = Number.isFinite(durationMs) && durationMs > 0 ? durationMs / 1000 : 0.42;
	const root = (2 * Math.PI) / (seconds * 1.2);
	const stiffness = root * root;
	const ratio = Math.min(1, Math.max(0.05, 1 - (Number.isFinite(bounce) ? bounce : 0)));
	const damping = 2 * ratio * Math.sqrt(stiffness);
	return {
		stiffness: Math.min(1, stiffness / 3600),
		damping: Math.min(1, damping / 60),
		precision: 0.5
	};
}

/** Pointer samples kept for the release speed: the last 100ms of movement. */
export interface Sample {
	distance: number;
	time: number;
}

/** The speed toward the edge over the recent samples, in pixels per millisecond. */
export function releaseVelocity(samples: readonly Sample[], window = 100): number {
	if (samples.length < 2) return 0;
	const last = samples[samples.length - 1];
	let first = samples[0];
	for (const sample of samples) {
		if (last.time - sample.time <= window) {
			first = sample;
			break;
		}
	}
	if (first === last) first = samples[samples.length - 2];
	const elapsed = last.time - first.time;
	return elapsed > 0 ? (last.distance - first.distance) / elapsed : 0;
}
