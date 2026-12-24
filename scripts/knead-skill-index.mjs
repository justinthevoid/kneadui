// Writes the Knead skill's index of templates, parts and tokens from core's recorded public
// surface (packages/core/public-surface.json), so a new template or part appears by itself. Each
// one links to its page on the docs site once apps/docs/site.json says the site is public. Until
// then an agent can't open it, so the page's path is written as text. It names the packages' version, so a release rewrites it
// (scripts/release.mjs), and refuses to start from one that differs from a fresh one.
//
//   bun run --cwd packages/core surface       record the surface, then rewrite the index
//   node scripts/knead-skill-index.mjs --write | --check
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { docsBase, docsPages, docsPublic } from './knead-docs-pages.mjs';

const at = (file) => new URL(`../${file}`, import.meta.url);
export const indexFile = at('skills/knead/references/index.md');
const surfaceFile = at('packages/core/public-surface.json');
const packageVersion = () =>
	JSON.parse(readFileSync(at('packages/core/package.json'), 'utf8')).version;

const kebab = (name) => name.replace(/(?<=[a-z])(?=[A-Z])/g, '-').toLowerCase();
const code = (text) => `\`${text}\``;
const list = (names) => (names.length ? names.map(code).join(' ') : 'none');

// The tokens an app's own layout uses, by family. Tokens that belong to one part stay out, and so
// do the old aliases that go at 1.0.
const families = ['space', 'type', 'font', 'text', 'surface', 'elevation', 'tone', 'radius'];
const single = ['--knead-border', '--knead-rule', '--knead-focus'];
// `text-area` is a part's family, not a text colour.
const old =
	/-text-area-|-(muted|flat|flat-surface|raised-surface|floating-surface|sm|md|lg|pill|border)$/;

/** @param {string} name A template's name; its recipe, when someone has written one. */
const recipeOf = (name) =>
	existsSync(at(`skills/knead/references/${kebab(name)}.md`)) ? `${kebab(name)}.md` : undefined;

/**
 * The index as Markdown, from a public surface record, the docs site's pages, its address if anyone
 * can open it, and the packages' version.
 */
export function skillIndex(
	surface,
	recipe = recipeOf,
	docs = docsPages(),
	base = docsPublic ? docsBase : '',
	version = packageVersion()
) {
	const linked = (text, path, bold = '') => {
		if (!path) return `${bold}${text}${bold}`;
		return base
			? `${bold}[${text}](${base}${path})${bold}`
			: `${bold}${text}${bold} (${code(path)})`;
	};
	const names = Object.keys(surface.templates.props);
	// A name belongs to the template it starts with, the longest one, or shares a first word with.
	const ownerOf = (type) => {
		const text = type.toLowerCase();
		const starts = (part) => text.startsWith(part.toLowerCase());
		return (
			names.filter(starts).sort((a, b) => b.length - a.length)[0] ??
			names.find((name) => starts(name.match(/^[A-Z][a-z]+/)[0]))
		);
	};
	const templates = Object.entries(surface.templates.props).map(([name, props]) => {
		const file = recipe(name);
		const own = surface.templates.exports.filter(
			(type) => !names.includes(type) && ownerOf(type) === name
		);
		return [
			`### ${name}`,
			'',
			`- Start here: ${file ? `[the ${name} recipe](${file})` : `its types, \`${name}.svelte.d.ts\``}`,
			`- Props: ${list(props)}`,
			`- Also exported: ${list(own)}`,
			...(docs.components[name]
				? [`- Page: ${base ? base + docs.components[name] : code(docs.components[name])}`]
				: []),
			''
		].join('\n');
	});
	const line = ([name, props]) =>
		`- ${linked(name, docs.components[name], '**')}: ${props.join(', ')}`;
	const hasEntry = ([name]) => surface.subpaths.includes(`./${kebab(name)}`);
	const parts = Object.entries(surface.props);
	const tokens = families.map((family) => {
		const prefix = `--knead-${family}`;
		const names = surface.tokens.filter(
			(name) => (name === prefix || name.startsWith(`${prefix}-`)) && !old.test(name)
		);
		const rest = names
			.filter((name) => name !== prefix)
			.map((name) => name.slice(prefix.length + 1));
		return `- ${names.includes(prefix) ? `${code(prefix)} and ` : ''}${code(`${prefix}-…`)}: ${rest.join(', ')}`;
	});
	return `# Knead's templates, parts and tokens

<!-- Generated from core's public surface by scripts/knead-skill-index.mjs. Don't edit. -->

These are names only. The reference for each one is its types, where the comments say what a prop does. Read that file before you use it:

\`node_modules/@kneadui/core/dist/components/<Name>.svelte.d.ts\`

Knead's release when this was written: ${version}. A name here that the installed package lacks came in a later release.

${
	base
		? "The links go to Knead's docs site, where each page has a live example, a keyboard map and what every prop does. If a link doesn't open, the types are enough."
		: "Knead's docs site isn't published yet. A path such as `/parts/button/` names the page a part will have there, and can't be opened now. The types are enough."
}
${
	docs.guides.length
		? `\n## Guides\n\n${docs.guides.map(({ title, description, path }) => `- ${linked(title, path)}: ${description}`).join('\n')}\n`
		: ''
}
## Templates

Import from \`@kneadui/core/templates\`.

${templates.join('\n')}
## Parts

Import from the part's own entry, its name in kebab case: \`TrendCard\` from \`@kneadui/core/trend-card\`. The list after each name is its props.

${parts.filter(hasEntry).map(line).join('\n')}

Import these from \`@kneadui/core\` itself:

${parts
	.filter((part) => !hasEntry(part))
	.map(line)
	.join('\n')}

## Tokens for your own layout

${tokens.join('\n')}
- ${single
		.filter((name) => surface.tokens.includes(name))
		.map(code)
		.join(', ')}
`;
}

export const currentIndex = () => skillIndex(JSON.parse(readFileSync(surfaceFile, 'utf8')));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	if (process.argv[2] === '--write') {
		writeFileSync(indexFile, currentIndex());
		console.log("Wrote the Knead skill's index.");
	} else if (process.argv[2] === '--check') {
		if (readFileSync(indexFile, 'utf8').replaceAll('\r\n', '\n') !== currentIndex()) {
			console.error('The skill index is stale. Run bun run --cwd packages/core surface.');
			process.exit(1);
		}
		console.log("The Knead skill's index matches the public surface.");
	} else {
		throw new Error('Usage: node scripts/knead-skill-index.mjs --write | --check');
	}
}
