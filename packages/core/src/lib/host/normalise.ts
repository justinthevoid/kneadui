// The host port's rules, as pure functions: what counts as a usable size, mode, inset or locale,
// the closed capability list, the view-state patch merge and which context keys changed. No
// Svelte, no DOM, so they are tested on their own (tests/host-port.test.ts).
import type { ColorMode } from '../types.js';
import { isSafeColor } from '../internal/hues.js';
import type {
	KneadDisplayMode,
	KneadHostCapability,
	KneadHostChangeKey,
	KneadHostColor,
	KneadHostColors,
	KneadHostSize,
	KneadViewState
} from './port.js';

/** Every capability a host may offer, as a record so the type and the list can't drift. */
const capabilityRecord: Record<KneadHostCapability, true> = {
	callTool: true,
	sendMessage: true,
	draftMessage: true,
	openLink: true,
	requestDisplayMode: true,
	updateModelContext: true,
	downloadFile: true,
	reportSize: true,
	viewState: true,
	floatingPanels: true,
	haptics: true,
	back: true,
	holdSwipes: true
};

/** The closed capability list (AD-5): nothing outside it is ever offered. */
export const kneadHostCapabilities: readonly KneadHostCapability[] = Object.freeze(
	Object.keys(capabilityRecord) as KneadHostCapability[]
);

/** Whether a name is in the closed capability list. */
export function isKneadHostCapability(name: unknown): name is KneadHostCapability {
	return typeof name === 'string' && Object.hasOwn(capabilityRecord, name);
}

/**
 * What the host offers: names in the closed list marked `true`, in the list's order. `available`
 * says whether the adapter can carry each one out (an action it doesn't implement isn't offered).
 */
export function offeredCapabilities(
	declared: Readonly<Partial<Record<string, unknown>>> | undefined,
	available: (capability: KneadHostCapability) => boolean = () => true
): readonly KneadHostCapability[] {
	if (!declared || typeof declared !== 'object') return [];
	return kneadHostCapabilities.filter(
		(name) => Object.hasOwn(declared, name) && declared[name] === true && available(name)
	);
}

const displayModes: readonly KneadDisplayMode[] = ['inline', 'fullscreen', 'pip'];

/** Whether a value is a display mode the port knows. */
export function isDisplayMode(value: unknown): value is KneadDisplayMode {
	return displayModes.includes(value as KneadDisplayMode);
}

/** CSS pixels: a finite number, 0 or more; anything else is `undefined`. */
export function pixelsOf(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** The current display mode; `inline` when the host gives none it knows. */
export function displayModeOf(value: unknown): KneadDisplayMode {
	return isDisplayMode(value) ? value : 'inline';
}

/**
 * The display modes offered: the known ones the host lists, once each, always including the
 * current one (first, when the host left it out); just the current one when it lists none.
 */
export function displayModesOf(
	value: unknown,
	current: KneadDisplayMode
): readonly KneadDisplayMode[] {
	const listed = Array.isArray(value) ? [...new Set(value.filter(isDisplayMode))] : [];
	return listed.includes(current) ? listed : [current, ...listed];
}

/**
 * One container dimension: the host's `exact` or `max` when usable, else the measured size, else
 * (on the server, nothing measured) `undefined`.
 */
export function sizeOf(reported: unknown, measured: number | undefined): KneadHostSize | undefined {
	if (reported && typeof reported === 'object') {
		const { kind, px } = reported as { kind?: unknown; px?: unknown };
		const pixels = pixelsOf(px);
		if ((kind === 'exact' || kind === 'max') && pixels !== undefined) return { kind, px: pixels };
	}
	const pixels = pixelsOf(measured);
	return pixels === undefined ? undefined : { kind: 'measured', px: pixels };
}

/** The bottom inset: usable pixels, else 0. */
export function bottomInsetOf(value: unknown): number {
	return pixelsOf(value) ?? 0;
}

/** A locale the platform accepts (canonicalised), else the fallback. */
export function localeOf(value: unknown, fallback: string): string {
	if (typeof value === 'string' && value.trim() !== '') {
		try {
			const [canonical] = Intl.getCanonicalLocales(value.trim());
			if (canonical) return canonical;
		} catch {
			// Not a locale: fall back.
		}
	}
	return fallback;
}

/** Whether a value is a plain object (view state, tool arguments). */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

/** A view state: the plain object reported, else empty. */
export function viewStateOf(value: unknown): KneadViewState {
	return isPlainObject(value) ? value : {};
}

/**
 * A patch merged over the current view state: given keys replace, `undefined` removes a key, keys
 * the patch leaves out are kept. Returns a new object; neither input changes.
 */
export function mergeViewState(
	current: KneadViewState | undefined,
	patch: Readonly<Record<string, unknown>>
): KneadViewState {
	const merged: Record<string, unknown> = { ...(current ?? {}) };
	for (const [key, value] of Object.entries(patch)) {
		if (value === undefined) delete merged[key];
		// Keep ordinary JSON keys (including __proto__) as own data fields.
		else
			Object.defineProperty(merged, key, {
				value,
				enumerable: true,
				writable: true,
				configurable: true
			});
	}
	return merged;
}

/** Structural equality for context values: primitives, arrays and plain objects. */
export function sameValue(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) && Array.isArray(b))
		return a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
	if (isPlainObject(a) && isPlainObject(b)) {
		const keys = Object.keys(a);
		return (
			keys.length === Object.keys(b).length &&
			keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
		);
	}
	return false;
}

/** The keys whose values differ between two snapshots, in the snapshot's order. */
export function changedKeys(
	previous: Readonly<Partial<Record<KneadHostChangeKey, unknown>>>,
	next: Readonly<Partial<Record<KneadHostChangeKey, unknown>>>
): KneadHostChangeKey[] {
	const keys = [
		...new Set([...Object.keys(next), ...Object.keys(previous)])
	] as KneadHostChangeKey[];
	return keys.filter((key) => !sameValue(previous[key], next[key]));
}

/** A thrown value's message, for a `failed` result. */
export function messageOf(error: unknown): string | undefined {
	if (error instanceof Error) return error.message;
	if (typeof error === 'string') return error;
	return undefined;
}

/** Every colour role a host may set, as a record so the type and the list can't drift. */
const colorRecord: Record<KneadHostColor, true> = {
	bg: true,
	surface: true,
	'surface-raised': true,
	'surface-muted': true,
	text: true,
	'text-muted': true,
	border: true,
	accent: true,
	'accent-hover': true,
	'on-accent': true,
	focus: true
};

/** The closed list of colour roles a host may set; the provider writes each as `--knead-host-*`. */
export const kneadHostColors: readonly KneadHostColor[] = Object.freeze(
	Object.keys(colorRecord) as KneadHostColor[]
);

/** The longest colour value the port takes, so a host can't hand it anything large. */
const longestColor = 200;

/** `light-dark(<light>, <dark>)`'s two arguments, split at its one top-level comma. */
function lightDarkOf(value: string): readonly [string, string] | undefined {
	const match = /^light-dark\((.*)\)$/is.exec(value);
	if (!match) return undefined;
	const inner = match[1];
	let depth = 0;
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === '(') depth++;
		else if (inner[i] === ')') depth--;
		else if (inner[i] === ',' && depth === 0)
			return [inner.slice(0, i).trim(), inner.slice(i + 1).trim()];
		if (depth < 0) return undefined;
	}
	return undefined;
}

/**
 * A host colour the port accepts: a plain colour (hex, a colour function with simple arguments or
 * a named colour) or `light-dark()` of two plain colours, at most 200 characters, trimmed. Anything
 * else (`var()`, `url()`, a declaration break, a number, `currentcolor`, a CSS-wide keyword, or,
 * where `CSS.supports` exists, a value the engine doesn't take as a colour) is `undefined`.
 */
export function hostColorOf(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	if (trimmed === '' || trimmed.length > longestColor) return undefined;
	const branches = lightDarkOf(trimmed);
	if (!(branches ? branches.every(isPlainColor) : isPlainColor(trimmed))) return undefined;
	const color = branches ? `light-dark(${branches[0]}, ${branches[1]})` : trimmed;
	// The shape check can't tell `banana` or `oklch(abc)` from a colour; where the engine can say,
	// it must take the whole value as a colour, or the set property would never fall back.
	const css = globalThis.CSS as { supports?: unknown } | undefined;
	if (typeof css?.supports === 'function' && !CSS.supports('color', color)) return undefined;
	return color;
}

/**
 * Keywords that pass the shape check but are no colour of the host's: `currentcolor` (the text
 * colour) and the CSS-wide keywords, which would leave the property set and stop its fallback.
 */
const notColors = new Set([
	'currentcolor',
	'inherit',
	'initial',
	'unset',
	'revert',
	'revert-layer'
]);

/** A plain colour by shape, and not one of the keywords above. */
function isPlainColor(value: string): boolean {
	return isSafeColor(value) && !notColors.has(value.trim().toLowerCase());
}

/** The host's colours: the known roles with usable values, in the list's order; frozen. */
export function colorsOf(value: unknown): KneadHostColors {
	const colors: Partial<Record<KneadHostColor, string>> = {};
	if (isPlainObject(value)) {
		for (const role of kneadHostColors) {
			const color = Object.hasOwn(value, role) ? hostColorOf(value[role]) : undefined;
			if (color !== undefined) colors[role] = color;
		}
	}
	return Object.freeze(colors);
}

/** One host colour in one colour mode: `light-dark()` resolved to its branch for that mode. */
export function hostColorForMode(value: unknown, mode: ColorMode): string | undefined {
	const color = hostColorOf(value);
	if (color === undefined) return undefined;
	const branches = lightDarkOf(color);
	return branches ? branches[mode === 'dark' ? 1 : 0] : color;
}

/**
 * Inline declarations for the host's colours in one colour mode: `--knead-host-<role>: <value>;`
 * for each usable role, joined by spaces; `''` when there are none.
 */
export function hostColorDeclarations(colors: unknown, mode: ColorMode): string {
	const checked = colorsOf(colors);
	return kneadHostColors
		.flatMap((role) => {
			const color = hostColorForMode(checked[role], mode);
			return color === undefined ? [] : [`--knead-host-${role}: ${color};`];
		})
		.join(' ');
}
