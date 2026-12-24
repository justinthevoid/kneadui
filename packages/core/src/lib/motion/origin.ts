// The move between a floating surface and the element that opened it (Dialog). It is the only
// thing that animates the surface and its scrim, so a move that is interrupted hands its current
// place to the next one and two never compete. Internal to core: the package does not export it.
import { allowedFor, whenEnded, type KneadMotion, type MotionRun } from './motion.svelte.js';

export interface OriginParts {
	/** The element that moves. */
	surface: HTMLElement;
	/** The surface's still container, the same size: its box is where the surface rests. */
	frame: HTMLElement;
	/** Fades with the surface and never moves. */
	veil: HTMLElement;
}

export interface OriginMove {
	/**
	 * Opens the surface: on the house spring from `origin`, or with `entrance` when there is no
	 * origin to grow from. A surface still returning to the same origin turns back where it is.
	 */
	enter(parts: OriginParts, origin: HTMLElement | null | undefined, entrance: string): void;
	/**
	 * Returns the surface to `origin` from wherever it is, and calls `ended` once nothing is left
	 * to show: at the end, at once if nothing may play, or when the move is cut short.
	 */
	leave(parts: OriginParts, origin: HTMLElement, ended: () => void): void;
	/** Drops any move, leaving the CSS resting state. */
	stop(): void;
}

/** Where an origin is, or `undefined` when it has gone or can't be seen. */
export function originBox(origin: HTMLElement | null | undefined): DOMRect | undefined {
	if (!origin?.isConnected) return;
	if (
		typeof origin.checkVisibility === 'function' &&
		!origin.checkVisibility({ visibilityProperty: true, opacityProperty: true })
	)
		return;
	const box = origin.getBoundingClientRect();
	return box.width > 0 && box.height > 0 ? box : undefined;
}

/** The transform, about the centre, that lays the frame's box over `box`. */
function over(frame: HTMLElement, box: DOMRect): string {
	const rest = frame.getBoundingClientRect();
	const x = box.x + box.width / 2 - (rest.x + rest.width / 2);
	const y = box.y + box.height / 2 - (rest.y + rest.height / 2);
	const width = box.width / (rest.width || box.width);
	const height = box.height / (rest.height || box.height);
	return `translate(${x}px, ${y}px) scale(${width}, ${height})`;
}

/** What an element shows this instant, mid-move included. */
function pose(element: HTMLElement): { transform: string; opacity: string } {
	const { transform, opacity } = getComputedStyle(element);
	return { transform, opacity };
}

/** One surface's moves, played through the component's own motion handle. */
export function createOriginMove(motion: KneadMotion): OriginMove {
	const running = new Map<HTMLElement, MotionRun>();
	let returningTo: HTMLElement | undefined;

	/**
	 * Whether a move of ours shows on the element this instant. A run past its end can wait a frame
	 * for its finish event, and by then the element already shows its CSS resting state.
	 */
	const moving = (element: HTMLElement) =>
		running.has(element) && element.getAnimations().length > 0;

	function play(
		element: HTMLElement,
		keyframes: Keyframe[],
		duration: number,
		easing: string,
		ended?: () => void
	) {
		const previous = running.get(element);
		const run = motion.play(element, keyframes, { duration, easing });
		if (!run) {
			// Nothing may play now, so an older move must not carry on either.
			previous?.stop();
			ended?.();
			return;
		}
		running.set(element, run);
		whenEnded(run, () => {
			if (running.get(element) === run) running.delete(element);
			ended?.();
		});
	}

	return {
		enter({ surface, frame, veil }, origin, entrance) {
			const values = motion.values(surface);
			const turning = moving(surface) && returningTo !== undefined && returningTo === origin;
			const box = turning ? undefined : originBox(origin);
			const from = turning
				? pose(surface)
				: { transform: box ? over(frame, box) : entrance, opacity: 0 };
			const veiled = moving(veil) ? pose(veil).opacity : 0;
			returningTo = undefined;
			const grows = turning || box !== undefined;
			const frames: Keyframe[] = [from, { transform: 'none', opacity: 1 }];
			// Solid early in the move. Reduced keeps only the fade, over the whole of its duration.
			if (grows && allowedFor(motion, surface)) frames.splice(1, 0, { opacity: 1, offset: 0.4 });
			play(
				surface,
				frames,
				grows ? values.springDuration : values.medium,
				grows ? values.springCss : values.ease
			);
			play(veil, [{ opacity: veiled }, { opacity: 1 }], values.medium, values.ease);
		},
		leave({ surface, frame, veil }, origin, ended) {
			// Already on its way there.
			if (returningTo === origin && moving(surface)) return;
			const values = motion.values(surface);
			const box = originBox(origin);
			if (!box) {
				ended();
				return;
			}
			const from = moving(surface) ? pose(surface) : { transform: 'none', opacity: 1 };
			const veiled = moving(veil) ? pose(veil).opacity : 1;
			returningTo = origin;
			const frames: Keyframe[] = [from, { transform: over(frame, box), opacity: 0 }];
			// Fades as it arrives, not as it sets off.
			if (allowedFor(motion, surface)) frames.splice(1, 0, { opacity: from.opacity, offset: 0.5 });
			play(veil, [{ opacity: veiled }, { opacity: 0 }], values.medium, values.ease);
			play(surface, frames, values.medium, values.ease, ended);
		},
		stop() {
			for (const run of [...running.values()]) run.stop();
		}
	};
}
