// The widget bundle check (R2, C3): the widget builds to one HTML file under 5 MiB with everything
// inlined, so a host loads it whole under an empty CSP and it fetches nothing. Run by
// `bun run build` after `vite build`; exits 1 naming each reason.
//
//   node scripts/check-bundle.mjs [path/to/widget folder]   (default: dist/widget)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const limit = 5 * 1024 * 1024;

/** A reference that stays inside the bundle: a data: URI or a fragment. */
const inside = (/** @type {string} */ reference) => /^\s*['"]?\s*(?:data:|#)/i.test(reference);

/** Each `<style>` body and `style="..."` attribute in the HTML, script bodies left out. */
function styles(/** @type {string} */ html) {
	const found = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]);
	for (const tag of html.matchAll(/<[a-z][^>]*>/gi)) {
		for (const attribute of tag[0].matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
			found.push(attribute[1] ?? attribute[2]);
	}
	return found;
}

/**
 * The body of each `image-set(...)` (or `-webkit-image-set(...)`) in the CSS, matched to its closing
 * parenthesis, with any `url(...)` inside taken out (the url() check reads those).
 * @param {string} css
 */
function imageSets(css) {
	const bodies = [];
	for (const match of css.matchAll(/image-set\(/gi)) {
		const open = /** @type {number} */ (match.index) + match[0].length;
		let depth = 1;
		let end = open;
		for (; end < css.length && depth > 0; end++) {
			if (css[end] === '(') depth++;
			if (css[end] === ')') depth--;
		}
		bodies.push(css.slice(open, end - 1).replace(/\burl\([^)]*\)/gi, ''));
	}
	return bodies;
}

/**
 * Every reason the bundle fails, in words: its size, and each outside reference: any attribute a
 * browser fetches from (`src`, `srcset`, `poster`, `data`, and `href` or `xlink:href` on any tag
 * but `<a>`) that isn't a data: URI or a fragment, and any `url()`, `image-set()` string or
 * `@import` in its CSS. Inline script bodies are not read: they are code, not references.
 * @param {string} html
 * @param {number} bytes
 * @returns {string[]}
 */
export function bundleProblems(html, bytes) {
	const problems = [];
	if (bytes > limit) problems.push(`${(bytes / 1024 / 1024).toFixed(2)} MiB, over the 5 MiB limit`);
	// Script and style bodies are left out of the tag scan, so code and CSS text never match it.
	const markup = html
		.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>')
		.replace(/(<style\b[^>]*>)[\s\S]*?<\/style>/gi, '$1</style>');
	for (const tag of markup.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi)) {
		const name = tag[1].toLowerCase();
		const attributes = tag[0];
		// Every attribute the browser fetches from; a link's href only when a person follows it.
		for (const fetched of attributes.matchAll(
			/\s(src|srcset|poster|data|href|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi
		)) {
			const attribute = fetched[1].toLowerCase();
			if (name === 'a' && (attribute === 'href' || attribute === 'xlink:href')) continue;
			if (inside(fetched[2])) continue;
			if (name === 'script' && attribute === 'src')
				problems.push(`loads a script from outside the bundle: ${attributes}`);
			else if (name === 'link' && attribute === 'href')
				problems.push(`links a file from outside the bundle: ${attributes}`);
			else problems.push(`loads ${fetched[2]} from outside the bundle (<${name} ${attribute}>)`);
		}
	}
	for (const css of styles(html)) {
		const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
		for (const url of plain.matchAll(/\burl\(\s*([^)]*)\)/gi))
			if (!inside(url[1])) problems.push(`CSS fetches url(${url[1]})`);
		// image-set() also takes bare strings, which it fetches like url().
		for (const set of imageSets(plain))
			for (const string of set.matchAll(/"[^"]*"|'[^']*'/g))
				if (!inside(string[0])) problems.push(`CSS fetches image-set(${string[0]})`);
		for (const rule of plain.matchAll(/@import\b[^;]*;?/gi))
			problems.push(`CSS imports another stylesheet: ${rule[0].trim()}`);
	}
	return problems;
}

/**
 * Checks a built widget folder: exactly one file, index.html, that passes bundleProblems.
 * @param {string} folder
 * @returns {{ problems: string[], bytes: number }}
 */
export function checkFolder(folder) {
	let files;
	try {
		files = readdirSync(folder);
	} catch {
		return { problems: [`${folder} isn't built; run vite build`], bytes: 0 };
	}
	const problems = [];
	const extra = files.filter((file) => file !== 'index.html');
	if (extra.length > 0) problems.push(`more than one file (${extra.join(', ')})`);
	if (!files.includes('index.html')) return { problems: [...problems, 'no index.html'], bytes: 0 };
	const file = path.join(folder, 'index.html');
	const bytes = statSync(file).size;
	problems.push(...bundleProblems(readFileSync(file, 'utf8'), bytes));
	return { problems, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const folder = path.resolve(process.argv[2] ?? path.join(here, '../dist/widget'));
	const { problems, bytes } = checkFolder(folder);
	if (problems.length > 0) {
		console.error(`The widget bundle failed the check in ${problems.length} place(s):`);
		for (const problem of problems) console.error(`  ${problem}`);
		process.exit(1);
	}
	console.log(`Widget bundle: ${(bytes / 1024).toFixed(0)} KiB, one file, nothing fetched.`);
}
