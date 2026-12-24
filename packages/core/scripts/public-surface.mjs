// Reads @kneadui/core's public surface from source (AD-15): the names index.ts exports,
// the package.json subpath exports, each component's $props() names, the names and props of the
// templates subpath (templates/index.ts), the --knead-* custom
// properties core's stylesheets (styles/*.css) declare and components read or declare, and the
// data-knead / data-part values components render. The house values live in
// @kneadui/theme-knead, which records its own tokens.
//
//   node scripts/public-surface.mjs          print the current surface
//   node scripts/public-surface.mjs --write  record it in public-surface.json
//
// Recording is a deliberate step: tests/public-surface.test.ts fails when a recorded name
// disappears, and adding names never fails it.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{
 *   exports: string[];
 *   subpaths: string[];
 *   props: Record<string, string[]>;
 *   templates: { exports: string[]; props: Record<string, string[]> };
 *   tokens: string[];
 *   dataKnead: string[];
 *   dataPart: string[];
 * }} PublicSurface
 */

export const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const recordFile = path.join(coreRoot, 'public-surface.json');

/** @param {Iterable<string>} names */
const sorted = (names) => [...new Set(names)].sort();

/**
 * Names exported by index.ts, including type-only exports.
 * @param {string} source
 */
export function exportNames(source) {
	const names = [];
	for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
		for (const raw of match[1].split(',')) {
			const item = raw.replace(/^\s*type\s+/, '').trim();
			if (!item) continue;
			const alias = item.match(/\bas\s+([\w$]+)$/);
			names.push(alias ? alias[1] : item);
		}
	}
	for (const match of source.matchAll(
		/export\s+(?:const|let|function|class|type|interface)\s+([\w$]+)/g
	)) {
		names.push(match[1]);
	}
	return sorted(names);
}

/**
 * Returns the index just past the bracket that closes the one at `start`, skipping strings.
 * @param {string} text
 * @param {number} start
 */
function closeOf(text, start) {
	const pairs = /** @type {Record<string, string>} */ ({ '{': '}', '[': ']', '(': ')' });
	const stack = [];
	for (let i = start; i < text.length; i++) {
		const char = text[i];
		if (char === '"' || char === "'" || char === '`') {
			for (i++; i < text.length && text[i] !== char; i++) if (text[i] === '\\') i++;
		} else if (char in pairs) {
			stack.push(pairs[char]);
		} else if (char === stack[stack.length - 1]) {
			stack.pop();
			if (stack.length === 0) return i + 1;
		}
	}
	throw new Error('Unbalanced brackets in a $props() declaration.');
}

/**
 * Splits a destructuring pattern's body at its top-level commas.
 * @param {string} body
 */
function topLevelItems(body) {
	const items = [];
	let depth = 0;
	let current = '';
	for (let i = 0; i < body.length; i++) {
		const char = body[i];
		if (char === '"' || char === "'" || char === '`') {
			const end = body.indexOf(char, i + 1);
			current += body.slice(i, end + 1);
			i = end;
			continue;
		}
		if ('{[('.includes(char)) depth++;
		if ('}])'.includes(char)) depth--;
		if (char === ',' && depth === 0) {
			items.push(current);
			current = '';
		} else {
			current += char;
		}
	}
	items.push(current);
	return items.map((item) => item.trim()).filter(Boolean);
}

/**
 * The prop names a component destructures from $props(), without rest elements.
 * Throws, naming the file, when a $props() call isn't a readable `let { ... } = $props()`.
 * @param {string} source
 * @param {string} [file]
 */
export function propNames(source, file = 'a component') {
	const names = [];
	const unreadable = () => new Error(`Can't read the $props() destructuring in ${file}.`);
	for (const match of source.matchAll(/\$props\(\)/g)) {
		const call = /** @type {number} */ (match.index);
		const declaration = [...source.slice(0, call).matchAll(/\blet\s*\{/g)].at(-1);
		if (!declaration) throw unreadable();
		const open = /** @type {number} */ (declaration.index) + declaration[0].length - 1;
		let close;
		try {
			close = closeOf(source, open);
		} catch {
			throw unreadable();
		}
		// Only a type annotation may sit between the pattern and "= $props()".
		if (!/^\s*(?::[\s\S]*)?=\s*$/.test(source.slice(close, call))) throw unreadable();
		const body = source.slice(open + 1, close - 1);
		for (const item of topLevelItems(body)) {
			if (item.startsWith('...')) continue;
			// A name that isn't an identifier is quoted, as in 'aria-pressed': pressed.
			const key = item.match(/^(?:'([^']+)'|"([^"]+)"|([\w$]+))/);
			if (key) names.push(key[1] ?? key[2] ?? key[3]);
		}
	}
	return sorted(names);
}

/**
 * The --knead-* custom properties a stylesheet declares.
 * @param {string} css
 */
export function tokenNames(css) {
	const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
	return sorted([...withoutComments.matchAll(/(--knead-[\w-]+)\s*:/g)].map((match) => match[1]));
}

/**
 * Every --knead-* name a component reads, as in var(--knead-...), or declares.
 * @param {string} source
 */
export function componentTokenNames(source) {
	// A name ending in "-" is a template or doc fragment (--knead-hue-${hue}), not a token.
	return [...source.matchAll(/--knead-[\w-]+/g)]
		.map((match) => match[0])
		.filter((name) => !name.endsWith('-'));
}

/**
 * Values of one data attribute, from literal values and string literals in expressions.
 * @param {string} source
 * @param {string} attribute
 */
export function attributeValues(source, attribute) {
	const values = [];
	const pattern = new RegExp(`${attribute}=(?:"([^"]*)"|'([^']*)'|\\{)`, 'g');
	for (const match of source.matchAll(pattern)) {
		const literal = match[1] ?? match[2];
		if (literal !== undefined) {
			if (!literal.includes('{')) values.push(literal);
			continue;
		}
		const start = /** @type {number} */ (match.index) + match[0].length - 1;
		const expression = source.slice(start, closeOf(source, start));
		// Skip literals that are only compared against, such as variant === 'sheet'.
		for (const string of expression.matchAll(/'([^']*)'|"([^"]*)"/g)) {
			if (/[=!]==?\s*$/.test(expression.slice(0, string.index))) continue;
			values.push(string[1] ?? string[2]);
		}
	}
	return values;
}

/**
 * Reads the current surface from core's source.
 * @param {string} [root]
 * @returns {PublicSurface}
 */
export function readSurface(root = coreRoot) {
	const lib = path.join(root, 'src/lib');
	const read = (/** @type {string} */ file) => readFileSync(path.join(lib, file), 'utf8');
	const index = read('index.ts');
	// Props are public for the components index.ts exports, under their exported names.
	const exportedFrom = (/** @type {string} */ source) =>
		new Map(
			[
				...source.matchAll(
					/default\s+as\s+([\w$]+)\b[^}]*\}\s*from\s*'\.\.?\/(components\/[\w-]+\.svelte)'/g
				)
			].map((match) => [match[2], match[1]])
		);
	const exported = exportedFrom(index);
	// Templates have their own record: they are public only from the templates subpath.
	const templateIndex = read('templates/index.ts');
	const exportedTemplates = exportedFrom(templateIndex);
	const components = readdirSync(path.join(lib, 'components'))
		.filter((file) => file.endsWith('.svelte'))
		.sort();

	/** @type {Record<string, string[]>} */
	const props = {};
	/** @type {Record<string, string[]>} */
	const templateProps = {};
	const tokens = readdirSync(path.join(lib, 'styles'))
		.filter((file) => file.endsWith('.css'))
		.flatMap((file) => tokenNames(read(`styles/${file}`)));
	const dataKnead = [];
	const dataPart = [];
	for (const file of components) {
		const source = read(`components/${file}`);
		const name = exported.get(`components/${file}`);
		if (name) props[name] = propNames(source, `components/${file}`);
		const template = exportedTemplates.get(`components/${file}`);
		if (template) templateProps[template] = propNames(source, `components/${file}`);
		tokens.push(...componentTokenNames(source));
		dataKnead.push(...attributeValues(source, 'data-knead'));
		dataPart.push(...attributeValues(source, 'data-part'));
	}

	return {
		exports: exportNames(index),
		subpaths: Object.keys(
			JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).exports ?? {}
		).sort(),
		props,
		templates: { exports: exportNames(templateIndex), props: templateProps },
		tokens: sorted(tokens),
		dataKnead: sorted(dataKnead),
		dataPart: sorted(dataPart)
	};
}

/**
 * Lists every recorded name the current surface no longer has, as "<kind> <name>".
 * @param {PublicSurface} recorded
 * @param {PublicSurface} current
 */
export function missingNames(recorded, current) {
	const missing = [];
	for (const kind of /** @type {const} */ ([
		'exports',
		'subpaths',
		'tokens',
		'dataKnead',
		'dataPart'
	])) {
		const have = new Set(current[kind]);
		for (const name of recorded[kind]) if (!have.has(name)) missing.push(`${kind} ${name}`);
	}
	const missingProps = (
		/** @type {string} */ kind,
		/** @type {Record<string, string[]>} */ was,
		/** @type {Record<string, string[]>} */ now
	) => {
		for (const [component, names] of Object.entries(was)) {
			const have = new Set(now[component] ?? []);
			if (!(component in now)) missing.push(`${kind} ${component}`);
			for (const name of names) if (!have.has(name)) missing.push(`prop ${component}.${name}`);
		}
	};
	missingProps('component', recorded.props, current.props);
	const templates = new Set(current.templates.exports);
	for (const name of recorded.templates.exports)
		if (!templates.has(name)) missing.push(`templates ${name}`);
	missingProps('template', recorded.templates.props, current.templates.props);
	return missing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const surface = readSurface();
	const json = `${JSON.stringify(surface, null, '\t')}\n`;
	if (process.argv.includes('--write')) {
		writeFileSync(recordFile, json);
		console.log(`Recorded the public surface in ${path.relative(process.cwd(), recordFile)}.`);
	} else {
		process.stdout.write(json);
	}
}
