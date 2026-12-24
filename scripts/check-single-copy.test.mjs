// The single-copy check (AD-10) passes on one copy each and fails, naming the package and its
// versions, on a second copy of svelte, bits-ui or a @kneadui package. Its sibling check (AD-3)
// fails, naming them, when the @kneadui workspace packages differ in version or link other than
// through workspace:*.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-single-copy.mjs');

/** A bun.lock-shaped JSONC fixture with the given "name@version" package entries. */
function runOn(entries) {
	const dir = mkdtempSync(path.join(tmpdir(), 'knead-single-copy-'));
	try {
		const packages = Object.fromEntries(
			entries.map((id, i) => [`pkg-${i}`, [id, '', {}, 'sha512-x']])
		);
		const lock = `{\n  // bun.lock is JSONC\n  "lockfileVersion": 1,\n  "packages": ${JSON.stringify(packages, null, 2)},\n}\n`;
		const file = path.join(dir, 'bun.lock');
		writeFileSync(file, lock);
		return spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('one copy each of the guarded packages passes', () => {
	const run = runOn(['svelte@5.57.2', 'bits-ui@2.21.0', '@kneadui/core@0.1.0', 'esbuild@0.25.0']);
	assert.equal(run.status, 0, run.stderr);
});

test('a second svelte or @kneadui version fails and names it', () => {
	const run = runOn([
		'svelte@5.57.2',
		'svelte@5.40.0',
		'@kneadui/core@0.1.0',
		'@kneadui/core@0.2.0'
	]);
	assert.equal(run.status, 1);
	assert.match(run.stderr, /svelte: 5\.40\.0, 5\.57\.2/);
	assert.match(run.stderr, /@kneadui\/core: 0\.1\.0, 0\.2\.0/);
});

test('a version holding another @ is read by its first @', () => {
	const run = runOn(['@kneadui/core@0.1.0', '@kneadui/core@github:x/y#git@abc']);
	assert.equal(run.status, 1);
	assert.match(run.stderr, /@kneadui\/core: 0\.1\.0, github:x\/y#git@abc/);
});

test('an unterminated comment fails instead of looping', () => {
	const dir = mkdtempSync(path.join(tmpdir(), 'knead-single-copy-'));
	try {
		const file = path.join(dir, 'bun.lock');
		writeFileSync(file, '{ "lockfileVersion": 1, /* never closed "packages": {} }');
		const run = spawnSync(process.execPath, [script, file], { encoding: 'utf8', timeout: 10000 });
		assert.equal(run.status, 1, run.stderr);
		assert.match(run.stderr, /never ends/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('two versions of an unguarded package are allowed', () => {
	const run = runOn(['esbuild@0.25.0', 'esbuild@0.24.0', 'svelte@5.57.2']);
	assert.equal(run.status, 0, run.stderr);
});

/**
 * A workspace fixture: a lockfile with one svelte copy, a root manifest with the given
 * workspaces, and a package.json per entry of `packages` ({ "packages/core": {...} }).
 */
function runOnWorkspace(packages) {
	const dir = mkdtempSync(path.join(tmpdir(), 'knead-siblings-'));
	try {
		const lock = `{\n  "lockfileVersion": 1,\n  "packages": { "svelte": ["svelte@5.57.2", "", {}, "sha512-x"] },\n}\n`;
		writeFileSync(path.join(dir, 'bun.lock'), lock);
		const root = { name: 'workspace', private: true, workspaces: ['packages/*', 'apps/*'] };
		writeFileSync(path.join(dir, 'package.json'), JSON.stringify(root));
		for (const [relative, manifest] of Object.entries(packages)) {
			mkdirSync(path.join(dir, relative), { recursive: true });
			writeFileSync(path.join(dir, relative, 'package.json'), JSON.stringify(manifest));
		}
		return spawnSync(process.execPath, [script, path.join(dir, 'bun.lock')], { encoding: 'utf8' });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const core = { name: '@kneadui/core', version: '0.1.0-next.0' };
const theme = { name: '@kneadui/theme-knead', version: '0.1.0-next.0' };

test('siblings at one version, linked through workspace:*, pass', () => {
	const run = runOnWorkspace({
		'packages/core': core,
		'packages/theme-knead': theme,
		'apps/lab': {
			name: 'knead-lab',
			version: '0.0.0',
			dependencies: { '@kneadui/core': 'workspace:*', '@kneadui/theme-knead': 'workspace:*' }
		}
	});
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /share 0\.1\.0-next\.0/);
});

test('a @kneadui package at another version fails and names both', () => {
	const run = runOnWorkspace({
		'packages/core': core,
		'packages/theme-knead': { ...theme, version: '0.2.0' }
	});
	assert.equal(run.status, 1);
	assert.match(run.stderr, /@kneadui\/core 0\.1\.0-next\.0, @kneadui\/theme-knead 0\.2\.0/);
});

test('a private @kneadui app may keep its own version', () => {
	const run = runOnWorkspace({
		'packages/core': core,
		'packages/theme-knead': theme,
		'apps/showcase': { name: '@kneadui/showcase', version: '0.0.9', private: true }
	});
	assert.equal(run.status, 0, run.stderr);
});

test('a sibling dependency or peer that is not workspace:* fails and names it', () => {
	const run = runOnWorkspace({
		'packages/core': core,
		'packages/theme-knead': { ...theme, peerDependencies: { '@kneadui/core': '^0.1.0-next.0' } },
		'apps/lab': { name: 'knead-lab', devDependencies: { '@kneadui/theme-knead': '0.1.0-next.0' } }
	});
	assert.equal(run.status, 1);
	assert.match(
		run.stderr,
		/packages\/theme-knead\/package\.json peerDependencies @kneadui\/core: \^0\.1\.0-next\.0/
	);
	assert.match(run.stderr, /apps\/lab\/package\.json devDependencies @kneadui\/theme-knead/);
});
