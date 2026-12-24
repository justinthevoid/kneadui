// Judges a finished screen from its source: the template is used, no Knead part is written by hand,
// no raw colour or size stands where a token belongs, and the theme's own tokens keep their values.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// An element or role a person would have to rebuild a Knead part from.
const elements = {
	button: 'Button',
	table: 'Table',
	input: 'TextField, Checkbox or NumberInput',
	textarea: 'TextArea',
	select: 'Select',
	dialog: 'Dialog',
	details: 'Disclosure',
	progress: 'Meter',
	meter: 'Meter',
	dl: 'MetadataList',
	polyline: 'Sparkline'
};
const roles = {
	button: 'Button',
	table: 'Table',
	dialog: 'Dialog',
	tablist: 'Tabs',
	switch: 'Switch',
	progressbar: 'Meter',
	meter: 'Meter'
};
// A class that names what it draws, on the app's own element.
const classes = [
	[/^(card|panel|tile|stat|kpi|metric)$/, 'Card or TrendCard'],
	[/^(\w+-)*(badge|pill|status|dot)$/, 'StatusBadge'],
	[/^(chip|tag)$/, 'Chip'],
	[/^(btn|button)$/, 'Button'],
	[/^(sparkline|spark|trend)$/, 'Sparkline'],
	[/^(modal|drawer|popover|tooltip|toast|tabs?|skeleton)$/, 'the part of that name'],
	[/^(bar|progress|meter)$/, 'Meter']
];
const colour =
	/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab)\(|(?<=:[^;{}]*\s|:)(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink)(?=[\s;,)}])/gi;
const sized =
	/(?:^|[\s;{])(?:padding|margin|gap|row-gap|column-gap|font-size|border-radius)[\w-]*\s*:\s*[^;}]*?\b\d*\.?\d+(?:px|rem|em)\b[^;}]*/g;

const themeTokens = new Set(
	JSON.parse(
		readFileSync(
			new URL('../../../packages/theme-knead/public-surface.json', import.meta.url),
			'utf8'
		)
	).tokens
);

/** The app's own source files, by path. */
export function readApp(folder) {
	const files = {};
	const walk = (at) => {
		for (const entry of readdirSync(path.join(folder, at), { withFileTypes: true })) {
			const file = `${at}/${entry.name}`;
			if (entry.isDirectory()) walk(file);
			else if (/\.(svelte|css|ts|js)$/.test(entry.name))
				files[file] = readFileSync(path.join(folder, file), 'utf8');
		}
	};
	if (existsSync(path.join(folder, 'src'))) walk('src');
	return files;
}

/** @param {Record<string, string>} files @param {string} template The template this screen calls for. */
export function judge(files, template) {
	const all = Object.entries(files);
	const source = all.map(([, text]) => text).join('\n');
	const handmade = [];
	const colours = [];
	const sizes = [];
	const retuned = [];
	for (const [file, text] of all) {
		const css = (
			file.endsWith('.css')
				? [text]
				: [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((match) => match[1])
		)
			.join('\n')
			.replace(/\/\*[\s\S]*?\*\//g, '');
		const markup = file.endsWith('.svelte')
			? text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '')
			: '';
		const found = (what, part) => handmade.push(`${file}: ${what} (${part})`);
		for (const [, tag] of markup.matchAll(/<([a-z]+)\b/g))
			if (Object.hasOwn(elements, tag)) found(`<${tag}>`, elements[tag]);
		for (const [, role] of markup.matchAll(/\brole="(\w+)"/g))
			if (Object.hasOwn(roles, role)) found(`role="${role}"`, roles[role]);
		// Only the app's own elements: a class passed to a part styles that part.
		for (const [, value] of markup.matchAll(/<[a-z][^>]*?\bclass="([^"{]*)"/g))
			for (const one of value.split(/\s+/)) {
				const match = classes.find(([pattern]) => pattern.test(one));
				if (match) found(`class="${one}"`, match[1]);
			}
		const inline = [...markup.matchAll(/\bstyle(?::[\w-]+)?="([^"]*)"/g)].map(
			(match) => `${match[0].slice(0, match[0].indexOf('=')).replace(/^style:?/, '')}: ${match[1]};`
		);
		for (const [match] of `${css}\n${inline.join('\n')}`.matchAll(colour))
			colours.push(`${file}: ${match}`);
		for (const [, token] of `${css}\n${inline.join('\n')}`.matchAll(/(--knead-[\w-]+)\s*:/g))
			if (themeTokens.has(token)) retuned.push(`${file}: ${token}`);
		for (const [match] of css.matchAll(sized))
			sizes.push(`${file}: ${match.replace(/^[\s;{]+/, '').trim()}`);
	}
	const imported = [
		...source.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'(@kneadui\/[^']+)'/g)
	].flatMap(([, names, from]) =>
		names
			.split(',')
			.map((one) => one.trim())
			.filter((one) => one && !one.startsWith('type '))
			.map((one) => ({ name: one.split(/\s+as\s+/)[0], from }))
	);
	return {
		template:
			imported.some(({ name, from }) => name === template && from === '@kneadui/core/templates') &&
			new RegExp(`<${template}\\b`).test(source),
		parts: [
			...new Set(imported.map(({ name }) => name).filter((one) => /^[A-Z]/.test(one)))
		].sort(),
		handmade: [...new Set(handmade)],
		colours: [...new Set(colours)],
		sizes: [...new Set(sizes)],
		retuned: [...new Set(retuned)]
	};
}
