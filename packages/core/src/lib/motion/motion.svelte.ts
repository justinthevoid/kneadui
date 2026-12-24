import { useKneadTheme } from '../context.svelte.js';
import type { ResolvedMotion } from '../types.js';
import { elementCeiling, parseTime } from './policy.js';
import { observeElementCeiling, tightens } from './ceiling.js';

/**
 * Work the motion module started. There is no promise, `then`, `finished` or completion
 * callback: a finished animation never means an operation succeeded, so receipts stay the only
 * success signal.
 */
export interface MotionRun {
	/** Ends the run where it is. A WAAPI run (no forward fill) shows the CSS resting state. */
	stop(): void;
	/** Ends the run at its target. */
	complete(): void;
}

/** Timing for `play`. Unset values come from the element's computed `animation-*` styles. */
export interface MotionTiming {
	/** Milliseconds. Defaults to the element's computed `animation-duration`. */
	duration?: number;
	/** Defaults to the element's computed `animation-timing-function`. */
	easing?: string;
	/** Milliseconds. */
	delay?: number;
}

/** Any `svelte/transition` or `svelte/animate` function. */
export type MotionTransitionFunction = (node: Element, ...rest: any[]) => any;

/** DESIGN.md's motion values, in milliseconds, plain numbers and CSS strings. */
export interface MotionValues {
	fast: number;
	medium: number;
	slow: number;
	stagger: number;
	/** The CSS ease for everything that doesn't spring. */
	ease: string;
	/** Motion's spring: `visualDuration` in seconds is `springDuration / 1000`. */
	springDuration: number;
	springBounce: number;
	/** A CSS curve that stands in for the spring. */
	springCss: string;
	liftDuration: number;
	liftScale: number;
	jiggleSwing: number;
	/** Degrees. */
	jiggleAngle: number;
	longPress: number;
	/** Pixels. */
	dragThreshold: number;
	reflowDwell: number;
}

/**
 * Reduced's fade, in milliseconds (DESIGN.md: fast, "the whole of reduced"). Fixed, as
 * structure.css's reduced rule is, so no token override in a subtree can lengthen it.
 */
export const reducedFade = 120;

/** DESIGN.md's values, for a token a theme leaves out. */
export const houseMotion: Readonly<MotionValues> = Object.freeze({
	fast: 120,
	medium: 240,
	slow: 420,
	stagger: 40,
	ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
	springDuration: 420,
	springBounce: 0.12,
	springCss: 'cubic-bezier(0.2, 0.9, 0.3, 1.06)',
	liftDuration: 160,
	liftScale: 1.04,
	jiggleSwing: 300,
	jiggleAngle: 0.32,
	longPress: 500,
	dragThreshold: 6,
	reflowDwell: 110
});

/** Reads the house motion values from an element's computed `--knead-*` tokens. */
export function readMotionValues(element?: Element | null): MotionValues {
	const target = element ?? (typeof document === 'object' ? document.documentElement : null);
	const styles = target?.ownerDocument?.defaultView?.getComputedStyle(target);
	const raw = (name: string) => styles?.getPropertyValue(`--knead-${name}`).trim() ?? '';
	const time = (name: string, fallback: number) => parseTime(raw(name)) ?? fallback;
	const number = (name: string, fallback: number) => {
		const value = parseFloat(raw(name));
		return Number.isFinite(value) ? value : fallback;
	};
	const text = (name: string, fallback: string) => raw(name) || fallback;
	return {
		fast: time('duration-fast', houseMotion.fast),
		medium: time('duration-medium', houseMotion.medium),
		slow: time('duration-slow', houseMotion.slow),
		stagger: time('stagger', houseMotion.stagger),
		ease: text('ease', houseMotion.ease),
		springDuration: time('spring-duration', houseMotion.springDuration),
		springBounce: number('spring-bounce', houseMotion.springBounce),
		springCss: text('spring-css', houseMotion.springCss),
		liftDuration: time('lift-duration', houseMotion.liftDuration),
		liftScale: number('lift-scale', houseMotion.liftScale),
		jiggleSwing: time('jiggle-swing', houseMotion.jiggleSwing),
		jiggleAngle: number('jiggle-angle', houseMotion.jiggleAngle),
		longPress: time('long-press', houseMotion.longPress),
		dragThreshold: number('drag-threshold', houseMotion.dragThreshold),
		reflowDwell: time('reflow-dwell', houseMotion.reflowDwell)
	};
}

/** Keeps only the opacity of each keyframe, or nothing when no keyframe sets it. */
export function opacityOnly(
	keyframes: Keyframe[] | PropertyIndexedKeyframes
): Keyframe[] | PropertyIndexedKeyframes | undefined {
	if (Array.isArray(keyframes)) {
		if (!keyframes.some((frame) => 'opacity' in frame)) return undefined;
		return keyframes.map((frame) =>
			'opacity' in frame
				? { opacity: frame.opacity, offset: frame.offset }
				: { offset: frame.offset }
		);
	}
	return 'opacity' in keyframes ? { opacity: keyframes.opacity } : undefined;
}

/**
 * The ceiling-aware policy for an element: the instance's, tightened by the element's closest
 * `[data-knead-theme][data-motion]`.
 */
function placePolicy(policy: ResolvedMotion, element: Element): ResolvedMotion {
	const ceiling = elementCeiling(element);
	if (policy === 'none' || ceiling === 'none') return 'none';
	if (policy === 'reduced' || ceiling === 'reduced') return 'reduced';
	return 'full';
}

export interface KneadMotion {
	/** The resolved policy: the nearest ThemeProvider's, or the document root's capped by the system. */
	readonly policy: ResolvedMotion;
	/** `policy === 'full'`: everything may move. */
	readonly allowed: boolean;
	/**
	 * `policy === 'reduced'`: a part that would move fades instead, over the fast duration
	 * (120ms), or changes at once. Under `none` nothing animates.
	 */
	readonly fades: boolean;
	/**
	 * Gates a `svelte/transition` or `svelte/animate` function. While motion is restricted, for
	 * the instance or by the node's closest `[data-knead-theme][data-motion]`, it returns
	 * `{ duration: 0 }`, so the final state shows at once; otherwise it calls `fn`, and the node's
	 * animations settle when the policy turns restrictive. Svelte's own `introend` and `outroend`
	 * then fire at once: they are never a success signal.
	 */
	transition<F extends MotionTransitionFunction>(fn: F): F;
	/**
	 * The house motion values (DESIGN.md) as `element` (or the document root) computes them from
	 * the theme's `--knead-*` tokens, so reduced and none, which structure.css applies to the
	 * tokens, show here too. A missing token takes DESIGN.md's value.
	 */
	values(element?: Element): MotionValues;
	/**
	 * Edit mode's jiggle, the one loop the module offers: a rotation of ±`jiggleAngle` swinging
	 * every `jiggleSwing`, offset by `index` so neighbours don't swing together. It runs only under
	 * a full policy, never fills, and stops when the caller stops it (edit mode ends), the policy
	 * tightens or the component unmounts.
	 */
	jiggle(element: Element, index?: number): MotionRun | undefined;
	/**
	 * Plays a WAAPI run that never fills forwards, so the keyframes must end at the CSS resting
	 * state. With a delay it fills backwards (`fill: 'backwards'`), so the first keyframe shows
	 * during the delay; otherwise `fill: 'none'`. A new run on an element this instance already
	 * animates replaces the old one once the new one has started. Nothing runs
	 * (and the result is `undefined`) while motion is restricted (for the instance, or by the
	 * element's closest `[data-knead-theme][data-motion]`), the document is hidden, the duration
	 * is not above zero or the browser rejects the animation. A run never holds its content back:
	 * one that stops moving because the page gets no frames is completed shortly after its end.
	 */
	play(
		element: Element,
		keyframes: Keyframe[] | PropertyIndexedKeyframes,
		timing?: MotionTiming
	): MotionRun | undefined;
	/** Completes everything this instance started, at its latest target. */
	settle(): void;
}

interface Registry {
	adopt(run: MotionRun, element?: Element): () => void;
}

const registries = new WeakMap<KneadMotion, Registry>();

/**
 * Lets an engine adapter join a motion instance's registry: the run is completed at its latest
 * target when the policy turns restrictive or the instance unmounts. A run is not replaced per
 * element, because an engine such as Motion retargets overlapping properties itself; the adapter
 * removes a run once the engine has finished or replaced it. After unmount the run completes at
 * once. Returns a function that removes it. Internal; not exported from the package.
 */
export function track(motion: KneadMotion, run: MotionRun, element?: Element): () => void {
	return registries.get(motion)?.adopt(run, element) ?? (() => {});
}

const endings = new WeakMap<MotionRun, () => void>();

/**
 * Calls back once when a `play` run is over for any reason: finished, completed, stopped or
 * replaced. It lets core take away an element that was only waiting for its exit, and says
 * nothing about the outcome of an operation. Internal; not exported from the package.
 */
export function whenEnded(run: MotionRun, callback: () => void) {
	endings.set(run, callback);
}

/**
 * Whether `motion` may animate `element` now: its policy is `full` and the element's closest
 * `[data-knead-theme][data-motion]` does not restrict it. The DOM check keeps a separately
 * mounted root inside a restricting provider still, as structure.css does. Internal; not
 * exported from the package.
 */
export function allowedFor(motion: KneadMotion, element: Element): boolean {
	return motion.allowed && elementCeiling(element) === 'full';
}

function isCssAnimation(animation: Animation): boolean {
	return (
		(typeof CSSTransition === 'function' && animation instanceof CSSTransition) ||
		(typeof CSSAnimation === 'function' && animation instanceof CSSAnimation)
	);
}

/** How long after its own end a run may still be going, and how often it is looked at then. */
const overrun = 250;

/**
 * Calls `stuck` when a finite animation is past its end by the clock and no longer moving. The
 * animation timeline only advances with the browser's frames, so a page that gets none would
 * otherwise hold an entrance at its first keyframe, which can be transparent. One that still
 * advances (slowed in a browser's tools) is left to end by itself, and so is one held on purpose.
 */
function watchOverrun(view: Window, animation: Animation, length: number, stuck: () => void) {
	let seen: Animation['currentTime'] | undefined;
	let timer = view.setTimeout(look, length + overrun);
	function look() {
		if (animation.playState === 'paused' || animation.playbackRate === 0) return;
		if (animation.currentTime === seen) {
			stuck();
			return;
		}
		seen = animation.currentTime;
		timer = view.setTimeout(look, overrun);
	}
	return () => view.clearTimeout(timer);
}

/** Finishes a gated node's script animations; CSS ones follow structure.css's rules. */
function finishNode(node: Element) {
	if (typeof node.getAnimations !== 'function') return;
	for (const animation of node.getAnimations()) {
		if (isCssAnimation(animation)) continue;
		try {
			animation.finish();
		} catch {
			// An endless or paused-at-zero-rate run cannot finish; drop it instead.
			animation.cancel();
		}
	}
}

/**
 * The motion module's handle for one component. Call it during component initialisation. It
 * reads the policy from the nearest ThemeProvider, or else from the document root, and settles
 * everything it started when the policy turns restrictive or the component unmounts. Its
 * `play`, `transition` gate and `animate` also hold still for an element whose closest
 * `[data-knead-theme][data-motion]` restricts, including a change during the run;
 * `policy` and `allowed` read the context only.
 */
export function useMotion(): KneadMotion {
	const theme = useKneadTheme();
	const policy: ResolvedMotion = $derived(theme.resolvedMotion);
	const allowed = $derived(policy === 'full');
	const fades = $derived(policy === 'reduced');
	// WAAPI runs from play, one per element; engine runs from the adapters; gated transition nodes.
	const runs = new Map<Element, MotionRun>();
	const engineRuns = new Map<MotionRun, () => void>();
	const nodes = new Map<Element, () => void>();
	let disposed = false;

	// Observe the target, rather than settling the whole component on an unrelated ancestor change.
	function observeTightening(element: Element, complete: () => void, onDetach?: () => void) {
		const initial = placePolicy(policy, element);
		return observeElementCeiling(
			element,
			() => {
				if (tightens(initial, placePolicy(policy, element))) complete();
			},
			onDetach
		);
	}

	function adopt(run: MotionRun, element?: Element) {
		if (disposed) {
			run.complete();
			return () => {};
		}
		const complete = () => {
			release();
			run.complete();
		};
		const unobserve = element ? observeTightening(element, complete, complete) : () => {};
		const release = () => {
			unobserve();
			engineRuns.delete(run);
		};
		engineRuns.set(run, release);
		return release;
	}

	function forget(node: Element) {
		const release = nodes.get(node);
		nodes.delete(node);
		release?.();
	}

	function watch(node: Element) {
		for (const key of nodes.keys()) if (!key.isConnected) forget(key);
		if (nodes.has(node)) return;
		const ended = () => forget(node);
		const unobserve = observeTightening(
			node,
			() => {
				forget(node);
				finishNode(node);
				// A delayed Svelte transition may start its main animation on the next frame.
				// Finish that old run even if the restriction has since been lifted. A new
				// registered transition on this node remains independently owned.
				node.ownerDocument.defaultView?.requestAnimationFrame(() => {
					if (!nodes.has(node)) finishNode(node);
				});
			},
			ended
		);
		nodes.set(node, () => {
			unobserve();
			node.removeEventListener('introend', ended);
			node.removeEventListener('outroend', ended);
		});
		node.addEventListener('introend', ended, { once: true });
		node.addEventListener('outroend', ended, { once: true });
	}

	function finishNodes(list: Element[]) {
		for (const node of list) finishNode(node);
	}

	function settle() {
		const owned = [...runs.values(), ...engineRuns.keys()];
		runs.clear();
		for (const release of engineRuns.values()) release();
		for (const run of owned) run.complete();
		const gated = [...nodes.keys()];
		for (const node of gated) forget(node);
		if (gated.length === 0) return;
		finishNodes(gated);
		// Svelte starts a transition's main animation from its delay animation's finish event,
		// which fires on the next frame, so finish whatever that started too.
		if (typeof requestAnimationFrame === 'function') {
			requestAnimationFrame(() => finishNodes(gated));
		}
	}

	function dispose() {
		disposed = true;
		const played = [...runs.values()];
		const engines = [...engineRuns.keys()];
		runs.clear();
		for (const release of engineRuns.values()) release();
		// WAAPI runs never fill forwards, so stopping shows the CSS resting state. An engine run
		// leaves its value inline, and the element may outlive this component, so it ends at its
		// latest target, as on tightening.
		for (const run of played) run.stop();
		for (const run of engines) run.complete();
		// Finishing (not cancelling) lets Svelte run its own end steps, such as removing an outro.
		const gated = [...nodes.keys()];
		for (const node of gated) forget(node);
		finishNodes(gated);
	}

	function play(
		element: Element,
		keyframes: Keyframe[] | PropertyIndexedKeyframes,
		timing: MotionTiming = {}
	): MotionRun | undefined {
		if (disposed || policy === 'none' || typeof element.animate !== 'function') return;
		if (element.ownerDocument.hidden) return;
		const place = placePolicy(policy, element);
		if (place === 'none') return;
		if (place === 'reduced') {
			// Reduced: a part that moves fades instead, over the fast duration, or changes at once.
			const fade = opacityOnly(keyframes);
			if (!fade) return;
			return start(element, fade, {
				duration: reducedFade,
				easing: 'linear',
				delay: 0
			});
		}
		return start(element, keyframes, timing);
	}

	function start(
		element: Element,
		keyframes: Keyframe[] | PropertyIndexedKeyframes,
		timing: MotionTiming,
		iterations = 1,
		direction: PlaybackDirection = 'normal'
	): MotionRun | undefined {
		const styles =
			timing.duration === undefined || timing.easing === undefined
				? element.ownerDocument.defaultView?.getComputedStyle(element)
				: undefined;
		const duration = timing.duration ?? parseTime(styles?.animationDuration);
		if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return;
		const easing = timing.easing ?? (styles?.animationTimingFunction || 'ease');
		const delay = timing.delay ?? 0;
		let animation: Animation;
		try {
			animation = element.animate(keyframes, {
				duration,
				easing,
				delay,
				iterations,
				direction,
				fill: delay > 0 ? 'backwards' : 'none'
			});
		} catch {
			// An unsupported animation or invalid easing leaves the final state, and any run
			// already in flight, standing.
			return;
		}
		// The latest request wins, once it has started.
		const previous = runs.get(element);
		if (previous) {
			runs.delete(element);
			previous.stop();
		}
		let unobserve = () => {};
		let unwatch = () => {};
		const release = () => {
			unobserve();
			unwatch();
			animation.onfinish = null;
			animation.oncancel = null;
			if (runs.get(element) === run) runs.delete(element);
			const ended = endings.get(run);
			endings.delete(run);
			ended?.();
		};
		const run: MotionRun = Object.freeze({
			stop() {
				release();
				animation.cancel();
			},
			complete() {
				release();
				try {
					animation.finish();
				} catch {
					animation.cancel();
				}
			}
		});
		animation.onfinish = release;
		animation.oncancel = release;
		runs.set(element, run);
		// A detached target can outlive this component. Stop the WAAPI run (including
		// an endless jiggle) and release its subscription, just as on disposal.
		unobserve = observeTightening(
			element,
			() => run.complete(),
			() => run.stop()
		);
		const view = element.ownerDocument.defaultView;
		if (view && iterations === 1) {
			unwatch = watchOverrun(view, animation, Math.max(0, delay) + duration, () => run.complete());
		}
		return run;
	}

	function transition<F extends MotionTransitionFunction>(fn: F): F {
		const gated = (node: Element, ...rest: unknown[]) => {
			if (disposed) return { duration: 0 };
			const place = placePolicy(policy, node);
			if (place === 'none') return { duration: 0 };
			watch(node);
			if (place === 'reduced') {
				// Reduced: the part fades over the fast duration instead of moving.
				return {
					duration: reducedFade,
					css: (t: number) => `opacity: ${t}`
				};
			}
			return fn(node, ...rest);
		};
		return gated as F;
	}

	// Any tightening (full to reduced, reduced to none) ends what is running at its end state.
	$effect(() => {
		if (policy !== 'full') settle();
	});

	function jiggle(element: Element, index = 0): MotionRun | undefined {
		if (disposed || !allowed || element.ownerDocument.hidden) return;
		if (elementCeiling(element) !== 'full') return;
		const values = readMotionValues(element);
		if (!(values.jiggleSwing > 0) || !(values.jiggleAngle > 0)) return;
		// Each neighbour starts at its own point in the swing (a golden-ratio step), not in step.
		const offset = ((index * 0.618) % 1) * values.jiggleSwing * 2;
		return start(
			element,
			[{ rotate: `${-values.jiggleAngle}deg` }, { rotate: `${values.jiggleAngle}deg` }],
			{ duration: values.jiggleSwing, easing: 'ease-in-out', delay: -offset },
			Infinity,
			'alternate'
		);
	}
	$effect(() => dispose);

	const motion: KneadMotion = {
		get policy() {
			return policy;
		},
		get allowed() {
			return allowed;
		},
		get fades() {
			return fades;
		},
		transition,
		values: (element?: Element) => readMotionValues(element),
		jiggle,
		play,
		settle
	};
	registries.set(motion, { adopt });
	return motion;
}
