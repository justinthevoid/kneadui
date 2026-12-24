// The docs site's pages as the skill index and the site itself need them: where each part,
// template and guide is described, read from the pages (apps/docs/src/content/docs).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const app = new URL('../apps/docs/', import.meta.url);

/** An address without a slash at the end, or '' while the site has none. */
export function readBase(base) {
	if (base && !/^https:\/\/[^/]+\.[^/]+/.test(base))
		throw new Error(
			`apps/docs/site.json: "${base}" is no public address. Leave it empty until then.`
		);
	return base.replace(/\/+$/, '');
}

/**
 * What apps/docs/site.json says: the site's address, empty until it has one, and whether strangers
 * can open it. Until they can, it sits behind a sign-in (deploy/docs/README.md).
 * @returns {{ base: string, public: boolean }}
 */
export function readSite(site) {
	const base = readBase(site.base);
	if (typeof site.public !== 'boolean')
		throw new Error('apps/docs/site.json needs "public": true or false.');
	if (site.public && !base)
		throw new Error("apps/docs/site.json: the site has no address, so it can't be public.");
	return { base, public: site.public };
}

const site = readSite(JSON.parse(readFileSync(new URL('site.json', app), 'utf8')));

/** The site's address, or ''. */
export const docsBase = site.base;

/** Whether strangers can open the site. */
export const docsPublic = site.public;

/** The parts' groups, in the sidebar's order. A part's page names its own in its frontmatter. */
export const groups = [
	'Set up',
	'Actions and overlays',
	'Choosing and input',
	'Status and feedback',
	'Content and data',
	'Media',
	'Agent tasks'
];

/**
 * @returns The page that holds each component's reference, each group's part pages, the templates'
 *   pages, and the guides in order, with the architecture rules each one explains.
 */
export function docsPages(folder = fileURLToPath(new URL('src/content/docs/', app))) {
	/** @type {Record<string, string>} */
	const components = {};
	/** @type {Record<string, string[]>} */
	const parts = Object.fromEntries(groups.map((group) => [group, []]));
	/** @type {string[]} */
	const templates = [];
	/** @type {{ title: string, description: string, path: string, rules: string[], order: number }[]} */
	const guides = [];
	for (const file of readdirSync(folder, { recursive: true }).map(String).sort()) {
		if (!file.endsWith('.mdx')) continue;
		const text = readFileSync(`${folder}/${file}`, 'utf8');
		const slug = file.replaceAll('\\', '/').replace(/(^|\/)index\.mdx$|\.mdx$/, '');
		const path = slug ? `/${slug}/` : '/';
		const front = (/** @type {string} */ key) =>
			text.match(new RegExp(`^${key}: '?(.+?)'?\r?$`, 'm'))?.[1] ?? '';
		for (const [, name] of text.matchAll(/<Reference of="(\w+)"/g)) components[name] = path;
		if (path.startsWith('/templates/')) templates.push(slug);
		if (path.startsWith('/parts/')) {
			const group = parts[front('group')];
			if (!group) throw new Error(`${file} needs a group: ${groups.join(', ')}.`);
			group.push(slug);
		}
		if (path.startsWith('/guides/'))
			guides.push({
				title: front('title'),
				description: front('description'),
				path,
				rules: [...text.matchAll(/<Rule id="(AD-\d+)"/g)].map(([, id]) => id),
				order: Number(front('order'))
			});
	}
	guides.sort((a, b) => a.order - b.order);
	return { components, parts, templates, guides: guides.map(({ order: _, ...guide }) => guide) };
}
