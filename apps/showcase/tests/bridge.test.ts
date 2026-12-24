// The stdio-to-HTTP bridge (bridge.ts), as Claude desktop runs it: a separate Node process given the
// URL, speaking MCP on stdout, passing each message to the HTTP entry and back. The HTTP entry runs
// in this process on a port the system picks, with in-memory widgets, so nothing needs a build.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { createServer as createTcpServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createShowcaseHttpServer } from '../server/http-server.ts';
import { partToolName, toolName } from '../server/showcase.ts';
import { readVersion, widgetOf } from '../server/widget.ts';

const bridge = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../server/bridge.ts');
const version = readVersion();
const html = '<!doctype html><title>Knead showcase (bridge test)</title>';
const widget = widgetOf('showcase', version, new TextEncoder().encode(html));
const part = widgetOf(
	'part',
	version,
	new TextEncoder().encode('<!doctype html><title>Part</title>')
);

const open: Server[] = [];
after(() => {
	for (const running of open) {
		running.closeAllConnections();
		running.close();
	}
});

/** The HTTP entry; `versions` collects each request's MCP-Protocol-Version header. */
async function startHttp(versions: (string | undefined)[] = []): Promise<string> {
	const http = createShowcaseHttpServer({ version, widget, part, log: () => {}, hosts: [] });
	http.prependListener('request', (req) => {
		const header = req.headers['mcp-protocol-version'];
		if (req.method === 'POST') versions.push(Array.isArray(header) ? header[0] : header);
	});
	http.listen(0, '127.0.0.1');
	await once(http, 'listening');
	open.push(http);
	return `http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`;
}

/** A loopback URL nobody listens on. */
async function deadUrl(): Promise<string> {
	const probe = createTcpServer();
	probe.listen(0, '127.0.0.1');
	await once(probe, 'listening');
	const { port } = probe.address() as AddressInfo;
	await new Promise((resolve) => probe.close(resolve));
	return `http://127.0.0.1:${port}/mcp`;
}

for (const [era, options] of [
	['2025-era (as Claude desktop)', {}],
	['2026-07-28', { versionNegotiation: { mode: { pin: '2026-07-28' } } }]
] as const) {
	test(`${era}: a client over stdio through the bridge lists the tools and reads the widget`, async () => {
		const url = await startHttp();
		const client = new Client({ name: 'showcase-bridge-test', version: '1.0.0' }, options);
		const transport = new StdioClientTransport({
			command: process.execPath,
			args: [bridge, url],
			stderr: 'pipe'
		});
		let stderr = '';
		transport.stderr?.on('data', (chunk) => (stderr += String(chunk)));
		await client.connect(transport);
		try {
			const { tools } = await client.listTools();
			assert.deepEqual(
				tools.map((tool) => tool.name),
				[toolName, partToolName]
			);
			assert.deepEqual(tools[0]._meta?.ui, { resourceUri: widget.uri });
			assert.deepEqual(tools[1]._meta?.ui, { resourceUri: part.uri });
			const { contents } = await client.readResource({ uri: widget.uri });
			assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
			assert.equal('text' in contents[0] ? contents[0].text : undefined, html);
			const old = await client.readResource({ uri: 'ui://knead/0.0.9/showcase/sha256-old' });
			assert.equal('text' in old.contents[0] ? old.contents[0].text : undefined, html);
			assert.match(stderr, /"event":"bridge.started"/);
		} finally {
			await client.close();
		}
	});
}

/** The bridge as a raw process: write JSON-RPC lines, collect the lines it answers. */
function rawBridge(url: string) {
	const child = spawn(process.execPath, [bridge, url], { stdio: ['pipe', 'pipe', 'pipe'] });
	const lines: Record<string, unknown>[] = [];
	let buffered = '';
	let stderr = '';
	child.stdout.setEncoding('utf8');
	child.stdout.on('data', (chunk: string) => {
		buffered += chunk;
		for (let end = buffered.indexOf('\n'); end !== -1; end = buffered.indexOf('\n')) {
			const line = buffered.slice(0, end).trim();
			buffered = buffered.slice(end + 1);
			if (line) lines.push(JSON.parse(line));
		}
	});
	child.stderr.setEncoding('utf8');
	child.stderr.on('data', (chunk: string) => (stderr += chunk));
	const send = (message: Record<string, unknown>) =>
		child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
	async function reply(id: unknown, within = 10000) {
		const until = Date.now() + within;
		for (;;) {
			const found = lines.find((line) => line.id === id);
			if (found) return found;
			if (Date.now() > until) assert.fail(`no reply to ${String(id)}; stderr: ${stderr}`);
			if (child.exitCode !== null) assert.fail(`the bridge exited: ${stderr}`);
			await new Promise((resolve) => setTimeout(resolve, 20));
		}
	}
	return { child, send, reply, stderr: () => stderr };
}

test('a 2025-06-18 handshake through the bridge: later requests carry the settled version', async () => {
	const versions: (string | undefined)[] = [];
	const url = await startHttp(versions);
	const { child, send, reply } = rawBridge(url);
	try {
		send({
			id: 1,
			method: 'initialize',
			params: {
				protocolVersion: '2025-06-18',
				capabilities: {},
				clientInfo: { name: 'claude-ai', version: '1' }
			}
		});
		const started = (await reply(1)) as { result?: { protocolVersion?: string } };
		assert.equal(started.result?.protocolVersion, '2025-06-18');
		send({ method: 'notifications/initialized' });
		send({ id: 'list', method: 'tools/list' });
		const listed = (await reply('list')) as { result?: { tools?: { name: string }[] } };
		assert.deepEqual(
			listed.result?.tools?.map((tool) => tool.name),
			[toolName, partToolName]
		);
		// initialize goes without the header; initialized and tools/list carry the settled version.
		assert.deepEqual(versions, [undefined, '2025-06-18', '2025-06-18']);
	} finally {
		child.stdin.end();
		await once(child, 'exit');
	}
});

test('with the server down, each request is answered with an error naming the URL; stdin end exits', async () => {
	const url = await deadUrl();
	const { child, send, reply } = rawBridge(url);
	send({
		id: 1,
		method: 'initialize',
		params: {
			protocolVersion: '2025-06-18',
			capabilities: {},
			clientInfo: { name: 't', version: '1' }
		}
	});
	send({ id: 2, method: 'tools/list' });
	for (const id of [1, 2]) {
		const answer = (await reply(id)) as { error?: { code?: number; message?: string } };
		assert.equal(answer.error?.code, -32000);
		assert.ok(answer.error?.message?.includes(url), String(answer.error?.message));
	}
	// Still running: a later request is answered too.
	send({ id: 3, method: 'tools/list' });
	assert.ok(((await reply(3)) as { error?: unknown }).error);
	assert.equal(child.exitCode, null);

	child.stdin.end();
	const [code] = await once(child, 'exit');
	assert.equal(code, 0);
});

test('without a URL, or with plain http to another host, it exits 1 with usage on stderr', async () => {
	const run = promisify(execFile);
	for (const args of [[], ['http://example.com/mcp'], ['not a url'], ['https://a/mcp', 'extra']])
		await assert.rejects(
			run(process.execPath, [bridge, ...args], { timeout: 15000 }),
			(error: { code?: number; stderr?: string }) =>
				error.code === 1 && /usage: knead-showcase-bridge/.test(String(error.stderr)),
			JSON.stringify(args)
		);
});
