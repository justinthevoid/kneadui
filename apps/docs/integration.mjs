// Feeds the site its reference from the built packages, and fails the build when a public name has
// no page. The names come from each package's public-surface.json; the pages are read back as the
// HTML that was built, so a page that stops showing a name counts as missing it.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { docsBase, docsPages, docsPublic } from '../../scripts/knead-docs-pages.mjs';
import { writeMarkdown } from './markdown.mjs';
import { readReference, readSurfaces } from '../../scripts/knead-reference.mjs';

/**
 * Starlight's reset clears every element's margin and gives every control its parent's font, from a
 * layer above Knead's, so it would change the parts. This keeps it out of the live examples and of
 * anything a part opens elsewhere in the page.
 */
export function scopeReset(css) {
	const body = css.match(/^@layer starlight\.reset \{([\s\S]*)\}\s*$/)?.[1];
	if (!body) throw new Error("Starlight's reset.css changed shape. Check scopeReset().");
	return `@layer starlight.reset {\n@scope (:root) to (.knead-example > *, [data-knead]) {\n${body.replace(
		/^\thtml(?=[ [])/gm,
		'\t:scope'
	)}}\n}\n`;
}

/** This site's pages. */
export const contents = fileURLToPath(new URL('src/content/docs/', import.meta.url));

const id = 'virtual:knead-reference';
const rulesFile = new URL('rules.md', import.meta.url);

/** The rules Knead is built to, by number: { title, rule, prevents }, the last two as Markdown. */
export function readRules(text = readFileSync(rulesFile, 'utf8')) {
	const rules = {};
	for (const [, number, title, body] of text
		.replaceAll('\r\n', '\n')
		.matchAll(/^### (AD-\d+) — (.+)\n([\s\S]*?)(?=^##|(?![\s\S]))/gm)) {
		const point = (label) =>
			body
				.split(/^(?=- \*\*)/m)
				.find((one) => one.startsWith(`- **${label}:**`))
				?.slice(`- **${label}:**`.length)
				.trim() ?? '';
		rules[number] = { title, rule: point('Rule'), prevents: point('Prevents') };
	}
	return rules;
}

const namesFile = new URL('../../public/private-names.json', import.meta.url);

/**
 * The maker's own apps, hosts and machines, which no built page may name. Only the maker's own copy
 * of the repository holds the list, so elsewhere there is nothing to check.
 */
export const privateNames = existsSync(namesFile)
	? JSON.parse(readFileSync(namesFile, 'utf8')).names
	: [];
const isPrivate = (text, names = privateNames) =>
	names.find((name) =>
		new RegExp(`(?<![a-z\\d])${name.replace(/[ -]/g, '[ -]?')}(?![a-z\\d])`, 'i').test(text)
	);

/**
 * Every private name in the built pages and their data, as `file: name`. The site's own address,
 * which its canonical links and sitemap carry, doesn't count.
 */
export function privateInSite(site, names = privateNames, base = docsBase) {
	const found = [];
	for (const file of readdirSync(site, { recursive: true }).map(String)) {
		if (!/\.(html|json|md|xml|txt)$/.test(file)) continue;
		const page = readFileSync(`${site}/${file}`, 'utf8');
		const text = base ? page.replaceAll(base, '') : page;
		for (const name of names) if (isPrivate(text, [name])) found.push(`${file}: ${name}`);
	}
	return found;
}

/**
 * Cloudflare's `_headers` file for the site (deploy/docs/README.md). Until the site is public it
 * also asks search engines to leave every page out.
 */
export function siteHeaders(isPublic = docsPublic) {
	return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Cache-Control: no-cache
${isPublic ? '' : '  X-Robots-Tag: noindex\n'}
# Astro puts a content hash in every name here.
/_astro/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`;
}

/** Every recorded public name, as the `data-public` value that marks where it is described. */
export function publicNames(surfaces = readSurfaces()) {
	const { core, host, theme } = surfaces;
	const names = [
		...core.exports.map((name) => `export ${name}`),
		...core.templates.exports.map((name) => `export ${name}`),
		...Object.values(host.exports)
			.flat()
			.map((name) => `export ${name}`),
		...[...core.tokens, ...theme.tokens].map((name) => `token ${name}`),
		...core.dataKnead.map((value) => `data-knead ${value}`),
		...core.dataPart.map((value) => `data-part ${value}`),
		...core.subpaths.map((path) => `entry @kneadui/core${path.slice(1)}`),
		...host.subpaths.map((path) => `entry @kneadui/host${path.slice(1)}`),
		...theme.subpaths.map((path) => `entry @kneadui/theme-knead${path.slice(1)}`)
	];
	for (const [component, props] of Object.entries({ ...core.props, ...core.templates.props }))
		names.push(...props.map((prop) => `prop ${component}.${prop}`));
	return [...new Set(names)];
}

const unescape = (text) =>
	text.replace(
		/&(amp|quot|#39|lt|gt);/g,
		(_, name) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[name]
	);

/**
 * What the built site is missing: public names no page describes, and part or template pages
 * without their live example, keyboard map or host notes.
 * @param {string} site The built site's folder.
 */
export function missingFromSite(site, names = publicNames(), surfaces = readSurfaces()) {
	const described = new Map();
	const pages = new Map();
	for (const file of readdirSync(site, { recursive: true }).map(String)) {
		if (!file.endsWith('.html')) continue;
		const html = readFileSync(`${site}/${file}`, 'utf8');
		const page = file.replaceAll('\\', '/').replace(/index\.html$/, '');
		pages.set(page, html);
		for (const [, name] of html.matchAll(/ data-public="([^"]+)"/g))
			if (!described.has(unescape(name))) described.set(unescape(name), page);
	}
	const missing = names.filter((name) => !described.has(name)).map((name) => `${name}: no page`);
	const components = [
		...Object.keys(surfaces.core.props),
		...Object.keys(surfaces.core.templates.props)
	];
	for (const name of components) {
		const page = described.get(`export ${name}`);
		if (page === undefined) continue;
		const html = pages.get(page) ?? '';
		if (!/^(parts|templates)\//.test(page)) missing.push(`${name}: no page of its own`);
		for (const [what, pattern] of [
			['live example', /<astro-island/],
			['keyboard map', / id="keyboard"/],
			['host notes', / id="in-a-host"/]
		])
			if (!pattern.test(html)) missing.push(`${name}: no ${what} on ${page}`);
	}
	return missing;
}

/** @returns {import('astro').AstroIntegration} */
export default function kneadDocs() {
	return {
		name: 'knead-docs',
		hooks: {
			'astro:config:setup': ({ updateConfig }) => {
				const values = {
					reference: readReference(),
					pages: docsPages(contents),
					rules: readRules()
				};
				const code = Object.entries(values)
					.map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`)
					.join('\n');
				updateConfig({
					vite: {
						plugins: [
							{
								name: id,
								resolveId: (source) => (source === id ? `\0${id}` : undefined),
								load: (source) => (source === `\0${id}` ? code : undefined)
							},
							{
								name: 'knead-scope-starlight-reset',
								enforce: 'pre',
								transform: (css, file) =>
									/starlight\/dist\/style\/reset\.css$/.test(file.replaceAll('\\', '/'))
										? scopeReset(css)
										: undefined
							}
						]
					}
				});
			},
			'astro:build:done': async ({ dir, logger }) => {
				const site = fileURLToPath(dir);
				if (!existsSync(site)) throw new Error(`No built site in ${site}.`);
				const missing = missingFromSite(site);
				if (missing.length)
					throw new Error(`The docs don't cover the public surface:\n  ${missing.join('\n  ')}`);
				// The same reference for tools, in place of a page each.
				const reference = readReference();
				writeFileSync(`${site}/reference.json`, `${JSON.stringify(reference)}\n`);
				// Which release this is, for the check after a deploy (deploy/docs/deploy.mjs).
				writeFileSync(
					`${site}/version.json`,
					`${JSON.stringify({ version: reference.version })}\n`
				);
				writeFileSync(`${site}/_headers`, siteHeaders());
				await writeMarkdown(site, {
					version: reference.version,
					base: docsBase?.replace(/\/$/, '')
				});
				const named = privateInSite(site);
				if (named.length)
					throw new Error(
						`The docs name the maker's own apps or machines:\n  ${named.join('\n  ')}`
					);
				logger.info(`Every public name has a page (${publicNames().length}).`);
			}
		}
	};
}
