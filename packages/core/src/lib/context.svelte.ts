import { getContext, setContext } from 'svelte';
import { resolveMotionPolicy } from './motion/policy.js';
import { rootMotionPreference, systemReduced } from './motion/root.svelte.js';
import type { KneadThemeContext } from './types.js';

// Only the context key and immutable defaults are shared between requests. With no provider, the
// motion policy comes from the document root, capped by the system query (AD-14).
const themeKey = Symbol('Knead UI theme');
const defaults: KneadThemeContext = Object.freeze({
	host: 'standalone',
	brand: 'linen',
	mode: 'system',
	hostColorMode: undefined,
	resolvedMode: 'light',
	density: 'comfortable',
	character: 'tactile',
	get motion() {
		return rootMotionPreference();
	},
	get resolvedMotion() {
		return resolveMotionPolicy(rootMotionPreference(), 'full', systemReduced());
	},
	hues: Object.freeze({})
});

export function useKneadTheme(): KneadThemeContext {
	return getContext<KneadThemeContext | undefined>(themeKey) ?? defaults;
}

export function setKneadTheme(theme: KneadThemeContext): KneadThemeContext {
	return setContext(themeKey, theme);
}
