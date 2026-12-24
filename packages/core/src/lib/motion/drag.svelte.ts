// Drag to dismiss, for a panel docked to an edge (Drawer). The pointer is the input, so the panel
// follows the finger under every policy; what a release does follows the policy: `full` springs
// with the house spring, `reduced` fades out over 120ms or snaps back, `none` jumps to the end.
// An interrupted drag (pointercancel, a policy change) ends at a resting state, never half-way.
// Internal to core: Drawer reaches it, the package does not export it.
import { Spring, Tween } from 'svelte/motion';
import type { ResolvedMotion } from '../types.js';
import {
	dragOffset,
	dragTranslate,
	releaseDismisses,
	releaseMotion,
	releaseVelocity,
	springOptions,
	towardEdge,
	type DragSide,
	type Sample
} from './drag.js';
import { readMotionValues, reducedFade, track, type KneadMotion } from './motion.svelte.js';
import { elementCeiling } from './policy.js';

export interface DragOptions {
	/** The edge the panel is docked to. */
	side: () => DragSide;
	/** The element that moves. */
	panel: () => HTMLElement | null | undefined;
	/** Whether a drag may start now: the panel is open and dismissible. */
	enabled: () => boolean;
	/** Called once, when a release dismisses and the panel has reached its end. */
	ondismiss: () => void;
}

export interface KneadDrag {
	/** The panel's CSS `translate`, or `undefined` at rest. */
	readonly translate: string | undefined;
	/** The panel's opacity while reduced fades it out, or `undefined` at rest. */
	readonly opacity: number | undefined;
	/** A pointer is dragging the panel now. */
	readonly dragging: boolean;
	/** Handlers for the element a drag starts on (the handle and header). */
	readonly handlers: {
		onpointerdown: (event: PointerEvent) => void;
		onpointermove: (event: PointerEvent) => void;
		onpointerup: (event: PointerEvent) => void;
		onpointercancel: (event: PointerEvent) => void;
		onlostpointercapture: (event: PointerEvent) => void;
	};
	/** Back to rest at once (fully open), ending any drag or release. */
	reset(): void;
}

/** A press on one of these is the control's, never the start of a drag. */
const interactive = 'button, a[href], input, select, textarea, [role="button"], [contenteditable]';

/** Space kept past the edge when a dismissed panel springs out, so its shadow leaves too. */
const outMargin = 48;

/**
 * The drag for one panel. Call it during component initialisation, with the component's motion
 * handle: its runs join that handle's registry, so a policy change completes them at their end,
 * and they stop when the component unmounts.
 */
export function useDrag(motion: KneadMotion, options: DragOptions): KneadDrag {
	const offset = new Spring(0);
	const fade = new Tween(1);
	let phase = $state<'idle' | 'pressed' | 'dragging' | 'releasing'>('idle');
	let pointer: number | undefined;
	let grip: Element | null = null;
	let start = { x: 0, y: 0 };
	let threshold = 6;
	let samples: Sample[] = [];
	// The run registered with the motion handle while a drag or release is in progress.
	let untrack: (() => void) | undefined;
	let ending: (() => void) | undefined;

	function place(element: Element | null | undefined): ResolvedMotion {
		const ceiling = elementCeiling(element);
		if (motion.policy === 'none' || ceiling === 'none') return 'none';
		if (motion.policy === 'reduced' || ceiling === 'reduced') return 'reduced';
		return 'full';
	}

	function release() {
		if (grip && pointer !== undefined && grip.hasPointerCapture?.(pointer)) {
			grip.releasePointerCapture(pointer);
		}
		pointer = undefined;
		grip = null;
		samples = [];
	}

	function forget() {
		untrack?.();
		untrack = undefined;
		ending = undefined;
	}

	/** Registers the in-progress work, completed by `end` on a policy change or unmount. */
	function hold(end: () => void) {
		forget();
		ending = end;
		const run = {
			stop: () => finish(end),
			complete: () => finish(end)
		};
		untrack = track(motion, run, options.panel() ?? undefined);
	}

	function finish(end: () => void) {
		if (ending !== end) return;
		forget();
		end();
	}

	/** At rest, fully open: nothing inline is left on the panel. */
	function rest() {
		forget();
		release();
		phase = 'idle';
		void offset.set(0, { instant: true });
		void fade.set(1, { duration: 0 });
	}

	function dismissed() {
		forget();
		release();
		phase = 'idle';
		options.ondismiss();
	}

	function onpointerdown(event: PointerEvent) {
		if (phase !== 'idle' || !options.enabled()) return;
		if (event.button !== 0 || !event.isPrimary) return;
		if (event.target instanceof Element && event.target.closest(interactive)) return;
		pointer = event.pointerId;
		grip = event.currentTarget as Element;
		start = { x: event.clientX, y: event.clientY };
		threshold = Math.max(0, readMotionValues(options.panel()).dragThreshold);
		samples = [];
		phase = 'pressed';
		// Captured from the press, so a release or cancel outside the grip still reaches it.
		try {
			grip.setPointerCapture(event.pointerId);
		} catch {
			// A pointer that is no longer active can't be captured; the press goes on without it.
		}
	}

	function onpointermove(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		// No button down (a mouse or pen that missed its release): the press is over.
		if (event.buttons === 0) {
			if (phase === 'dragging' || phase === 'pressed') rest();
			return;
		}
		const dx = event.clientX - start.x;
		const dy = event.clientY - start.y;
		const distance = towardEdge(options.side(), dx, dy);
		if (phase === 'pressed') {
			if (Math.hypot(dx, dy) < threshold) return;
			// Moving away from the edge, or across it, is not a dismissing drag.
			if (distance < threshold) {
				release();
				phase = 'idle';
				return;
			}
			phase = 'dragging';
			// A policy change mid-drag ends the drag back open.
			hold(rest);
		}
		if (phase !== 'dragging') return;
		event.preventDefault();
		const moved = dragOffset(distance - threshold);
		samples.push({ distance: moved, time: event.timeStamp });
		if (samples.length > 20) samples.splice(0, samples.length - 20);
		// The finger is the input: the panel follows it under every policy.
		void offset.set(moved, { instant: true });
	}

	function onpointerup(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		if (phase !== 'dragging') {
			release();
			phase = 'idle';
			return;
		}
		// The release itself is the last sample, so a pause before letting go is no fling.
		samples.push({ distance: offset.current, time: event.timeStamp });
		const panel = options.panel();
		const side = options.side();
		const size = panel ? (side === 'bottom' ? panel.offsetHeight : panel.offsetWidth) : 0;
		const dismiss = releaseDismisses({
			offset: offset.current,
			size,
			velocity: releaseVelocity(samples),
			threshold
		});
		release();
		const how = releaseMotion(place(panel), dismiss);
		if (how === 'jump-out') return dismissed();
		if (how === 'snap-back') return rest();
		phase = 'releasing';
		if (how === 'fade-out') {
			// Reduced: the panel stays where the finger left it and fades out.
			hold(dismissed);
			void fade
				.set(0, { duration: reducedFade, easing: (t) => t })
				.then(() => finish(dismissed), noop);
			return;
		}
		const values = readMotionValues(panel);
		const spring = springOptions(values.springDuration, values.springBounce);
		offset.stiffness = spring.stiffness;
		offset.damping = spring.damping;
		offset.precision = spring.precision;
		if (how === 'spring-back') {
			hold(rest);
			void offset.set(0).then(() => finish(rest), noop);
			return;
		}
		// Out past the edge, then closed: the close happens once the panel is out of sight, not
		// when the spring has finished settling.
		const out = size + outMargin;
		hold(dismissed);
		void offset.set(out).then(() => finish(dismissed), noop);
		const watch = () => {
			if (ending !== dismissed) return;
			if (offset.current >= size) return finish(dismissed);
			requestAnimationFrame(watch);
		};
		requestAnimationFrame(watch);
	}

	function interrupted(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		// Cancelled by the system, or capture lost: back open at once.
		if (phase === 'dragging' || phase === 'pressed') rest();
	}

	$effect(() => () => {
		// Unmounting ends everything where it is; nothing keeps ticking.
		forget();
		release();
		void offset.set(offset.current, { instant: true });
	});

	return {
		get translate() {
			return dragTranslate(options.side(), offset.current);
		},
		get opacity() {
			return fade.current < 1 ? fade.current : undefined;
		},
		get dragging() {
			return phase === 'dragging';
		},
		handlers: {
			onpointerdown,
			onpointermove,
			onpointerup,
			onpointercancel: interrupted,
			onlostpointercapture: interrupted
		},
		reset: rest
	};
}

function noop() {}
