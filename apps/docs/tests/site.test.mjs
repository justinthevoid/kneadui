// The built site (dist/site). Run `bun run build` first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { privateInSite, siteHeaders } from '../integration.mjs';

const site = fileURLToPath(new URL('../dist/site', import.meta.url));
const read = (file) => readFileSync(`${site}/${file}`, 'utf8');

before(() => assert.ok(existsSync(site), 'No built site: run `bun run build` first.'));

test('the dashboard page carries the template in its HTML, as one island', () => {
	const html = read('templates/dashboard/index.html');
	assert.equal(html.match(/<astro-island/g)?.length, 1);
	assert.match(html, /data-knead="dashboard"/);
	assert.equal(html.match(/data-tile="/g)?.length, 5);
	assert.match(html, /\$48,210/);
	assert.match(html, /Harbor Blend/);
	// AD-14: the island reads Knead's attributes from <html>, with no provider around it.
	assert.match(html, /kneadTheme/);
	assert.doesNotMatch(html, /class="knead-theme/);
});

test('the review-desk page carries the template in its HTML, as one island', () => {
	const html = read('templates/review-desk/index.html');
	assert.equal(html.match(/<astro-island/g)?.length, 1);
	assert.match(html, /data-knead="review-desk"/);
	assert.match(html, /Pier, 1 of 3/);
	assert.equal(html.match(/data-item="/g)?.length, 3);
	assert.equal(html.match(/<h1/g)?.length, 1);
});

test('the home page carries the template in its HTML, as one island', () => {
	const html = read('templates/home/index.html');
	assert.equal(html.match(/<astro-island/g)?.length, 1);
	assert.match(html, /data-knead="home"/);
	assert.match(html, /Three things on today/);
	assert.equal(html.match(/<h1/g)?.length, 1);
});

test('the site shows its Knead version, and says it for the check after a deploy', () => {
	const { version } = JSON.parse(
		readFileSync(new URL('../../../packages/core/package.json', import.meta.url), 'utf8')
	);
	assert.ok(read('index.html').includes(`Knead UI ${version}.`));
	assert.deepEqual(JSON.parse(read('version.json')), { version });
});

test("Knead's layers are declared before Starlight's", () => {
	const html = read('templates/dashboard/index.html');
	const css = [...html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[^"]+\.css)"/g)]
		.map(([, href]) => read(href.slice(1)))
		.join('\n');
	// The first mention of a layer fixes its place.
	const first = [...css.matchAll(/@layer ([^{;]+)[{;]/g)]
		.flatMap(([, names]) => names.split(',').map((name) => name.trim()))
		.map((name) => (name.startsWith('starlight') ? 'starlight' : name));
	assert.deepEqual(
		[...new Set(first)].filter((name) => /^(knead\.|starlight)/.test(name)),
		['knead.structure', 'knead.theme', 'knead.host', 'knead.parts', 'starlight']
	);
	assert.match(css, /--knead-font-body/);
});

test('search engines are kept out until the site is public', () => {
	assert.equal(read('_headers'), siteHeaders());
	assert.match(siteHeaders(false), /^\/\*\n(  .+\n)*  X-Robots-Tag: noindex\n/);
	assert.doesNotMatch(siteHeaders(true), /Robots/);
});

test('every page has a Markdown copy without the site around it, and llms.txt lists them', () => {
	const list = read('llms.txt');
	const slugs = [
		...list.matchAll(/\]\([^)]*?\/((?:guides|parts|reference|templates)\/[^)]+)\.md\)/g)
	].map(([, slug]) => slug);
	assert.ok(slugs.length > 60);
	for (const slug of slugs) {
		assert.ok(existsSync(`${site}/${slug}/index.html`), slug);
		const page = read(`${slug}.md`);
		assert.match(page, /^# \S/, slug);
		assert.doesNotMatch(page, /Copy page|Show all the code|astro-island/, slug);
	}
	const button = read('parts/button.md');
	// The example keeps its lines, and the generated reference is there.
	assert.match(button, /```svelte\n<script lang="ts">\n  import \{ Button \}/);
	assert.match(button, /- `busy`/);
	assert.match(button, /- `class` native attribute/);
	assert.match(read('parts/button/index.html'), /href="\/parts\/button\.md"/);
});

test('the gallery shows every part, and the private names are checked in the Markdown too', () => {
	const gallery = read('parts/index.html');
	for (const [, slug] of read('llms.txt').matchAll(/\/(parts\/[^)]+)\.md/g))
		assert.ok(gallery.includes(`href="/${slug}/"`), slug);
	assert.ok(privateInSite(site, ['Harbor Blend']).some((found) => found.startsWith('templates')));
	assert.ok(privateInSite(site, ['Harbor Blend']).some((found) => /\.md: /.test(found)));
});
