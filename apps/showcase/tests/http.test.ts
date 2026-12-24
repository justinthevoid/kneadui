// The HTTP entry (http-server.ts, http.ts): the same tools and widgets as stdio, to 2025-era and
// 2026-07-28 clients, only at /mcp, and only for an allowed Host, X-Forwarded-Host and Origin.
// Servers listen on a port the system picks; the widget is built in memory or, for the entry
// process, read from temporary files (KNEAD_SHOWCASE_WIDGET, KNEAD_SHOWCASE_PART), so nothing
// needs a build.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createShowcaseHttpServer, parseHosts } from '../server/http-server.ts';
import { partResourceMeta, partToolName, resourceMeta, toolName } from '../server/showcase.ts';
import { readVersion, widgetOf, type Widget } from '../server/widget.ts';

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../server');
const version = readVersion();
const html = '<!doctype html><title>Knead showcase (http test)</title>';
const widget = widgetOf('showcase', version, new TextEncoder().encode(html));
const partHtml = '<!doctype html><title>Knead part (http test)</title>';
const part = widgetOf('part', version, new TextEncoder().encode(partHtml));
const magicDns = 'server.example.com';

const folder = mkdtempSync(path.join(tmpdir(), 'knead-showcase-http-'));
after(() => rmSync(folder, { recursive: true, force: true }));

const open: Server[] = [];
after(() => {
	for (const running of open) {
		running.closeAllConnections();
		running.close();
	}
});

async function start(
	options: { widget?: Widget | null; part?: Widget | null; hosts?: string[]; logs?: string[] } = {}
) {
	const logs = options.logs ?? [];
	const http = createShowcaseHttpServer({
		version,
		widget: options.widget === undefined ? widget : options.widget,
		part: options.part === undefined ? part : options.part,
		log: (event) => logs.push(event),
		serverRevision: 'b'.repeat(40),
		hosts: options.hosts ?? [magicDns]
	});
	http.listen(0, '127.0.0.1');
	await once(http, 'listening');
	open.push(http);
	const { port } = http.address() as AddressInfo;
	return { port, url: new URL(`http://127.0.0.1:${port}/mcp`), logs };
}

interface Reply {
	status: number;
	type: string;
	body: string;
	/** The JSON-RPC messages in the body, from JSON or SSE. */
	messages: { id?: unknown; result?: Record<string, unknown>; error?: { message?: string } }[];
}

/** A raw HTTP request, so Host and X-Forwarded-Host can be set (fetch can't). */
function raw(
	port: number,
	options: { path?: string; method?: string; headers?: Record<string, string>; body?: unknown }
): Promise<Reply> {
	return new Promise((resolve, reject) => {
		const req = request(
			{
				host: '127.0.0.1',
				port,
				path: options.path ?? '/mcp',
				method: options.method ?? 'POST',
				headers: {
					'content-type': 'application/json',
					accept: 'application/json, text/event-stream',
					...options.headers
				}
			},
			(res) => {
				let body = '';
				res.setEncoding('utf8');
				res.on('data', (chunk: string) => (body += chunk));
				res.on('end', () => {
					const type = String(res.headers['content-type'] ?? '');
					const texts = type.includes('text/event-stream')
						? body
								.split(/\r?\n/)
								.filter((line) => line.startsWith('data:'))
								.map((line) => line.slice(5).trim())
						: body
							? [body]
							: [];
					const messages = texts.flatMap((text) => {
						try {
							return [JSON.parse(text)];
						} catch {
							return [];
						}
					});
					resolve({ status: res.statusCode ?? 0, type, body, messages });
				});
			}
		);
		req.on('error', reject);
		req.end(options.body === undefined ? undefined : JSON.stringify(options.body));
	});
}

const initialize = {
	jsonrpc: '2.0',
	id: 1,
	method: 'initialize',
	params: {
		protocolVersion: '2025-06-18',
		capabilities: {},
		clientInfo: { name: 'showcase-http-test', version: '1' }
	}
};
const legacy = { 'mcp-protocol-version': '2025-06-18' };

test('a 2025-era client: initialize, then the tool with its _meta and the widget with its _meta', async () => {
	const { port } = await start();
	const started = await raw(port, { body: initialize });
	assert.equal(started.status, 200);
	assert.equal(started.messages[0].result?.protocolVersion, '2025-06-18');

	const listed = await raw(port, {
		headers: legacy,
		body: { jsonrpc: '2.0', id: 2, method: 'tools/list' }
	});
	const tools = listed.messages[0].result?.tools as { name: string; _meta: unknown }[];
	assert.deepEqual(
		tools.map((tool) => tool.name),
		[toolName, partToolName]
	);
	assert.deepEqual((tools[1]._meta as Record<string, unknown>).ui, { resourceUri: part.uri });
	assert.deepEqual((tools[0]._meta as Record<string, unknown>).ui, { resourceUri: widget.uri });
	assert.deepEqual((tools[0]._meta as Record<string, unknown>)['openai/ui'], {
		entrypoints: [{ type: 'global' }]
	});

	const read = await raw(port, {
		headers: legacy,
		body: { jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: widget.uri } }
	});
	const [content] = read.messages[0].result?.contents as Record<string, unknown>[];
	assert.equal(content.mimeType, 'text/html;profile=mcp-app');
	assert.equal(content.text, html);
	assert.deepEqual(content._meta, resourceMeta);

	const readPart = await raw(port, {
		headers: legacy,
		body: { jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: part.uri } }
	});
	const [partContent] = readPart.messages[0].result?.contents as Record<string, unknown>[];
	assert.equal(partContent.text, partHtml);
	assert.deepEqual(partContent._meta, partResourceMeta);
});

test('a 2026-07-28 SDK client lists the tools, reads the widgets and an older address', async () => {
	const { url } = await start();
	const client = new Client(
		{ name: 'showcase-http-test', version: '1.0.0' },
		{ versionNegotiation: { mode: { pin: '2026-07-28' } } }
	);
	await client.connect(new StreamableHTTPClientTransport(url));
	try {
		assert.equal(client.getNegotiatedProtocolVersion(), '2026-07-28');
		const { tools } = await client.listTools();
		assert.deepEqual(
			tools.map((tool) => tool.name),
			[toolName, partToolName]
		);
		const opened = await client.callTool({ name: toolName, arguments: {} });
		assert.deepEqual(opened.structuredContent, {
			version,
			advertisedResourceUri: widget.uri,
			serverRevision: 'b'.repeat(40)
		});
		const shown = await client.callTool({ name: partToolName, arguments: { part: 'slider' } });
		assert.equal(shown.isError, undefined);
		assert.equal((shown.structuredContent as { part: unknown }).part, null);
		const partRead = await client.readResource({ uri: part.uri });
		assert.equal('text' in partRead.contents[0] ? partRead.contents[0].text : undefined, partHtml);
		const { contents } = await client.readResource({ uri: widget.uri });
		assert.equal('text' in contents[0] ? contents[0].text : undefined, html);

		const old = 'ui://knead/0.0.9/showcase/sha256-old';
		const earlier = await client.readResource({ uri: old });
		assert.equal(earlier.contents[0].uri, old);
		assert.equal('text' in earlier.contents[0] ? earlier.contents[0].text : undefined, html);
	} finally {
		await client.close();
	}
});

test('any path but /mcp is a JSON 404 and builds no server', async () => {
	// With no widget, every server built logs showcase.no-widget: none may be built here.
	const { port, logs } = await start({ widget: null });
	const wrong = await raw(port, { path: '/other', body: initialize });
	assert.equal(wrong.status, 404);
	assert.match(wrong.type, /application\/json/);
	assert.ok(JSON.parse(wrong.body).error);
	assert.deepEqual(logs, []);

	const put = await raw(port, { method: 'PUT', body: initialize });
	assert.equal(put.status, 405);
	assert.deepEqual(logs, []);
});

test('a foreign Host, forwarded host or Origin is refused with 403; MagicDNS forwarded is served', async () => {
	const { port } = await start();
	const refused = async (headers: Record<string, string>) => {
		const reply = await raw(port, { headers, body: initialize });
		assert.equal(reply.status, 403, JSON.stringify(headers));
		assert.match(reply.type, /application\/json/);
	};
	await refused({ host: 'evil.example' });
	await refused({ host: 'localhost', 'x-forwarded-host': 'evil.example:9448' });
	await refused({ host: 'localhost', 'x-forwarded-host': `${magicDns}:9448, evil.example` });
	await refused({ origin: 'https://evil.example' });

	// As an HTTPS proxy sends it: Host rewritten to localhost, the public host name forwarded, the
	// Origin (when a client sends one) passed through.
	const served = await raw(port, {
		headers: {
			host: 'localhost',
			'x-forwarded-host': `${magicDns}:9448`,
			origin: `https://${magicDns}:9448`
		},
		body: initialize
	});
	assert.equal(served.status, 200);
	assert.equal(served.messages[0].result?.protocolVersion, '2025-06-18');

	// No Origin passes; the public host name works as Host as well.
	assert.equal(
		(await raw(port, { headers: { host: `${magicDns}:9448` }, body: initialize })).status,
		200
	);
});

test('the public host name is refused when it is not on the host list', async () => {
	const { port } = await start({ hosts: [] });
	const reply = await raw(port, {
		headers: { host: 'localhost', 'x-forwarded-host': `${magicDns}:9448` },
		body: initialize
	});
	assert.equal(reply.status, 403);
});

test('KNEAD_SHOWCASE_HOSTS: a comma list of bare host names', () => {
	assert.deepEqual(parseHosts(undefined), []);
	assert.deepEqual(parseHosts(` ${magicDns.toUpperCase()} , ,localhost`), [magicDns, 'localhost']);
	assert.throws(() => parseHosts('https://evil.example'), /isn't a bare host name/);
	assert.throws(() => parseHosts('*.example.com'), /isn't a bare host name/);
});

/** A local socket path: a named pipe on Windows, a file in the temporary folder elsewhere. */
const socketPath = (name: string) =>
	process.platform === 'win32'
		? `\\\\.\\pipe\\knead-showcase-${process.pid}-${name}`
		: path.join(folder, `${name}.sock`);

test('the socket health check passes with the widget and fails without it', async () => {
	const check = (socket: string) =>
		promisify(execFile)(
			process.execPath,
			[path.join(server, 'healthcheck.ts'), '--socket', socket],
			{
				timeout: 15000
			}
		);
	for (const [name, served] of [
		['with-widget', widget],
		['no-widget', null]
	] as const) {
		const http = createShowcaseHttpServer({ version, widget: served, log: () => {}, hosts: [] });
		const socket = socketPath(name);
		http.listen(socket);
		await once(http, 'listening');
		open.push(http);
		if (served) await check(socket);
		else
			await assert.rejects(
				check(socket),
				(error: { code?: number; stderr?: string }) =>
					error.code === 1 && /showcase tool is not listed/.test(String(error.stderr))
			);
	}
});

// The entry process, as the container runs it.

const widgetFile = path.join(folder, 'index.html');
writeFileSync(widgetFile, html);
const partFile = path.join(folder, 'part.html');
writeFileSync(partFile, partHtml);
const run = promisify(execFile);

function env(extra: Record<string, string>): Record<string, string> {
	const inherited = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
	);
	delete inherited.KNEAD_SHOWCASE_SOCKET;
	delete inherited.KNEAD_SHOWCASE_LISTEN;
	return {
		...inherited,
		KNEAD_SHOWCASE_WIDGET: widgetFile,
		KNEAD_SHOWCASE_PART: partFile,
		KNEAD_SHOWCASE_DIAGNOSTIC: path.join(folder, 'missing-diagnostic.html'),
		...extra
	};
}

test('the entry refuses a wildcard listen address and a file at the socket path', async () => {
	const entry = [path.join(server, 'http.ts')];
	await assert.rejects(
		run(process.execPath, entry, {
			env: env({ KNEAD_SHOWCASE_LISTEN: '0.0.0.0:4880' }),
			timeout: 15000
		}),
		(error: { code?: number; stderr?: string }) =>
			error.code === 1 && /wildcard/.test(String(error.stderr))
	);
	const notASocket = path.join(folder, 'not-a-socket');
	writeFileSync(notASocket, 'keep me');
	await assert.rejects(
		run(process.execPath, entry, {
			env: env({ KNEAD_SHOWCASE_SOCKET: notASocket }),
			timeout: 15000
		}),
		(error: { code?: number; stderr?: string }) =>
			error.code === 1 && /isn't a socket/.test(String(error.stderr))
	);
	assert.equal(existsSync(notASocket), true);
});

/** Whether this platform binds a Unix socket at a file path (Windows' Node doesn't). */
async function bindsSockets(): Promise<boolean> {
	const { createServer } = await import('node:net');
	const probe = createServer();
	const where = path.join(folder, 'probe.sock');
	try {
		await new Promise<void>((resolve, reject) => {
			probe.once('error', reject);
			probe.listen(where, resolve);
		});
		await new Promise((resolve) => probe.close(resolve));
		return true;
	} catch {
		return false;
	}
}

test(
	'on a Unix socket: a stale socket file is cleared, it serves, and the socket health check passes',
	{ skip: !(await bindsSockets()) && 'Node does not bind Unix sockets on this platform' },
	async () => {
		const socket = path.join(folder, 'mcp.sock');
		// A socket left behind by a process that was killed.
		const crashed = spawn(
			process.execPath,
			[
				'-e',
				`require('node:net').createServer().listen(${JSON.stringify(socket)}, () => console.log('up'))`
			],
			{ stdio: ['ignore', 'pipe', 'inherit'] }
		);
		await once(crashed.stdout, 'data');
		crashed.kill('SIGKILL');
		await once(crashed, 'exit');
		assert.equal(existsSync(socket), true);

		const entry = spawn(process.execPath, [path.join(server, 'http.ts')], {
			env: env({ KNEAD_SHOWCASE_SOCKET: socket, KNEAD_SHOWCASE_HOSTS: magicDns }),
			stdio: ['ignore', 'ignore', 'pipe']
		});
		let stderr = '';
		entry.stderr.setEncoding('utf8');
		entry.stderr.on('data', (chunk: string) => (stderr += chunk));
		try {
			while (!/"event":"showcase.started"/.test(stderr)) {
				if (entry.exitCode !== null) assert.fail(`the entry exited: ${stderr}`);
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
			assert.match(stderr, /"event":"showcase.stale-socket-removed"/);
			const { statSync } = await import('node:fs');
			assert.equal(statSync(socket).mode & 0o777, 0o660);
			await run(process.execPath, [path.join(server, 'healthcheck.ts'), '--socket', socket], {
				timeout: 15000
			});
		} finally {
			entry.kill('SIGTERM');
			await once(entry, 'exit');
		}
		await assert.rejects(
			run(process.execPath, [path.join(server, 'healthcheck.ts'), '--socket', socket], {
				timeout: 15000
			}),
			(error: { code?: number; stderr?: string }) =>
				error.code === 1 && /couldn't reach the socket/.test(String(error.stderr))
		);
	}
);
