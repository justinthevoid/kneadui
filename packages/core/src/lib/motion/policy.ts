import type { MotionPreference, ResolvedMotion } from '../types.js';

/**
 * Resolves a motion policy. Restrictions only tighten: the ceiling (a parent provider or the
 * document root) and the system query cap the preference, and nothing forces `full`.
 */
export function resolveMotionPolicy(
	preference: MotionPreference,
	ceiling: ResolvedMotion,
	systemReduced: boolean
): ResolvedMotion {
	if (preference === 'none' || ceiling === 'none') return 'none';
	if (preference === 'reduced' || ceiling === 'reduced' || systemReduced) return 'reduced';
	return 'full';
}

/**
 * The preference the document root asks for. `data-motion` counts only beside
 * `data-knead-theme`, the same marker structure.css matches, so CSS and JavaScript agree.
 */
export function rootPreference(element: Element | null): MotionPreference {
	if (!element?.hasAttribute('data-knead-theme')) return 'system';
	const value = element.getAttribute('data-motion');
	return value === 'reduced' || value === 'none' ? value : 'system';
}

/**
 * The first entry of a CSS time list, such as `"200ms"` or `"0.2s, 1s"`, in milliseconds.
 * Anything unparsable is `undefined`.
 */
export function parseTime(value: string | null | undefined): number | undefined {
	if (typeof value !== 'string') return undefined;
	const match = /^\s*(\d+(?:\.\d+)?|\.\d+)(ms|s)\s*(?:,|$)/i.exec(value);
	if (!match) return undefined;
	const time = Number(match[1]) * (match[2].toLowerCase() === 's' ? 1000 : 1);
	return Number.isFinite(time) ? time : undefined;
}

const marked = '[data-knead-theme][data-motion]';

/**
 * The ceiling the DOM puts on an element: the tightest `data-motion` among its
 * `[data-knead-theme][data-motion]` ancestors (itself included), the same marker structure.css
 * stills, which matches any such ancestor. `reduced` and `none` restrict; anything else, or no
 * such ancestor, is `full`. It caps a separately mounted root that has no provider context but
 * sits inside a restricting provider's element.
 */
export function elementCeiling(element: Element | null | undefined): ResolvedMotion {
	let ceiling: ResolvedMotion = 'full';
	let holder = typeof element?.closest === 'function' ? element.closest(marked) : null;
	while (holder) {
		const value = holder.getAttribute('data-motion');
		if (value === 'none') return 'none';
		if (value === 'reduced') ceiling = 'reduced';
		holder = holder.parentElement?.closest(marked) ?? null;
	}
	return ceiling;
}
