// Generates core's weather icons from Meteocons' line style (@meteocons/svg and its still twin,
// @meteocons/svg-static, both MIT), one module per condition in src/lib/weather/icons/, plus the
// condition list and the vendored-files entry in third-party.json.
//
// Meteocons loops forever (SMIL repeatCount="indefinite"). Here every loop is bounded: an icon's
// cycle is its slowest animation's duration, and each animation repeats a whole number of times
// covering three of those cycles, so every part ends on its own loop boundary (its resting pose)
// and the icon never loops. IDs are renamed to a per-instance placeholder so two
// icons on one page never share a mask or a clip path.
//
// node scripts/weather-icons.mjs          writes the files
// node scripts/weather-icons.mjs --check  fails if any written file is out of date
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(coreRoot, 'package.json'));
const animatedRoot = path.dirname(require.resolve('@meteocons/svg/manifest.json'));
const stillRoot = path.dirname(require.resolve('@meteocons/svg-static/manifest.json'));
const meteocons = JSON.parse(readFileSync(path.join(animatedRoot, 'package.json'), 'utf8'));
const meteoconsStill = JSON.parse(readFileSync(path.join(stillRoot, 'package.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(path.join(animatedRoot, 'manifest.json'), 'utf8'));

/** The Meteocons categories that name a sky's condition. Add a category here to ship it. */
export const CATEGORIES = [
	'standard',
	'partly-cloudy',
	'mostly-clear',
	'overcast',
	'thunderstorms'
];
/** How many of the slowest animation's cycles an icon plays (DESIGN.md's weather-cycles). */
export const CYCLES = 3;
/** Stands for an instance's unique prefix in every id and reference; WeatherIcon replaces it. */
export const ID_TOKEN = '__knead_wx__';

const STYLE = 'line';
const iconsDir = path.join(coreRoot, 'src/lib/weather/icons');
const conditionsFile = path.join(coreRoot, 'src/lib/weather/conditions.ts');
const thirdPartyFile = path.join(coreRoot, 'third-party.json');
const licenseFile = 'licenses/meteocons-LICENSE';

const ANIMATION = /<(animate|animateTransform|animateMotion|set)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;

/**
 * Seconds in a SMIL clock value we expect from Meteocons: `1s`, `0.4s`, `250ms` or a bare number.
 * @param {string | undefined} value
 * @param {string} where
 */
function seconds(value, where) {
	const match = /^\s*(\d*\.?\d+)\s*(ms|s)?\s*$/.exec(value ?? '');
	if (!match) throw new Error(`${where}: can't read the clock value ${JSON.stringify(value)}.`);
	return Number(match[1]) / (match[2] === 'ms' ? 1000 : 1);
}

/**
 * @param {string} attrs
 * @param {string} name
 * @returns {string | undefined}
 */
function attribute(attrs, name) {
	return new RegExp(`\\s${name}="([^"]*)"`).exec(attrs)?.[1];
}

/**
 * Renames referenced ids to `${ID_TOKEN}<n>` and drops the ids nothing references.
 * @param {string} svg
 */
function renameIds(svg) {
	/** @type {Set<string>} */
	const referenced = new Set();
	for (const match of svg.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g))
		referenced.add(match[1] ?? match[2]);
	/** @type {Map<string, string>} */
	const names = new Map();
	let out = svg.replace(/\sid="([^"]*)"/g, (/** @type {string} */ _, /** @type {string} */ id) => {
		if (!referenced.has(id)) return '';
		if (!names.has(id)) names.set(id, `${ID_TOKEN}${names.size}`);
		return ` id="${names.get(id)}"`;
	});
	for (const id of referenced)
		if (!names.has(id)) throw new Error(`references #${id}, which no element defines.`);
	out = out
		.replace(
			/url\(#([^)]+)\)/g,
			(/** @type {string} */ _, /** @type {string} */ id) => `url(#${names.get(id)})`
		)
		.replace(
			/href="#([^"]+)"/g,
			(/** @type {string} */ _, /** @type {string} */ id) => `href="#${names.get(id)}"`
		);
	return out;
}

/** @param {string} svg */
function compact(svg) {
	return svg
		.replace(/<\?xml[^>]*>/g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/>\s+</g, '><')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Bounds every loop in an animated icon. Returns the markup, the cycle (the slowest animation's
 * duration) and the play's length, both in milliseconds.
 * @param {string} svg
 * @param {string} where
 */
export function bound(svg, where) {
	const animations = [...svg.matchAll(ANIMATION)];
	if (animations.length === 0) throw new Error(`${where}: has no animation.`);
	let cycle = 0;
	for (const [, , attrs] of animations)
		cycle = Math.max(cycle, seconds(attribute(attrs, 'dur'), where));
	if (!(cycle > 0)) throw new Error(`${where}: has no animation with a duration.`);
	let end = 0;
	const markup = svg.replace(
		ANIMATION,
		(
			/** @type {string} */ whole,
			/** @type {string} */ tag,
			/** @type {string} */ attrs,
			/** @type {string} */ rest
		) => {
			const dur = seconds(attribute(attrs, 'dur'), where);
			const begin = seconds(attribute(attrs, 'begin') ?? '0s', where);
			if (attribute(attrs, 'repeatDur') !== undefined || attribute(attrs, 'end') !== undefined)
				throw new Error(
					`${where}: a ${tag} sets repeatDur or end, which this script doesn't bound.`
				);
			// Whole repeats covering CYCLES of the slowest animation, so the part ends at a loop's end.
			const count = Math.ceil((CYCLES * cycle) / dur - 1e-9);
			end = Math.max(end, begin + count * dur);
			const repeat = attribute(attrs, 'repeatCount');
			if (repeat !== undefined && repeat !== 'indefinite' && Number(repeat) <= count) return whole;
			const bounded =
				repeat === undefined
					? `${attrs} repeatCount="${count}"`
					: attrs.replace(/\srepeatCount="[^"]*"/, ` repeatCount="${count}"`);
			return `<${tag}${bounded}${rest}`;
		}
	);
	if (/indefinite/.test(markup))
		throw new Error(`${where}: still says "indefinite" after bounding.`);
	return { markup, cycle: Math.round(cycle * 1000), duration: Math.round(end * 1000) };
}

/** @returns {string[]} */
function slugs() {
	/** @type {string[]} */
	const out = [];
	for (const slug of CATEGORIES) {
		const category = manifest.categories.find(
			(/** @type {{ slug: string }} */ entry) => entry.slug === slug
		);
		if (!category) throw new Error(`Meteocons has no category ${slug}.`);
		for (const icon of category.icons)
			if (icon.animated && !out.includes(icon.slug)) out.push(icon.slug);
	}
	return out.sort();
}

const header = `// Generated by scripts/weather-icons.mjs from Meteocons ${meteocons.version} (line style, MIT,
// Copyright (c) 2020-present Bas Milius). Do not edit; run \`bun run weather-icons\`.`;

/** @param {string} slug */
function iconModule(slug) {
	const where = `${STYLE}/${slug}.svg`;
	const animatedSource = readFileSync(path.join(animatedRoot, STYLE, `${slug}.svg`), 'utf8');
	const stillSource = readFileSync(path.join(stillRoot, STYLE, `${slug}.svg`), 'utf8');
	const { markup, cycle, duration } = bound(renameIds(compact(animatedSource)), where);
	const still = renameIds(compact(stillSource));
	if (ANIMATION.test(still)) throw new Error(`${where}: the still twin animates.`);
	ANIMATION.lastIndex = 0;
	return `${header}
import type { WeatherIconDefinition } from '../definition.js';

/** Meteocons' \`${slug}\`: plays ${CYCLES} cycles of ${cycle / 1000}s (${duration / 1000}s in all), then rests. */
const icon: WeatherIconDefinition = {
	condition: ${JSON.stringify(slug)},
	cycle: ${cycle},
	duration: ${duration},
	animated: ${JSON.stringify(markup)},
	still: ${JSON.stringify(still)}
};

export default icon;
`;
}

/** @param {string[]} list */
function conditionsModule(list) {
	return `${header}

/** Every weather condition core ships, by Meteocons' name. Import each from \`@kneadui/core/weather/icons/<condition>\`. */
export const weatherConditions = [
${list.map((slug) => `\t${JSON.stringify(slug)}`).join(',\n')}
] as const;

/** A weather condition core ships an icon for. An app maps its own data onto these. */
export type WeatherCondition = (typeof weatherConditions)[number];
`;
}

/** @param {string[]} list */
function thirdParty(list) {
	const existing = existsSync(thirdPartyFile)
		? JSON.parse(readFileSync(thirdPartyFile, 'utf8'))
		: { vendored: [] };
	const others = (existing.vendored ?? []).filter(
		(/** @type {{ name: string }} */ entry) => entry.name !== '@meteocons/svg'
	);
	const entry = {
		name: '@meteocons/svg',
		version: meteocons.version,
		source: `https://github.com/basmilius/meteocons (npm @meteocons/svg@${meteocons.version} and @meteocons/svg-static@${meteoconsStill.version}, ${STYLE} style)`,
		license: meteocons.license,
		licenseFile,
		changes:
			'Loops bounded to three cycles, ids renamed per instance, whitespace and unused ids removed; drawing unchanged.',
		files: list.map((slug) => `dist/weather/icons/${slug}.js`)
	};
	return `${JSON.stringify({ ...existing, vendored: [...others, entry] }, null, '\t')}\n`;
}

/** Every file this script owns, by path, with its content. */
export function generate() {
	const list = slugs();
	/** @type {Map<string, string>} */
	const files = new Map();
	for (const slug of list) files.set(path.join(iconsDir, `${slug}.ts`), iconModule(slug));
	files.set(conditionsFile, conditionsModule(list));
	files.set(thirdPartyFile, thirdParty(list));
	files.set(
		path.join(coreRoot, licenseFile),
		readFileSync(path.join(stillRoot, 'LICENSE'), 'utf8')
	);
	return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const check = process.argv.includes('--check');
	const files = generate();
	/** @type {string[]} */
	const stale = [];
	for (const [file, content] of files) {
		const current = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
		if (current === content) continue;
		stale.push(path.relative(coreRoot, file));
		if (!check) {
			mkdirSync(path.dirname(file), { recursive: true });
			writeFileSync(file, content);
		}
	}
	const extra = existsSync(iconsDir)
		? readdirSync(iconsDir).filter((name) => !files.has(path.join(iconsDir, name)))
		: [];
	for (const name of extra) {
		stale.push(`src/lib/weather/icons/${name} (no longer generated)`);
		if (!check) rmSync(path.join(iconsDir, name));
	}
	if (check && stale.length) {
		console.error(
			`Weather icons are out of date; run bun run weather-icons:\n  ${stale.join('\n  ')}`
		);
		process.exit(1);
	}
	console.log(
		check
			? 'Weather icons are up to date.'
			: `Weather icons: ${files.size - 3} icons, ${stale.length} files written.`
	);
}
