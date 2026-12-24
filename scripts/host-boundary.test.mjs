// The host boundary (AD-5): only @kneadui/host imports @modelcontextprotocol/ext-apps in frame
// code, and nothing outside it reads ChatGPT's window.openai. The showcase server may use
// ext-apps' server helpers (@modelcontextprotocol/ext-apps/server), which never run in a frame.
// Test folders are left out: the stub host there plays the host's side with ext-apps' AppBridge.
// Nothing anywhere, the host package and tests included, imports @openai/mcp-extensions/app:
// Knead reaches ChatGPT's additions through ext-apps and window.openai, in @kneadui/host.
// Telegram's WebApp is @kneadui/host's alone too, and nothing at all loads Telegram's script.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Folders never scanned: dependencies, build output, generated files and tests. */
const skipped = new Set([
	'node_modules',
	'dist',
	'build',
	'.svelte-kit',
	'tests',
	'test-results',
	'evidence'
]);
/** Never scanned, even for the import banned everywhere: dependencies and generated files. */
const generated = new Set([
	'node_modules',
	'dist',
	'build',
	'.svelte-kit',
	'test-results',
	'evidence'
]);
/** Where ext-apps' server helpers are allowed: server code, which never runs in a frame. */
const serverFolders = ['apps/showcase/server'];

const importPattern =
	/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](@modelcontextprotocol\/ext-apps(?:\/[^'"]*)?)['"]/g;
/** OpenAI's MCP Apps extension SDK for frames, banned everywhere. */
const extensionPattern =
	/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](@openai\/mcp-extensions\/app(?:\/[^'"]*)?)['"]/g;

/**
 * Each import of @openai/mcp-extensions/app in one source, as "<file>: <what>". No file is exempt.
 * @param {string} file the path from the repository root, with forward slashes
 * @param {string} source
 */
export function extensionLeaks(file, source) {
	return [...source.matchAll(extensionPattern)].map((match) => `${file}: imports ${match[1]}`);
}

/** window.openai in any spelling: dotted or bracketed, optionally chained, through a cast, or destructured. */
const openaiPatterns = [
	/\b(?:window|globalThis|self)\s*(?:\?\.|\.)\s*openai\b/,
	/\b(?:window|globalThis|self)\s*(?:\?\.)?\s*\[\s*['"`]openai['"`]\s*\]/,
	/\b(?:window|globalThis|self)\b[^\n;]*?\)\s*(?:\?\.|\.)\s*openai\b/,
	/\{[^{}]*\bopenai\b[^{}]*\}\s*=\s*(?:window|globalThis|self)\b/
];

/** Telegram's globals, in the same spellings, and the address of its script. */
const telegramPatterns = openaiPatterns.map(
	(pattern) =>
		new RegExp(pattern.source.replaceAll('openai', 'Telegram(?:WebviewProxy|GameProxy)?'))
);
const telegramScript = /telegram\.org\/js\//;

/**
 * Each problem in one source, as "<file>: <what>".
 * @param {string} file the path from the repository root, with forward slashes
 * @param {string} source
 */
export function boundaryLeaks(file, source) {
	if (file.startsWith('packages/host/')) return [];
	const server = serverFolders.some((folder) => file.startsWith(`${folder}/`));
	const found = [];
	for (const match of source.matchAll(importPattern)) {
		if (server && match[1] === '@modelcontextprotocol/ext-apps/server') continue;
		found.push(`${file}: imports ${match[1]}`);
	}
	if (openaiPatterns.some((pattern) => pattern.test(source)))
		found.push(`${file}: reads window.openai`);
	if (telegramPatterns.some((pattern) => pattern.test(source)))
		found.push(`${file}: reads window.Telegram`);
	return found;
}

/** Every source file (scripts, components, HTML pages) under packages/ and apps/, from the root. */
function sources(dir = root, relative = '', skip = skipped) {
	return readdirSync(dir).flatMap((name) => {
		if (skip.has(name)) return [];
		const file = path.join(dir, name);
		const rel = relative ? `${relative}/${name}` : name;
		if (statSync(file).isDirectory()) return sources(file, rel, skip);
		return /\.(svelte|html|[cm]?[jt]s)$/.test(name) ? [rel] : [];
	});
}

const scanned = (skip = skipped) =>
	['packages', 'apps']
		.filter((folder) => existsSync(path.join(root, folder)))
		.flatMap((folder) => sources(path.join(root, folder), folder, skip));

test('nothing anywhere imports @openai/mcp-extensions/app, tests and the host package included', () => {
	const files = scanned(generated);
	assert.ok(files.includes('packages/host/src/lib/mcp-apps.svelte.ts'), 'the scan reads host');
	assert.ok(files.includes('apps/showcase/tests/harness/main.ts'), 'the scan reads tests');
	const leaks = files.flatMap((file) =>
		extensionLeaks(file, readFileSync(path.join(root, file), 'utf8'))
	);
	assert.deepEqual(leaks, []);
});

test('the extension guard names every import of it, wherever it is', () => {
	const leaky = [
		"import { App } from '@openai/mcp-extensions/app';",
		'import { useWidgetState } from "@openai/mcp-extensions/app/react";',
		"const sdk = await import('@openai/mcp-extensions/app');",
		"const sdk = require('@openai/mcp-extensions/app');"
	].join('\n');
	assert.deepEqual(extensionLeaks('packages/host/src/lib/x.ts', leaky), [
		'packages/host/src/lib/x.ts: imports @openai/mcp-extensions/app',
		'packages/host/src/lib/x.ts: imports @openai/mcp-extensions/app/react',
		'packages/host/src/lib/x.ts: imports @openai/mcp-extensions/app',
		'packages/host/src/lib/x.ts: imports @openai/mcp-extensions/app'
	]);
	// Other OpenAI packages, and the name in prose, are not the frame SDK.
	const fine =
		"import { tool } from '@openai/mcp-extensions/server';\n// not @openai/mcp-extensions/app";
	assert.deepEqual(extensionLeaks('apps/showcase/tests/x.ts', fine), []);
});

test('only @kneadui/host imports ext-apps in frame code, and nothing reads window.openai', () => {
	const files = scanned();
	assert.ok(
		files.includes('packages/host/src/lib/mcp-apps.svelte.ts'),
		'the scan found the adapter'
	);
	assert.ok(files.includes('apps/showcase/widget/main.ts'), 'the scan found the widget');
	assert.ok(files.includes('apps/showcase/widget/index.html'), 'the scan reads HTML pages');
	const leaks = files.flatMap((file) =>
		boundaryLeaks(file, readFileSync(path.join(root, file), 'utf8'))
	);
	assert.deepEqual(leaks, []);
});

test("nothing loads Telegram's script, the host package included", () => {
	const loads = scanned().filter((file) =>
		telegramScript.test(readFileSync(path.join(root, file), 'utf8'))
	);
	assert.deepEqual(loads, []);
	assert.match('<script src="https://telegram.org/js/telegram-web-app.js">', telegramScript);
});

test("Telegram's globals are the host package's alone", () => {
	for (const line of [
		'const app = window.Telegram?.WebApp;',
		"const app = globalThis['Telegram'];",
		'const { Telegram } = window;',
		'window.TelegramWebviewProxy?.postEvent(name, json);'
	]) {
		assert.deepEqual(boundaryLeaks('packages/core/src/lib/x.ts', line), [
			'packages/core/src/lib/x.ts: reads window.Telegram'
		]);
		assert.deepEqual(boundaryLeaks('packages/host/src/lib/telegram-webview.ts', line), []);
	}
	assert.deepEqual(boundaryLeaks('packages/core/src/lib/x.ts', 'window.telegram = {};'), []);
});

test('the guard names each file that reaches past the host package', () => {
	const leaky = [
		"import { App } from '@modelcontextprotocol/ext-apps';",
		'import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";',
		"const react = await import('@modelcontextprotocol/ext-apps/react');",
		'const state = window.openai?.widgetState;',
		"const host = globalThis['openai'];",
		'const host = (window as unknown as { openai?: Host }).openai;',
		'const state = window?.openai;',
		'const host = globalThis?.openai;',
		'const host = self?.openai?.widgetState;',
		"const host = window?.['openai'];",
		'const { openai } = window;',
		'const { openai: host, innerWidth } = globalThis;',
		'let { openai } = self;',
		'const host = (globalThis as Host)?.openai;'
	];
	assert.deepEqual(
		boundaryLeaks('apps/showcase/widget/Leaky.svelte', leaky.slice(0, 4).join('\n')),
		[
			'apps/showcase/widget/Leaky.svelte: imports @modelcontextprotocol/ext-apps',
			'apps/showcase/widget/Leaky.svelte: imports @modelcontextprotocol/ext-apps/app-bridge',
			'apps/showcase/widget/Leaky.svelte: imports @modelcontextprotocol/ext-apps/react',
			'apps/showcase/widget/Leaky.svelte: reads window.openai'
		]
	);
	for (const line of leaky.slice(4))
		assert.deepEqual(boundaryLeaks('packages/core/src/lib/x.ts', line), [
			'packages/core/src/lib/x.ts: reads window.openai'
		]);

	const helpers = "import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';";
	assert.deepEqual(boundaryLeaks('apps/showcase/server/showcase.ts', helpers), []);
	assert.deepEqual(boundaryLeaks('apps/showcase/widget/main.ts', helpers), [
		'apps/showcase/widget/main.ts: imports @modelcontextprotocol/ext-apps/server'
	]);
	assert.deepEqual(boundaryLeaks('apps/showcase/server/showcase.ts', leaky[0]), [
		'apps/showcase/server/showcase.ts: imports @modelcontextprotocol/ext-apps'
	]);
	assert.deepEqual(boundaryLeaks('packages/host/src/lib/mcp-apps.svelte.ts', leaky.join('\n')), []);

	// An inline script in a page counts too.
	const page = '<script type="module">\n\tconsole.log(window?.openai);\n</script>';
	assert.deepEqual(boundaryLeaks('apps/showcase/widget/index.html', page), [
		'apps/showcase/widget/index.html: reads window.openai'
	]);
	// Names that only contain the word are fine.
	const fine = 'const openaiNote = myWindow.openai;\nconst { width } = window;';
	assert.deepEqual(boundaryLeaks('apps/showcase/widget/Fine.svelte', fine), []);
});
