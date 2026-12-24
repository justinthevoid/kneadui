// Project hue names become part of a custom property name, so they are limited to a safe identifier.
const hueName = /^[a-z][a-z0-9-]*$/;
// Only plain colours are accepted: hex, a colour function with simple arguments, or a named colour.
// Function arguments allow no quotes or nested parentheses, so every accepted value is balanced.
const safeColor = [
	/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i,
	/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([a-z0-9.%+\-,/\s]*\)$/i,
	/^[a-z]+$/i
];

export type HueValue = string | { light: string; dark: string };
export type HueMap = Readonly<Record<string, HueValue | undefined>>;

export function isHueName(name: string): boolean {
	return hueName.test(name);
}

export function isSafeColor(value: string): boolean {
	const trimmed = value.trim();
	return safeColor.some((pattern) => pattern.test(trimmed));
}

/** The colour a hue entry uses in one color mode, or undefined when it is missing or unsafe. */
export function hueForMode(value: HueValue | undefined, mode: 'light' | 'dark') {
	const color = typeof value === 'string' ? value : value?.[mode];
	return typeof color === 'string' && isSafeColor(color) ? color.trim() : undefined;
}

/** Inline declarations for a hue map in one color mode. Unsafe names or values are skipped. */
export function hueDeclarations(hues: HueMap | undefined, mode: 'light' | 'dark' = 'light') {
	if (!hues) return '';
	const declarations: string[] = [];
	for (const [name, value] of Object.entries(hues)) {
		const color = isHueName(name) ? hueForMode(value, mode) : undefined;
		if (color) declarations.push(`--knead-hue-${name}: ${color};`);
	}
	return declarations.join(' ');
}
