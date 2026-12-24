import { prefersReducedMotion } from 'svelte/motion';
import { createSubscriber } from 'svelte/reactivity';
import type { MotionPreference } from '../types.js';
import { rootPreference } from './policy.js';

// Holds only the observer's subscription; the preference itself is read from the DOM each time.
const subscribe = createSubscriber((update) => {
	const observer = new MutationObserver(update);
	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-motion', 'data-knead-theme']
	});
	return () => observer.disconnect();
});

/**
 * The motion preference `<html data-knead-theme data-motion="reduced|none">` asks for,
 * reactive to changes of either attribute. `system` on the server.
 */
export function rootMotionPreference(): MotionPreference {
	if (typeof document === 'undefined') return 'system';
	subscribe();
	return rootPreference(document.documentElement);
}

/** Whether the system asks for reduced motion, reactively. `false` on the server. */
export function systemReduced(): boolean {
	return prefersReducedMotion.current;
}
