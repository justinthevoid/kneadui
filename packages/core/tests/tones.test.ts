import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hueDeclarations, hueForMode, isHueName, isSafeColor } from '../src/lib/internal/hues.ts';

// The house values live in @kneadui/theme-knead; the host colour mapping is core's host layer.
const theme = readFileSync(new URL('../../theme-knead/theme.css', import.meta.url), 'utf8');
const structure = readFileSync(new URL('../src/lib/styles/structure.css', import.meta.url), 'utf8');
const tones = ['neutral', 'info', 'success', 'warning', 'danger', 'stale'];
const hues = ['clay', 'rose', 'teal', 'violet', 'moss'];

// Reads the custom properties declared directly in one exact selector's block.
function block(selector: string, css = theme): Record<string, string> {
	const start = css.indexOf(`\t${selector} {\n`);
	assert.notEqual(start, -1, `missing ${selector}`);
	const body = css.slice(start, css.indexOf('\n\t}', start));
	const values: Record<string, string> = {};
	for (const match of body.matchAll(/(--knead-[a-z0-9-]+):\s*([^;]+);/g))
		values[match[1]] = match[2].replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
	return values;
}

const base = block('[data-knead-theme]');
const dark = block("[data-knead-theme][data-mode='dark']");
const iris = block("[data-knead-theme][data-brand='iris']");
const irisDark = block("[data-knead-theme][data-brand='iris'][data-mode='dark']");
const hostSelector = "[data-knead-theme]:is([data-host='chatgpt'], [data-host-colors])";
const host = block(hostSelector, structure);
const hostDark = block(`${hostSelector}[data-mode='dark']`, structure);
const themes = {
	'linen light': { ...base },
	'linen dark': { ...base, ...dark },
	'iris light': { ...base, ...iris },
	'iris dark': { ...base, ...dark, ...iris, ...irisDark },
	// The host mapping's neutral fallbacks and derived surfaces, layered above the theme; a real
	// host sets its own colours through --knead-host-*.
	'host light': { ...base, ...host },
	'host dark': { ...base, ...dark, ...host, ...hostDark }
};

/** A function's arguments, split at its top-level commas. */
function args(inner: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === '(') depth++;
		else if (inner[i] === ')') depth--;
		else if (inner[i] === ',' && depth === 0) {
			parts.push(inner.slice(from, i).trim());
			from = i + 1;
		}
	}
	return [...parts, inner.slice(from).trim()];
}

/** A colour's red, green, blue and alpha, 0-255, from #rrggbb or #rrggbbaa (or `transparent`). */
function channels(color: string): number[] {
	if (color === 'transparent') return [0, 0, 0, 0];
	assert.match(color, /^#([0-9a-f]{6}|[0-9a-f]{8})$/i, `${color} is a hex colour`);
	return [1, 3, 5, 7].map((i) =>
		i === 7 && color.length === 7 ? 255 : parseInt(color.slice(i, i + 2), 16)
	);
}
const hex = (rgba: number[]) => {
	const out = rgba.map((c) => Math.round(c).toString(16).padStart(2, '0'));
	return `#${out.slice(0, 3).join('')}${rgba[3] !== undefined && Math.round(rgba[3]) < 255 ? out[3] : ''}`;
};

/** A colour-mix operand: the colour and its share, when it names one. */
function operand(text: string): [string, number | undefined] {
	const match = /^(.*)\s(\d+(?:\.\d+)?)%$/.exec(text);
	return match ? [match[1], Number(match[2]) / 100] : [text, undefined];
}

/**
 * A value as the browser computes it, down to a hex colour: `var(--name)` or `var(--name,
 * fallback)` (the declared value, else the fallback), and `color-mix(in srgb, A P%, B Q%)`,
 * interpolated in sRGB with premultiplied alpha, as CSS Color 5 does.
 */
function evaluate(theme: Record<string, string>, value: string | undefined, depth = 0): string {
	assert.ok(depth < 16, `${value} does not resolve`);
	const text = value?.trim() ?? '';
	if (text.startsWith('var(')) {
		const [ref, ...fallback] = args(text.slice(4, -1));
		const next = theme[ref] ?? (fallback.length ? fallback.join(', ') : undefined);
		return evaluate(theme, next, depth + 1);
	}
	if (text.startsWith('color-mix(')) {
		const [space, first, second] = args(text.slice('color-mix('.length, -1));
		assert.equal(space, 'in srgb', `${text} mixes in sRGB`);
		const [colorA, shareA] = operand(first);
		const [colorB, shareB] = operand(second ?? '');
		assert.ok(shareA !== undefined || shareB !== undefined, `${text} gives a share`);
		const p = shareB ?? 1 - shareA!;
		const a = channels(evaluate(theme, colorA, depth + 1));
		const b = channels(evaluate(theme, colorB, depth + 1));
		const alpha = a[3] * (1 - p) + b[3] * p;
		if (alpha === 0) return '#00000000';
		const rgb = [0, 1, 2].map((i) => (a[i] * a[3] * (1 - p) + b[i] * b[3] * p) / alpha);
		return hex([...rgb, alpha]);
	}
	return text.toLowerCase();
}

/** A colour drawn over another: its alpha composited onto an opaque ground. */
function over(color: string, ground: string): string {
	const [r, g, b, a] = channels(color);
	const base = channels(ground);
	assert.equal(base[3], 255, `${ground} is opaque`);
	return hex([r, g, b].map((c, i) => c * (a / 255) + base[i] * (1 - a / 255)));
}

/** An opaque token, as a #rrggbb colour. */
function resolve(theme: Record<string, string>, name: string): string {
	const value = evaluate(theme, theme[name]);
	assert.match(value, /^#[0-9a-f]{6}$/i, `${name} should resolve to an opaque hex color`);
	return value;
}

/** A tone's header tint as a card shows it: a translucent wash composited onto the raised surface. */
function tint(theme: Record<string, string>, tone: string): string {
	return on(theme, `--knead-tone-${tone}-surface`, resolve(theme, '--knead-surface-raised'));
}

/** A token as it shows on a ground: a translucent ink or line composited onto it. */
function on(theme: Record<string, string>, name: string, ground: string): string {
	return over(evaluate(theme, theme[name]), ground);
}

function luminance(hex: string) {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

// The surfaces a card can sit on, by their new names and the old ones (AD-15).
const cardSurfaces = [
	'--knead-surface-resting',
	'--knead-surface-raised',
	'--knead-surface-floating',
	'--knead-elevation-flat-surface',
	'--knead-elevation-raised-surface',
	'--knead-elevation-floating-surface'
];

for (const [name, theme] of Object.entries(themes)) {
	test(`${name}: tone text reads at 4.5:1 on its tinted header and on every card surface`, () => {
		for (const tone of tones) {
			const text = resolve(theme, `--knead-tone-${tone}-text`);
			const wash = tint(theme, tone);
			for (const surface of [wash, ...cardSurfaces.map((s) => resolve(theme, s))])
				assert.ok(contrast(text, surface) >= 4.5, `${tone} text on ${surface}`);
			assert.ok(contrast(resolve(theme, '--knead-text'), wash) >= 4.5, `title on ${tone} tint`);
		}
	});

	test(`${name}: on a tint="card" card, muted text and the tone edge read on the tint`, () => {
		for (const tone of tones) {
			const wash = tint(theme, tone);
			const muted = on(theme, '--knead-text-muted', wash);
			assert.ok(contrast(muted, wash) >= 4.5, `muted project name on ${tone} tint`);
			// A stale edge is dashed and its words say "Out of date", so its colour is only a hint.
			if (tone === 'stale') continue;
			assert.ok(
				contrast(resolve(theme, `--knead-tone-${tone}-edge`), wash) >= 3,
				`${tone} edge on its tint`
			);
		}
	});

	test(`${name}: tone edges and project hues stay visible (3:1) on card surfaces and tints`, () => {
		const surfaces = cardSurfaces.map((s) => resolve(theme, s));
		const tints = tones.map((tone) => tint(theme, tone));
		for (const tone of tones)
			for (const surface of surfaces)
				assert.ok(
					contrast(resolve(theme, `--knead-tone-${tone}-edge`), surface) >= 3,
					`${tone} edge on ${surface}`
				);
		for (const hue of hues)
			for (const surface of [...surfaces, ...tints])
				assert.ok(
					contrast(resolve(theme, `--knead-starter-hue-${hue}`), surface) >= 3,
					`${hue} on ${surface}`
				);
	});
}

// A Meter draws no surface of its own, so its words can sit on the desk as well as on a card.
const meter = readFileSync(new URL('../src/lib/components/Meter.svelte', import.meta.url), 'utf8');
/** The colour a rule in Meter's styles gives its words. */
const meterInk = (selector: string) => {
	const rule = meter.slice(meter.indexOf(`\t\t${selector} {\n`)).split('\n\t\t}')[0];
	const color = /\n\s+color: ([\s\S]+?);/.exec(rule)?.[1];
	assert.ok(color, `${selector} has a colour`);
	return color.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
};
for (const [name, theme] of Object.entries(themes)) {
	test(`${name}: a Meter's words read at 4.5:1 on the desk and every layer, at every level`, () => {
		for (const layer of ['desk', 'resting', 'raised', 'floating'])
			for (const selector of ['.readout', '.status', "[data-level='critical'] .status"]) {
				const ground = resolve(theme, `--knead-surface-${layer}`);
				const ink = over(evaluate(theme, meterInk(selector)), ground);
				const ratio = contrast(ink, ground);
				assert.ok(ratio >= 4.5, `${selector} on the ${layer}: ${ratio.toFixed(2)}`);
			}
	});
}

for (const name of ['host light', 'host dark'] as const) {
	test(`${name}: the layers climb from the desk (desk ≤ resting ≤ raised ≤ floating), and text reads`, () => {
		const theme = themes[name];
		const lum = (token: string) => luminance(resolve(theme, token));
		const desk = lum('--knead-surface-desk');
		assert.ok(desk <= lum('--knead-surface-resting'), 'resting on the desk');
		assert.ok(lum('--knead-surface-resting') <= lum('--knead-surface-raised'), 'raised on resting');
		assert.ok(lum('--knead-surface-floating') >= lum('--knead-surface-raised'), 'floating');
		if (name === 'host dark') assert.ok(lum('--knead-surface-raised') > desk, 'dark raised');
		// The old names follow the new ones.
		assert.equal(resolve(theme, '--knead-bg'), resolve(theme, '--knead-surface-desk'));
		assert.equal(resolve(theme, '--knead-surface'), resolve(theme, '--knead-surface-resting'));
		const accent = resolve(theme, '--knead-accent');
		assert.notEqual(resolve(theme, '--knead-accent-hover'), accent);
		assert.ok(contrast(resolve(theme, '--knead-on-accent'), accent) >= 4.5, 'button label');
		assert.ok(contrast(resolve(theme, '--knead-text'), resolve(theme, '--knead-bg')) >= 4.5);
	});
}

const layers = (theme: Record<string, string>) =>
	Object.fromEntries(
		['desk', 'resting', 'raised', 'floating'].map((layer) => [
			layer,
			resolve(theme, `--knead-surface-${layer}`)
		])
	);

test("the house layers are DESIGN.md's, in light and dark", () => {
	assert.deepEqual(layers(themes['linen light']), {
		desk: '#eceae6',
		resting: '#faf9f7',
		raised: '#ffffff',
		floating: '#ffffff'
	});
	assert.deepEqual(layers(themes['linen dark']), {
		desk: '#111113',
		resting: '#1a1a1d',
		raised: '#222226',
		floating: '#29292e'
	});
});

test('old surface names equal their new tokens in every theme (AD-15)', () => {
	const pairs = [
		['--knead-bg', '--knead-surface-desk'],
		['--knead-surface', '--knead-surface-resting'],
		['--knead-elevation-flat-surface', '--knead-surface-resting'],
		['--knead-elevation-raised-surface', '--knead-surface-raised'],
		['--knead-elevation-floating-surface', '--knead-surface-floating']
	];
	for (const [name, theme] of Object.entries(themes))
		for (const [old, now] of pairs)
			assert.equal(resolve(theme, old), resolve(theme, now), `${name}: ${old}`);
});

test("iris changes the desk and the card surfaces from linen's", () => {
	for (const mode of ['light', 'dark'] as const) {
		const linen = layers(themes[`linen ${mode}`]);
		const iris = layers(themes[`iris ${mode}`]);
		assert.notEqual(iris.desk, linen.desk, `${mode} desk`);
		assert.notEqual(iris.resting, linen.resting, `${mode} resting`);
	}
});

// A host's page colour becomes the raised surface; the other layers keep the house's steps from it.
const withHost = (mode: 'light' | 'dark', colors: Record<string, string>) => ({
	...themes[`host ${mode}`],
	...Object.fromEntries(
		Object.entries(colors).map(([role, value]) => [`--knead-host-${role}`, value])
	)
});

test('ChatGPT light: raised and floating are the page white, resting and the desk step down', () => {
	assert.deepEqual(layers(withHost('light', { bg: '#ffffff' })), {
		desk: '#ececec',
		resting: '#fafafa',
		raised: '#ffffff',
		floating: '#ffffff'
	});
});

test('ChatGPT dark: raised is the page, floating a step up, resting and the desk step down', () => {
	assert.deepEqual(layers(withHost('dark', { bg: '#212121' })), {
		desk: '#111111',
		resting: '#1a1a1a',
		raised: '#212121',
		floating: '#2a2a2a'
	});
});

test('no host colours: the neutral fallbacks give the same greys as ChatGPT', () => {
	assert.deepEqual(layers(themes['host light']), layers(withHost('light', { bg: '#ffffff' })));
	assert.deepEqual(layers(themes['host dark']), layers(withHost('dark', { bg: '#212121' })));
});

test("Claude's page colour is the raised surface, and the desk steps down from it", () => {
	for (const [mode, bg] of [
		['light', '#faf9f5'],
		['dark', '#262624']
	] as const) {
		const shown = layers(withHost(mode, { bg }));
		assert.equal(shown.raised, bg, mode);
		assert.ok(luminance(shown.desk) < luminance(bg), `${mode} desk`);
	}
});

test('a host surface colour, when sent, is the resting surface', () => {
	const shown = layers(withHost('light', { bg: '#ffffff', surface: '#f0f0f0' }));
	assert.equal(shown.resting, '#f0f0f0');
});

// The sheen: a white highlight at the top left and a black shade at the bottom right, laid over
// each elevated surface, so the light falls across the card and stays grey on a host's grey.
const elevated = ['resting', 'raised', 'floating'] as const;

/** A layer's sheen as its two alphas (0 to 1), checking it is white over black and nothing else. */
function sheen(theme: Record<string, string>, layer: string) {
	const value = evaluate(theme, theme[`--knead-sheen-${layer}`]);
	const parts =
		/^linear-gradient\(to bottom right, #ffffff([0-9a-f]{2}), transparent 50%, #000000([0-9a-f]{2})\)$/i.exec(
			value
		);
	assert.ok(parts, `--knead-sheen-${layer} is white over black: ${value}`);
	return { highlight: parseInt(parts[1], 16) / 255, shade: parseInt(parts[2], 16) / 255 };
}

/** A surface with each end of its sheen composited over it, as unrounded 0-255 channels. */
function corners(theme: Record<string, string>, layer: string) {
	const surface = channels(resolve(theme, `--knead-surface-${layer}`)).slice(0, 3);
	const { highlight, shade } = sheen(theme, layer);
	return {
		topLeft: surface.map((c) => c * (1 - highlight) + 255 * highlight),
		bottomRight: surface.map((c) => c * (1 - shade))
	};
}

/** HSL lightness, 0 to 100. */
const lightness = (rgb: number[]) => ((Math.max(...rgb) + Math.min(...rgb)) / 2 / 255) * 100;

for (const [name, theme] of Object.entries(themes)) {
	test(`${name}: each elevated surface is lit from the top left by a sensed, not seen, sheen`, () => {
		// The house and host themes are tuned to 2-3%; a brand's other surfaces stay within 1.5-3.5%.
		const [low, high] = /^(linen|host) /.test(name) ? [2, 3] : [1.5, 3.5];
		const spread: Record<string, number> = {};
		for (const layer of elevated) {
			const { topLeft, bottomRight } = corners(theme, layer);
			spread[layer] = lightness(topLeft) - lightness(bottomRight);
			assert.ok(
				spread[layer] >= low && spread[layer] <= high,
				`${layer}: top left lighter by ${spread[layer].toFixed(2)}%`
			);
		}
		if (name.startsWith('linen ')) assert.ok(spread.raised >= spread.resting, 'raised ≥ resting');
	});

	test(`${name}: text, muted text and tone text read at 4.5:1 on both corners of every layer`, () => {
		const inks = [
			'--knead-text',
			'--knead-text-muted',
			...tones.map((tone) => `--knead-tone-${tone}-text`)
		];
		for (const layer of elevated)
			for (const corner of Object.values(corners(theme, layer)))
				for (const ink of inks)
					assert.ok(
						contrast(on(theme, ink, hex(corner)), hex(corner)) >= 4.5,
						`${ink} on ${layer} ${hex(corner)}`
					);
	});
}

test('in a host, the neutral and stale tones, the border and the layers are greys', () => {
	const grey = (color: string) => {
		const [r, g, b] = channels(color);
		return r === g && g === b;
	};
	for (const name of ['host light', 'host dark'] as const) {
		const theme = themes[name];
		const names = [
			'--knead-border',
			...['desk', 'resting', 'raised', 'floating'].map((layer) => `--knead-surface-${layer}`),
			...['neutral', 'stale'].flatMap((tone) =>
				['edge', 'surface', 'text'].map((part) => `--knead-tone-${tone}-${part}`)
			)
		];
		for (const token of names) {
			const color = resolve(theme, token);
			assert.ok(grey(color), `${name}: ${token} is ${color}`);
		}
	}
});

test('a color-mix resolves channel by channel in sRGB, through var() fallbacks', () => {
	const mixed = { '--a': '#000000', '--b': 'color-mix(in srgb, var(--a), #ffffff 50%)' };
	assert.equal(resolve(mixed, '--b'), '#808080');
	const fallback = { '--b': 'var(--missing, color-mix(in srgb, #212121, #ffffff 4%))' };
	assert.equal(resolve(fallback, '--b'), '#2a2a2a');
});

test('the theme never declares --knead-hue-*, so overrides inherit through nested providers', () => {
	for (const css of [theme, structure]) assert.doesNotMatch(css, /--knead-hue-[a-z0-9-]+\s*:/);
});

test('the documented per-mode hues example stays visible (3:1) in light and dark', () => {
	const doc = readFileSync(
		new URL('../../../apps/docs/src/content/docs/parts/card.mdx', import.meta.url),
		'utf8'
	);
	const example = doc.match(/light: '(#[0-9a-f]{6})', dark: '(#[0-9a-f]{6})'/i);
	if (!example) return assert.fail('card.mdx should show a { light, dark } hue');
	for (const [name, theme] of Object.entries(themes)) {
		const color: string = name.endsWith('dark') ? example[2] : example[1];
		for (const surface of cardSurfaces.map((s) => resolve(theme, s)))
			assert.ok(contrast(color, surface) >= 3, `${name}: ${color} on ${surface}`);
	}
});

test('a hues map becomes custom properties for the provider mode', () => {
	assert.equal(
		hueDeclarations({ violet: '#123456', 'my-app': 'oklch(60% 0.1 200)' }),
		'--knead-hue-violet: #123456; --knead-hue-my-app: oklch(60% 0.1 200);'
	);
	const perMode = { garden: { light: '#7a6a1f', dark: '#d9c46a' }, life: 'rgb(10 20 30 / 50%)' };
	assert.equal(
		hueDeclarations(perMode, 'light'),
		'--knead-hue-garden: #7a6a1f; --knead-hue-life: rgb(10 20 30 / 50%);'
	);
	assert.equal(
		hueDeclarations(perMode, 'dark'),
		'--knead-hue-garden: #d9c46a; --knead-hue-life: rgb(10 20 30 / 50%);'
	);
	assert.equal(hueForMode({ light: '#fff', dark: 'teal' }, 'dark'), 'teal');
	assert.equal(hueDeclarations(undefined), '');
});

test('each unsafe hue name or value is skipped and the others still apply', () => {
	const bad = [
		'rgb(1, 2, 3',
		'rgb(1, 2, 3))',
		'red)',
		'(red',
		"'red",
		'"red',
		"rgb('1', 2, 3)",
		'red; color: blue',
		'url(x.png)',
		'var(--x)',
		'rgb(calc(1) 2 3)',
		'#12345',
		'red blue',
		''
	];
	for (const value of bad) {
		assert.ok(!isSafeColor(value), value);
		assert.equal(
			hueDeclarations({ before: '#111111', broken: value, after: '#222222' }),
			'--knead-hue-before: #111111; --knead-hue-after: #222222;',
			value
		);
		assert.equal(
			hueDeclarations(
				{ before: '#111111', broken: { light: value, dark: value }, after: 'navy' },
				'dark'
			),
			'--knead-hue-before: #111111; --knead-hue-after: navy;',
			value
		);
	}
	assert.equal(
		hueDeclarations({
			'bad name': '#fff',
			Upper: '#fff',
			ghost: undefined,
			ok: 'hsl(10deg 50% 40%)'
		}),
		'--knead-hue-ok: hsl(10deg 50% 40%);'
	);
	assert.ok(isHueName('moss'));
	assert.ok(!isHueName('Moss'));
	assert.ok(!isHueName('1st'));
});

// DESIGN.md's colour: the hex values, and the contrast its list promises.
const linen = { light: themes['linen light'], dark: themes['linen dark'] };

test("the ink, lines and tones are DESIGN.md's, in light and dark", () => {
	const expected = {
		light: {
			'--knead-text': '#18181b',
			'--knead-text-secondary': '#18181bb8',
			'--knead-text-tertiary': '#18181b9e',
			'--knead-border': '#1c191412',
			'--knead-rule': '#1c191414',
			'--knead-surface-sunk': '#1c19140b',
			'--knead-scrim': '#eceae68c',
			'--knead-focus': '#0074e2',
			'--knead-sky-top': '#c7d3de',
			'--knead-island-surface': '#141416',
			'--knead-edit-guide': '#18181b24',
			'--knead-tone-danger-text': '#c9303a',
			'--knead-tone-danger-surface': '#fce9ea',
			'--knead-tone-danger-on': '#ffffff',
			'--knead-tone-info-text': '#0068cc',
			'--knead-tone-warning-text': '#9a5f00',
			'--knead-tone-neutral-text': '#6b6b72',
			'--knead-tone-success-text': '#1e7d0a'
		},
		dark: {
			'--knead-text': '#f2f2f3',
			'--knead-text-secondary': '#f2f2f3b8',
			'--knead-text-tertiary': '#f2f2f380',
			'--knead-border': '#ffffff0f',
			'--knead-rule': '#ffffff12',
			'--knead-surface-sunk': '#ffffff0a',
			'--knead-scrim': '#08080a8c',
			'--knead-focus': '#6d9cfe',
			'--knead-sky-top': '#24303d',
			'--knead-island-surface': '#050506',
			'--knead-edit-guide': '#f2f2f324',
			'--knead-tone-danger-text': '#ff705d',
			'--knead-tone-danger-surface': '#ff705d1c',
			'--knead-tone-danger-on': '#1a0b08',
			'--knead-tone-info-text': '#6d9cfe',
			'--knead-tone-warning-text': '#f1b467',
			'--knead-tone-neutral-text': '#9a9aa2',
			'--knead-tone-success-text': '#64af4c'
		}
	};
	for (const mode of ['light', 'dark'] as const)
		for (const [token, value] of Object.entries(expected[mode]))
			assert.equal(evaluate(linen[mode], linen[mode][token]), value, `${mode} ${token}`);
});

test("DESIGN.md's contrast list holds, in light and dark", () => {
	for (const mode of ['light', 'dark'] as const) {
		const theme = linen[mode];
		const resting = resolve(theme, '--knead-surface-resting');
		const desk = resolve(theme, '--knead-surface-desk');
		const ratio = (ink: string, ground: string) => contrast(on(theme, ink, ground), ground);
		assert.ok(ratio('--knead-text', resting) >= 4.5, `${mode} body on resting`);
		assert.ok(ratio('--knead-text-secondary', resting) >= 4.5, `${mode} secondary on resting`);
		for (const ground of [resting, desk])
			assert.ok(ratio('--knead-text-tertiary', ground) >= 4.5, `${mode} tertiary on ${ground}`);
		for (const tone of ['info', 'warning', 'neutral', 'success', 'danger'])
			assert.ok(ratio(`--knead-tone-${tone}-text`, resting) >= 4.5, `${mode} ${tone} on resting`);
		const wash = on(theme, '--knead-tone-danger-surface', resting);
		assert.ok(ratio('--knead-tone-danger-text', wash) >= 4.5, `${mode} danger on its wash`);
		const pill = resolve(theme, '--knead-tone-danger-text');
		assert.ok(ratio('--knead-tone-danger-on', pill) >= 4.5, `${mode} text on the danger pill`);
		// The island is dark in both modes.
		const island = resolve(theme, '--knead-island-surface');
		for (const ink of [
			'--knead-island-text',
			'--knead-island-text-secondary',
			'--knead-island-accent'
		])
			assert.ok(ratio(ink, island) >= 4.5, `${mode} ${ink} on the island`);
		// The primary action is ink with desk-coloured letters.
		assert.ok(
			contrast(resolve(theme, '--knead-on-accent'), resolve(theme, '--knead-accent')) >= 4.5,
			`${mode} button-primary`
		);
		// Lines are hairlines, not walls: present, but well under the ink.
		assert.ok(ratio('--knead-border', resting) < 1.5, `${mode} the border is a hairline`);
		assert.ok(ratio('--knead-border', resting) > 1, `${mode} the border shows`);
	}
});

test('old colour names follow their new tokens in every theme (AD-15)', () => {
	for (const [name, theme] of Object.entries(themes)) {
		if (name.startsWith('host')) continue;
		const value = (token: string) => evaluate(theme, theme[token]);
		assert.equal(value('--knead-text-muted'), value('--knead-text-secondary'), name);
	}
	for (const mode of ['light', 'dark'] as const) {
		const theme = linen[mode];
		const value = (token: string) => evaluate(theme, theme[token]);
		assert.equal(value('--knead-danger'), value('--knead-tone-danger-text'), mode);
		assert.equal(value('--knead-danger-surface'), value('--knead-tone-danger-surface'), mode);
		assert.equal(value('--knead-accent'), value('--knead-text'), mode);
		assert.equal(value('--knead-on-accent'), value('--knead-surface-desk'), mode);
	}
});

test('in a host, the new ink steps and lines come from the host text', () => {
	for (const name of ['host light', 'host dark'] as const) {
		const theme = themes[name];
		const ground = resolve(theme, '--knead-surface-resting');
		for (const ink of ['--knead-text-secondary', '--knead-text-tertiary'])
			assert.ok(contrast(on(theme, ink, ground), ground) >= 4.5, `${name} ${ink}`);
		for (const line of ['--knead-rule', '--knead-surface-sunk', '--knead-edit-guide']) {
			const [r, g, b] = channels(on(theme, line, ground));
			assert.ok(r === g && g === b, `${name} ${line} is grey`);
		}
	}
});
