// @kneadui/core/motion/animate: Motion's `animate`, under a Knead motion policy.
import {
	animate as motionAnimate,
	type AnimationOptions,
	type DOMKeyframesDefinition
} from 'motion';
import {
	allowedFor,
	reducedFade,
	track,
	type KneadMotion,
	type MotionRun
} from './motion.svelte.js';
import { elementCeiling } from './policy.js';

type WithoutCompletion<T> = T extends unknown ? Omit<T, 'onComplete' | 'onUpdate'> : never;

/** Motion's element animation options, without `onComplete` or `onUpdate`. */
export type MotionAnimateOptions = WithoutCompletion<AnimationOptions>;

/** Callbacks that could stand in for a finish signal, dropped wherever Motion would read them. */
const callbacks = ['onComplete', 'onUpdate'] as const;

function isPlain(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object') return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

function carriesCallbacks(value: Record<string, unknown>): boolean {
	return callbacks.some((key) => key in value);
}

/** A shallow copy without the callbacks. */
function withoutCallbacks(value: Record<string, unknown>): Record<string, unknown> {
	const copy = { ...value };
	for (const key of callbacks) delete copy[key];
	return copy;
}

/**
 * The options without `onComplete` or `onUpdate`, at the top level and in every nested
 * plain-object transition (`default` and per-value keys), which Motion reads per value.
 */
function stripCallbacks(options: MotionAnimateOptions): Record<string, unknown> {
	const stripped = withoutCallbacks(options as Record<string, unknown>);
	for (const [key, value] of Object.entries(stripped)) {
		if (isPlain(value) && carriesCallbacks(value)) stripped[key] = withoutCallbacks(value);
	}
	return stripped;
}

/** A Motion run's hold on the values it animates on one element. */
interface Owner {
	readonly keys: Set<string>;
	/** Removes the run from its motion instance's registry. */
	release(): void;
}

// The latest run of each animated value, per element. Motion stops a value's old animation when a
// newer `animate()` starts that value and never settles the old run, so a run that has passed
// every value on leaves the registry here. Bounded by one owner per value per element.
const owners = new WeakMap<Element, Map<string, Owner>>();

/** The value keys Motion animates for these keyframes. */
function keysOf(keyframes: DOMKeyframesDefinition): string[] {
	const values = keyframes as Record<string, unknown>;
	return Object.keys(values).filter(
		(key) => key !== 'transition' && key !== 'transitionEnd' && values[key] !== undefined
	);
}

/**
 * Makes `owner` (or nobody, for an instant run) the latest run of each key on `element`. An
 * older owner loses those keys, and one left with none is released.
 */
function claim(element: Element, keys: string[], owner?: Owner) {
	if (keys.length === 0) return;
	let latest = owners.get(element);
	if (!latest) {
		if (!owner) return;
		latest = new Map();
		owners.set(element, latest);
	}
	for (const key of keys) {
		const previous = latest.get(key);
		if (previous && previous !== owner) {
			previous.keys.delete(key);
			if (previous.keys.size === 0) previous.release();
		}
		if (owner) latest.set(key, owner);
		else latest.delete(key);
	}
	if (latest.size === 0) owners.delete(element);
}

/** Clears the keys `owner` still holds on `element`. */
function disown(element: Element, owner: Owner) {
	const latest = owners.get(element);
	if (latest) {
		for (const key of owner.keys) if (latest.get(key) === owner) latest.delete(key);
		if (latest.size === 0) owners.delete(element);
	}
	owner.keys.clear();
}

type Controls = ReturnType<typeof motionAnimate>;
type ValueAnimation = { readonly state: string; complete(): void };

/**
 * Completes the value animations a run still drives. Motion's own `complete()` also finishes one
 * a later run already stopped, and a stopped WAAPI value fills forwards, so its stale end would
 * show over the later value. A stopped animation reads `idle`; one stopped before its keyframes
 * resolved throws on reading, and is skipped too. Motion 14's controls are a timeline wrapping a
 * group of value animations; any other shape falls back to Motion's `complete()`.
 */
function finish(controls: Controls) {
	const shape = controls as unknown as {
		group?: { animations?: ValueAnimation[] };
		animations?: ValueAnimation[];
	};
	const parts = shape.group?.animations ?? shape.animations;
	if (!Array.isArray(parts)) {
		controls.complete();
		return;
	}
	for (const part of parts) {
		try {
			if (part.state !== 'idle') part.complete();
		} catch {
			// Nothing left to complete.
		}
	}
}

/**
 * Animates an element with Motion under `motion`'s policy. While motion is restricted, for the
 * instance or by the element's closest `[data-knead-theme][data-motion]`, the element jumps to
 * its target at once. Otherwise the run joins `motion`: a restrictive policy or unmount completes
 * it at its latest target. A later run on the same element is not stopped for it, since Motion
 * retargets overlapping properties from their current values; a run whose every value a later
 * run took over leaves `motion` at once. `onComplete` and `onUpdate` are dropped, at the top
 * level and per value. The result has `stop` and `complete` only; nothing resolves when the
 * animation ends.
 */
export function animate(
	motion: KneadMotion,
	element: Element,
	keyframes: DOMKeyframesDefinition,
	options: MotionAnimateOptions = {}
): MotionRun {
	const rest = stripCallbacks(options);
	const keys = keysOf(keyframes);
	if (!allowedFor(motion, element)) {
		const values = keyframes as Record<string, unknown>;
		const fades =
			motion.policy !== 'none' && elementCeiling(element) !== 'none' && 'opacity' in values;
		if (fades) {
			// Reduced: everything else changes at once, and the opacity fades over the fast duration.
			const { opacity, ...others } = values;
			if (Object.keys(others).length) {
				animate(motion, element, others as DOMKeyframesDefinition, options);
			}
			return run(
				motion,
				element,
				{ opacity } as DOMKeyframesDefinition,
				{
					duration: reducedFade / 1000,
					ease: 'linear',
					delay: 0,
					repeat: 0,
					type: 'tween'
				} as Record<string, unknown>
			);
		}
		const instant = motionAnimate(element, keyframes, {
			...rest,
			duration: 0,
			delay: 0,
			repeat: 0,
			type: 'tween'
		} as AnimationOptions);
		instant.complete();
		// The instant run took these values over from any older run.
		claim(element, keys);
		return Object.freeze({ stop() {}, complete() {} });
	}
	// Without a duration or type of its own, a run springs with the house spring (DESIGN.md).
	if (!('duration' in rest) && !('type' in rest)) {
		const values = motion.values(element);
		rest.type = 'spring';
		rest.visualDuration = values.springDuration / 1000;
		rest.bounce = values.springBounce;
	}
	return run(motion, element, keyframes, rest);
}

/** Starts a Motion run that joins `motion`'s registry and owns its keys on `element`. */
function run(
	motion: KneadMotion,
	element: Element,
	keyframes: DOMKeyframesDefinition,
	rest: Record<string, unknown>
): MotionRun {
	const keys = keysOf(keyframes);
	const controls = motionAnimate(element, keyframes, rest as AnimationOptions);
	let untrack = () => {};
	const owner: Owner = { keys: new Set(keys), release: () => untrack() };
	const end = () => {
		untrack();
		disown(element, owner);
	};
	const started: MotionRun = Object.freeze({
		stop() {
			end();
			controls.stop();
		},
		complete() {
			end();
			finish(controls);
		}
	});
	claim(element, keys, owner);
	untrack = track(motion, started, element);
	controls.finished.then(end, end);
	return started;
}

export type { DOMKeyframesDefinition } from 'motion';
