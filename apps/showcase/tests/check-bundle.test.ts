// The widget bundle check (R2, C3): one file under 5 MiB that fetches nothing.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { bundleProblems, limit } from '../scripts/check-bundle.mjs';

const problems = (html: string, bytes = html.length): string[] => bundleProblems(html, bytes);
const page = (head: string, body = '') =>
	`<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

test('an inlined bundle passes, whatever its code and data URIs say', () => {
	const html = page(
		'<script type="module">const s = "<script src=x>"; fetch("url(https://x)"); /* @import */</script>' +
			'<style>.a { background: url(data:image/png;base64,AAAA); } .b { fill: url(#g); }</style>',
		'<img src="data:image/svg+xml,%3Csvg%2F%3E" alt="">'
	);
	assert.deepEqual(problems(html), []);
});

test('inline links, SVG fragments, page links and data: image-sets pass', () => {
	const html = page(
		'<link rel="icon" href="data:image/svg+xml,%3Csvg%2F%3E">' +
			'<style>.a { background: image-set("data:image/png;base64,AAAA" 1x, url(data:image/png;base64,BBBB) 2x); }</style>',
		'<svg><use href="#mark"></use><use xlink:href="#mark"></use><image href="data:image/png;base64,AAAA"></image></svg>' +
			'<a href="https://example.com/docs">Docs</a><object data="data:image/svg+xml,%3Csvg%2F%3E"></object>' +
			'<div data-field="theme" data-src="x.png">dark</div>'
	);
	assert.deepEqual(problems(html), []);
});

test('fetches from SVG hrefs, object data and image-set strings are named', () => {
	const html = page(
		'<style>.a { background: image-set("hero.png" 1x, "hero@2x.png" 2x); }</style>',
		'<svg><image href="https://cdn.example/a.png"></image><use xlink:href="sprite.svg#mark"></use></svg>' +
			'<object data="./chart.svg"></object>'
	);
	assert.deepEqual(problems(html), [
		'loads "https://cdn.example/a.png" from outside the bundle (<image href>)',
		'loads "sprite.svg#mark" from outside the bundle (<use xlink:href>)',
		'loads "./chart.svg" from outside the bundle (<object data>)',
		'CSS fetches image-set("hero.png")',
		'CSS fetches image-set("hero@2x.png")'
	]);
});

test('each outside reference is named', () => {
	const html = page(
		'<script src="https://cdn.example/app.js"></script>' +
			'<link rel="stylesheet" href="./app.css">' +
			'<style>@import "fonts.css"; .a { background: url("https://cdn.example/a.png"); }</style>',
		'<img src="/logo.png" alt=""><div style="background: url(./b.png)"></div>'
	);
	const found = problems(html);
	assert.equal(found.length, 6, found.join('\n'));
	assert.match(found[0], /loads a script from outside the bundle/);
	assert.match(found[1], /links a file from outside the bundle/);
	assert.match(found[2], /loads "\/logo.png" from outside the bundle/);
	assert.ok(
		found.some((problem) => /CSS fetches url\("https:\/\/cdn.example\/a.png"\)/.test(problem))
	);
	assert.ok(found.some((problem) => /CSS fetches url\(\.\/b.png\)/.test(problem)));
	assert.ok(
		found.some((problem) => /CSS imports another stylesheet: @import "fonts.css";/.test(problem))
	);
});

test('a bundle over 5 MiB is named', () => {
	assert.deepEqual(problems(page(''), limit + 1), ['5.00 MiB, over the 5 MiB limit']);
	assert.deepEqual(problems(page(''), limit), []);
});

test('the command exits 1 naming the reason, and 0 for a clean folder', async () => {
	const run = promisify(execFile);
	const script = path.resolve(
		path.dirname(fileURLToPath(import.meta.url)),
		'../scripts/check-bundle.mjs'
	);
	const root = mkdtempSync(path.join(tmpdir(), 'knead-bundle-'));
	after(() => rmSync(root, { recursive: true, force: true }));

	const clean = path.join(root, 'clean');
	mkdirSync(clean);
	writeFileSync(path.join(clean, 'index.html'), page('<script type="module">1</script>'));
	const ok = await run(process.execPath, [script, clean]);
	assert.match(ok.stdout, /one file, nothing fetched/);

	const outside = path.join(root, 'outside');
	mkdirSync(outside);
	writeFileSync(path.join(outside, 'index.html'), page('<script src="./app.js"></script>'));
	writeFileSync(path.join(outside, 'app.js'), '');
	await assert.rejects(
		run(process.execPath, [script, outside]),
		(error: { code?: number; stderr?: string }) => {
			assert.equal(error.code, 1);
			assert.match(String(error.stderr), /more than one file \(app\.js\)/);
			assert.match(String(error.stderr), /loads a script from outside the bundle/);
			return true;
		}
	);

	const big = path.join(root, 'big');
	mkdirSync(big);
	writeFileSync(path.join(big, 'index.html'), page('', 'x'.repeat(limit + 1)));
	await assert.rejects(run(process.execPath, [script, big]), /over the 5 MiB limit/);
});
