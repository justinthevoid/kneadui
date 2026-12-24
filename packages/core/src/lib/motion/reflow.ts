// Takes a board's slots from where and how big they show to their new places and sizes when its
// layout changes. It is the only thing that animates a slot, so a change that is interrupted starts
// again from what shows. Internal to core: the package does not export it.
import { allowedFor, whenEnded, type KneadMotion, type MotionRun } from './motion.svelte.js';

interface Place {
	/** Where the slot shows, relative to the board, mid-slide included. */
	x: number;
	y: number;
	/** Where it rests. */
	left: number;
	top: number;
	/** How big it shows. */
	width: number;
	height: number;
	old?: OldContent;
}

/** A copy of a slot's content before the change, to fade out over the new one. */
interface OldContent {
	copy: HTMLElement;
	left: number;
	top: number;
	width: number;
	height: number;
}

export interface ReflowCapture {
	/** A slot that something else is moving; it jumps. */
	apart?: (slot: HTMLElement) => boolean;
	/** What cross-fades when a slot changes size. The same element has to stay across the change. */
	content?: (slot: HTMLElement) => HTMLElement | undefined;
}

export interface Reflow {
	/** Notes how every slot shows. Call it before the DOM changes; later calls wait for `play`. */
	capture(board: HTMLElement, slots: readonly HTMLElement[], options?: ReflowCapture): void;
	/** Slides and resizes every slot that changed since `capture`, and fades in the new ones. */
	play(slots: readonly HTMLElement[]): void;
	/**
	 * Slides one slot in from a point on the screen, where a dragged copy was let go. Only full
	 * motion plays it. Calls `ended` when nothing is left to show.
	 */
	land(slot: HTMLElement, from: { x: number; y: number }, ended: () => void): void;
	/** Ends a slot's slide at its place. */
	settle(slot: HTMLElement): void;
	/** Drops what `capture` noted. */
	forget(): void;
}

export function createReflow(motion: KneadMotion): Reflow {
	const running = new Map<HTMLElement, MotionRun>();
	/** The slots whose size is animating, so what they measure isn't where they rest. */
	const resizing = new Set<HTMLElement>();
	let before:
		| {
				places: Map<HTMLElement, Place>;
				known: ReadonlySet<HTMLElement>;
				content: ReflowCapture['content'];
		  }
		| undefined;

	function start(slot: HTMLElement, from: Keyframe, to: Keyframe): MotionRun | undefined {
		const values = motion.values(slot);
		// Reduced keeps only the opacity, so it is there only for reduced.
		const frames: Keyframe[] = allowedFor(motion, slot)
			? [from, to]
			: [{ opacity: 0 }, { opacity: 1 }];
		const run = motion.play(slot, frames, {
			duration: values.springDuration,
			easing: values.springCss
		});
		if (!run) return;
		running.set(slot, run);
		return run;
	}

	function ending(slot: HTMLElement, run: MotionRun, ended?: () => void) {
		whenEnded(run, () => {
			if (running.get(slot) === run) {
				running.delete(slot);
				resizing.delete(slot);
			}
			ended?.();
		});
	}

	const translate = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });

	/**
	 * One change of place and size. The end margins make up for the size in between, so a slot in a
	 * grid never moves its neighbours: each of those has a slide of its own.
	 */
	function change(slot: HTMLElement, place: Place, rest: Place): MotionRun | undefined {
		const rtl = slot.ownerDocument.defaultView?.getComputedStyle(slot).direction === 'rtl';
		// A slot grows from its start edge, which is the right one in right-to-left text.
		const x = place.x - rest.left + (rtl ? place.width - rest.width : 0);
		const y = place.y - rest.top;
		if (!differs(place, rest)) return start(slot, translate(x, y), { transform: 'none' });
		const end = rtl ? 'marginLeft' : 'marginRight';
		const run = start(
			slot,
			{
				...translate(x, y),
				width: `${place.width}px`,
				height: `${place.height}px`,
				[end]: `${rest.width - place.width}px`,
				marginBottom: `${rest.height - place.height}px`
			},
			{
				transform: 'none',
				width: `${rest.width}px`,
				height: `${rest.height}px`,
				[end]: '0px',
				marginBottom: '0px'
			}
		);
		if (run && allowedFor(motion, slot)) resizing.add(slot);
		return run;
	}

	const differs = (a: Place, b: Place) =>
		Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5;

	/** The old content fades out over the new, which fades in. Full motion only. */
	function crossFade(content: HTMLElement, old: OldContent) {
		const { copy } = old;
		copy.removeAttribute('data-board-content');
		copy.setAttribute('aria-hidden', 'true');
		copy.inert = true;
		for (const named of copy.querySelectorAll('[id]')) named.removeAttribute('id');
		Object.assign(copy.style, {
			position: 'absolute',
			left: `${old.left}px`,
			top: `${old.top}px`,
			width: `${old.width}px`,
			height: `${old.height}px`,
			pointerEvents: 'none',
			// What it rests at once its fade is over, for the moment before it is taken away.
			opacity: '0'
		});
		content.after(copy);
		const { springDuration: duration, ease: easing } = motion.values(content);
		const out = motion.play(copy, [{ opacity: 1 }, { opacity: 0 }], { duration, easing });
		if (!out) return copy.remove();
		whenEnded(out, () => copy.remove());
		motion.play(content, [{ opacity: 0 }, { opacity: 1 }], { duration, easing });
	}

	function measure(board: DOMRect, slot: HTMLElement): Place {
		const box = slot.getBoundingClientRect();
		return {
			x: box.x - board.x,
			y: box.y - board.y,
			left: slot.offsetLeft,
			top: slot.offsetTop,
			width: box.width,
			height: box.height
		};
	}

	function copyOf(content: HTMLElement | undefined): OldContent | undefined {
		if (!content) return;
		return {
			copy: content.cloneNode(true) as HTMLElement,
			left: content.offsetLeft,
			top: content.offsetTop,
			width: content.offsetWidth,
			height: content.offsetHeight
		};
	}

	return {
		capture(board, slots, { apart, content } = {}) {
			if (before) return;
			const base = board.getBoundingClientRect();
			const places = new Map<HTMLElement, Place>();
			for (const slot of slots) {
				if (apart?.(slot)) continue;
				const place = measure(base, slot);
				if (content && allowedFor(motion, slot)) place.old = copyOf(content(slot));
				places.set(slot, place);
			}
			before = { places, known: new Set(slots), content };
		},
		play(slots) {
			const noted = before;
			before = undefined;
			if (!noted) return;
			const changing = [...noted.places].filter(([slot]) => slot.isConnected);
			// Only without its running animation does a slot measure the size it is going to.
			const interrupted = new Set(changing.map(([slot]) => slot).filter((s) => resizing.has(s)));
			for (const slot of interrupted) running.get(slot)?.stop();
			// Every place is read before anything starts, so no slot's start moves another's reading.
			const origin = new DOMRect();
			const rests = changing.map(([slot, place]) => [slot, place, measure(origin, slot)] as const);
			for (const [slot, place, rest] of rests) {
				const resized = differs(place, rest);
				const moved = rest.left !== place.left || rest.top !== place.top;
				if (!resized && !moved && !interrupted.has(slot)) continue;
				const run = change(slot, place, rest);
				if (!run) continue;
				ending(slot, run);
				const content = noted.content?.(slot);
				if (resized && content && place.old && allowedFor(motion, slot))
					crossFade(content, place.old);
			}
			for (const slot of slots) {
				if (noted.known.has(slot)) continue;
				const { medium, ease } = motion.values(slot);
				motion.play(slot, [{ opacity: 0 }, { opacity: 1 }], { duration: medium, easing: ease });
			}
		},
		land(slot, from, ended) {
			const rest = slot.getBoundingClientRect();
			const run = allowedFor(motion, slot)
				? start(slot, translate(from.x - rest.x, from.y - rest.y), { transform: 'none' })
				: undefined;
			if (run) ending(slot, run, ended);
			else ended();
		},
		settle(slot) {
			running.get(slot)?.complete();
		},
		forget() {
			before = undefined;
		}
	};
}
