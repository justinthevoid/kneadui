// Every built page as Markdown beside it (`/parts/button.md`), and `/llms.txt` that lists them, so
// an agent can read the docs without the site around them. They come from the finished HTML, which
// is where the generated reference is.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';

const text = (node) => node.value ?? (node.children ?? []).map(text).join('');
const classes = (node) => node.properties?.className ?? [];

function find(node, matches) {
	if (matches(node)) return node;
	for (const child of node.children ?? []) {
		const found = find(child, matches);
		if (found) return found;
	}
}

/** What only works or only matters on the page: controls, drawings, live examples, menus. */
const isChrome = (node) =>
	['astro-island', 'button', 'footer', 'link', 'nav', 'script', 'style', 'svg'].includes(
		node.tagName
	) ||
	'dataPagefindIgnore' in (node.properties ?? {}) ||
	classes(node).some((name) =>
		['for-agents', 'knead-example', 'site-footer', 'sl-anchor-link', 'sr-only'].includes(name)
	);

/** Highlighted code as one plain block, with its file's name on a line before it. */
function plainCode(figure) {
	const pre = find(figure, ({ tagName }) => tagName === 'pre');
	const title = find(figure, (node) => classes(node).includes('title'));
	const lines = [];
	(function walk(node) {
		if (classes(node).includes('ec-line')) lines.push(text(node).replace(/\n$/, ''));
		else node.children?.forEach(walk);
	})(pre);
	const element = (tagName, children, properties = {}) => ({
		type: 'element',
		tagName,
		properties,
		children
	});
	const words = (value) => [{ type: 'text', value }];
	const code = element('code', words(`${lines.join('\n')}\n`), {
		className: [`language-${pre.properties.dataLanguage}`]
	});
	const name = title && text(title).trim();
	return [...(name ? [element('p', [element('code', words(name))])] : []), element('pre', [code])];
}

const inline = ['a', 'code', 'em', 'span', 'strong'];

function readable(node) {
	if (!node.children) return node;
	const children = [];
	for (const child of node.children) {
		if (isChrome(child)) continue;
		// Two set apart by the page's styles alone would run together as words.
		if (inline.includes(child.tagName) && inline.includes(children.at(-1)?.tagName))
			children.push({ type: 'text', value: ' ' });
		if (classes(child).includes('expressive-code')) children.push(...plainCode(child));
		else children.push(readable(child));
	}
	return { ...node, children };
}

const parse = unified().use(rehypeParse);
const write = unified()
	.use(rehypeRemark)
	.use(remarkGfm)
	.use(remarkStringify, { bullet: '-', rule: '-' });

/** A built page's title, description and `<main>`, as Markdown. */
export async function pageMarkdown(html) {
	const tree = parse.parse(html);
	const main = find(tree, ({ tagName }) => tagName === 'main');
	if (!main) return;
	const title = find(main, ({ tagName }) => tagName === 'h1');
	const about = find(
		tree,
		({ tagName, properties }) => tagName === 'meta' && properties.name === 'description'
	);
	const body = write.stringify(await write.run({ type: 'root', children: [readable(main)] }));
	return {
		title: title ? text(title).trim() : '',
		description: String(about?.properties.content ?? ''),
		body
	};
}

/**
 * Writes each page's Markdown and `llms.txt` into the built site.
 * @param {string} site The built site's folder.
 * @param {{ version: string, base?: string }} about
 */
export async function writeMarkdown(site, { version, base = '' }) {
	const pages = new Map();
	for (const file of readdirSync(site, { recursive: true }).map(String)) {
		const path = file.replaceAll('\\', '/');
		if (!/(^|\/)index\.html$/.test(path)) continue;
		const page = await pageMarkdown(readFileSync(`${site}/${path}`, 'utf8'));
		if (!page) continue;
		const slug = path.replace(/\/?index\.html$/, '') || 'index';
		writeFileSync(`${site}/${slug}.md`, page.body);
		pages.set(slug, page);
	}
	const home = pages.get('index');
	const section = (name, start) => {
		const lines = [...pages]
			.filter(([slug]) => slug.startsWith(`${start}/`))
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([slug, { title, description }]) => `- [${title}](${base}/${slug}.md): ${description}`);
		return `## ${name}\n\n${lines.join('\n')}\n`;
	};
	const index = [
		`# Knead UI\n\n> ${home?.description}\n\nThis is release ${version}. Start with the [install guide](${base}/guides/install.md). Every prop, type and token is in [reference.json](${base}/reference.json).\n`,
		section('Guides', 'guides'),
		section('Templates', 'templates'),
		section('Parts', 'parts'),
		section('Reference', 'reference')
	];
	writeFileSync(`${site}/llms.txt`, index.join('\n'));
	return pages.size;
}
