// The stdio entry end to end, as OpenAI's tunnel client runs it: a separate Node process speaking
// MCP on stdout and logging only to stderr. The widget comes from a temporary file
// (KNEAD_SHOWCASE_WIDGET), so the test doesn't depend on a build.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { partToolName, toolName } from '../server/showcase.ts';
import { readVersion, widgetOf } from '../server/widget.ts';

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../server');
const folder = mkdtempSync(path.join(tmpdir(), 'knead-showcase-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const html = '<!doctype html><title>Knead showcase (stdio test)</title>';
const widgetFile = path.join(folder, 'index.html');
writeFileSync(widgetFile, html);
const expected = widgetOf('showcase', readVersion(), new TextEncoder().encode(html));
const partHtml = '<!doctype html><title>Knead part (stdio test)</title>';
const partFile = path.join(folder, 'part.html');
writeFileSync(partFile, partHtml);
const expectedPart = widgetOf('part', readVersion(), new TextEncoder().encode(partHtml));
const missing = path.join(folder, 'missing.html');

function env(widget: string, part = partFile): Record<string, string> {
	const inherited = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	return {
		...inherited,
		KNEAD_SHOWCASE_WIDGET: widget,
		KNEAD_SHOWCASE_PART: part,
		KNEAD_SHOWCASE_DIAGNOSTIC: path.join(folder, 'missing-diagnostic.html'),
		KNEAD_REVISION: 'c'.repeat(40)
	};
}

async function connect(widget: string, part = partFile) {
	const client = new Client({ name: 'showcase-stdio-test', version: '1.0.0' });
	const transport = new StdioClientTransport({
		command: process.execPath,
		args: [path.join(server, 'stdio.ts')],
		env: env(widget, part),
		stderr: 'pipe'
	});
	let stderr = '';
	transport.stderr?.on('data', (chunk) => (stderr += String(chunk)));
	await client.connect(transport);
	return { client, stderr: () => stderr };
}

test('over stdio: both tools, and the showcase address read as one MCP App document', async () => {
	const { client, stderr } = await connect(widgetFile);
	try {
		const { tools } = await client.listTools();
		assert.deepEqual(
			tools.map((tool) => tool.name),
			[toolName, partToolName]
		);
		assert.deepEqual(tools[1]._meta?.ui, { resourceUri: expectedPart.uri });
		assert.deepEqual(tools[0]._meta?.['openai/ui'], { entrypoints: [{ type: 'global' }] });
		assert.deepEqual(tools[0]._meta?.ui, { resourceUri: expected.uri });

		const opened = await client.callTool({ name: toolName, arguments: {} });
		assert.deepEqual(opened.structuredContent, {
			version: readVersion(),
			advertisedResourceUri: expected.uri,
			serverRevision: 'c'.repeat(40)
		});
		const { contents } = await client.readResource({ uri: expected.uri });
		assert.equal(contents.length, 1);
		assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
		assert.equal('text' in contents[0] ? contents[0].text : undefined, html);
		assert.deepEqual((contents[0]._meta as Record<string, unknown>).ui, {
			csp: {},
			prefersBorder: false
		});
		assert.deepEqual((contents[0]._meta as Record<string, unknown>)['openai/ui'], {
			availableDisplayModes: ['fullscreen'],
			preferredDisplayMode: 'fullscreen'
		});
		const part = await client.readResource({ uri: expectedPart.uri });
		assert.equal('text' in part.contents[0] ? part.contents[0].text : undefined, partHtml);
		const shown = await client.callTool({ name: partToolName, arguments: { part: 'popover' } });
		assert.equal((shown.structuredContent as { part: string }).part, 'popover');
		// Logs went to stderr, as JSON lines.
		assert.match(stderr(), /"event":"showcase.started"/);
	} finally {
		await client.close();
	}
});

test('over stdio with no widgets: it starts, lists no tool and logs why to stderr', async () => {
	const { client, stderr } = await connect(missing, missing);
	try {
		assert.deepEqual((await client.listTools()).tools, []);
		assert.match(stderr(), /"event":"showcase.no-widget"/);
		assert.match(stderr(), /"event":"showcase.no-part"/);
	} finally {
		await client.close();
	}
});

test('the container health check passes with the widget and fails without it', async () => {
	const run = promisify(execFile);
	const check = [path.join(server, 'healthcheck.ts')];
	await run(process.execPath, check, { env: env(widgetFile), timeout: 15000 });
	await assert.rejects(
		run(process.execPath, check, { env: env(missing), timeout: 15000 }),
		(error: { code?: number; stderr?: string }) =>
			error.code === 1 && /showcase tool is not listed/.test(String(error.stderr))
	);
});
