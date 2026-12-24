// The build fails when a public name has no page. Run `bun run build` first: the quick checks work
// on a copy of the built site, and the last one runs the real build without a page.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { missingFromSite, privateInSite, privateNames } from '../integration.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const built = path.join(app, 'dist/site');

/** The built pages alone, in a folder the test may change. */
function copyOfSite(context) {
	const folder = mkdtempSync(path.join(tmpdir(), 'knead-site-'));
	context.after(() => rmSync(folder, { recursive: true, force: true }));
	for (const file of readdirSync(built, { recursive: true }).map(String)) {
		if (!file.endsWith('.html')) continue;
		mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
		cpSync(path.join(built, file), path.join(folder, file));
	}
	return folder;
}

test('the built site covers every public name', () => {
	assert.deepEqual(missingFromSite(built), []);
});

test('no built page names the maker’s own apps, hosts or machines', (context) => {
	assert.deepEqual(privateInSite(built), []);
	const site = copyOfSite(context);
	const page = path.join(site, 'parts/switch/index.html');
	const text = readFileSync(page, 'utf8');
	// Made-up names too: only the maker's own copy of the repository holds the real list.
	const names = ['Wren', 'North-Box', ...privateNames];
	for (const name of names) {
		writeFileSync(page, `${text}<p>As in ${name.toUpperCase()}.</p>`);
		assert.deepEqual(
			privateInSite(site, names).map((found) => found.replaceAll('\\', '/')),
			[`parts/switch/index.html: ${name}`]
		);
	}
});

test('the site’s own address may hold a private name, and nothing else may', (context) => {
	const site = copyOfSite(context);
	const page = path.join(site, 'parts/switch/index.html');
	const text = readFileSync(page, 'utf8');
	const base = 'https://wren.example.net:9449';
	const found = () => privateInSite(site, ['Wren'], base);
	writeFileSync(page, `${text}<link rel="canonical" href="${base}/parts/switch/">`);
	assert.deepEqual(found(), []);
	writeFileSync(page, `${text}<p>As in Wren.</p>`);
	assert.equal(found().length, 1);
});

test('a page that goes takes its names with it', (context) => {
	const site = copyOfSite(context);
	rmSync(path.join(site, 'parts/slider'), { recursive: true });
	const missing = missingFromSite(site);
	assert.ok(missing.includes('export Slider: no page'));
	assert.ok(missing.includes('prop Slider.oncommit: no page'));
	assert.ok(!missing.some((name) => name.startsWith('prop Switch.')));
});

test('one name that a page stops describing is enough', (context) => {
	const site = copyOfSite(context);
	const page = path.join(site, 'parts/switch/index.html');
	const text = readFileSync(page, 'utf8');
	assert.match(text, / data-public="prop Switch\.outcome"/);
	writeFileSync(page, text.replace(' data-public="prop Switch.outcome"', ''));
	assert.deepEqual(missingFromSite(site), ['prop Switch.outcome: no page']);
});

test('a part’s page needs its live example, keyboard map and host notes', (context) => {
	const site = copyOfSite(context);
	const page = path.join(site, 'parts/switch/index.html');
	writeFileSync(page, readFileSync(page, 'utf8').replace(' id="keyboard"', ''));
	assert.deepEqual(missingFromSite(site), ['Switch: no keyboard map on parts/switch/']);
});

test('the real build fails without the Slider page', { timeout: 300000 }, () => {
	// A copy beside this folder, so its imports of ../../scripts and the packages still work.
	const copy = path.join(app, '..', `.docs-without-slider-${process.pid}`);
	const modules = path.join(copy, 'node_modules');
	try {
		cpSync(app, copy, {
			recursive: true,
			filter: (from) => !/[\\/](dist|node_modules|\.astro)$/.test(from)
		});
		symlinkSync(path.join(app, 'node_modules'), modules, 'junction');
		rmSync(path.join(copy, 'src/content/docs/parts/slider.mdx'));
		const { status, stdout, stderr } = spawnSync(
			process.execPath,
			[path.join(app, 'node_modules/astro/bin/astro.mjs'), 'build'],
			{ cwd: copy, encoding: 'utf8' }
		);
		const said = `${stdout}${stderr}`;
		assert.notEqual(status, 0, said.slice(-2000));
		assert.match(said, /The docs don't cover the public surface/);
		assert.match(said, /export Slider: no page/);
	} finally {
		// The link first, so nothing can follow it into the real packages.
		unlinkSync(modules);
		rmSync(copy, { recursive: true, force: true });
	}
});
