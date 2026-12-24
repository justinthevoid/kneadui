// The showcase over stateless Streamable HTTP at /mcp, for hosts that reach it over a private network
// (Claude desktop through the bridge, the Codex desktop app directly). Each request gets its own
// server from the same factory as stdio, so it lists the same tools and serves the same widgets and
// older addresses. `createMcpHandler`'s default stateless legacy serving answers 2025-era clients
// and 2026-07-28 ones alike.
//
// Only POST, GET and DELETE on /mcp reach the handler; any other path is a JSON 404, so nothing is
// built for it. Host and Origin must name a loopback name or one of `hosts`, so a web page can't
// reach it through DNS rebinding. On the server, an HTTPS proxy connects to a Unix socket and sends
// `Host: localhost` with the public host name in `X-Forwarded-Host`, which must be allowed too. This
// file only builds the server; http.ts listens.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createShowcaseServer, type Log } from './showcase.ts';
import type { Widget } from './widget.ts';

/** The names every request may use: the loopback ones. */
export const loopbackNames = ['localhost', '127.0.0.1', '[::1]'] as const;

export interface ShowcaseHttpOptions {
	readonly version: string;
	readonly serverRevision?: string | null;
	readonly widget: Widget | null;
	/** The part card's bundle; `null` or left out when it wasn't built. */
	readonly part?: Widget | null;
	readonly diagnostic?: Widget | null;
	readonly log: Log;
	/** Host names allowed beside the loopback ones (the public host name on the server). */
	readonly hosts?: readonly string[];
}

const hostName = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/;

/**
 * `KNEAD_SHOWCASE_HOSTS` as a list: comma separated, case folded, blanks dropped. Throws naming
 * an entry that isn't a bare host name (no scheme, port, path or wildcard).
 */
export function parseHosts(value: string | undefined): string[] {
	const names = (value ?? '')
		.split(',')
		.map((name) => name.trim().toLowerCase())
		.filter(Boolean);
	for (const name of names)
		if (!hostName.test(name))
			throw new Error(`KNEAD_SHOWCASE_HOSTS names '${name}', which isn't a bare host name.`);
	return names;
}

function refuse(res: ServerResponse, status: number, message: string) {
	res.writeHead(status, { 'content-type': 'application/json' });
	res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

/** The guard for `X-Forwarded-Host`: absent passes; each name in it must be allowed. */
function forwardedHostValidation(allowed: readonly string[]) {
	return (req: IncomingMessage, res: ServerResponse): boolean => {
		const header = req.headers['x-forwarded-host'];
		if (header === undefined) return true;
		const values = (Array.isArray(header) ? header : [header]).flatMap((value) => value.split(','));
		for (const value of values) {
			let name: string;
			try {
				name = new URL(`http://${value.trim()}`).hostname;
			} catch {
				name = '';
			}
			if (!name || !allowed.includes(name)) {
				refuse(res, 403, `Invalid X-Forwarded-Host: ${value.trim()}`);
				return false;
			}
		}
		return true;
	};
}

/** The showcase's HTTP server, not yet listening. Closing it closes the MCP handler too. */
export function createShowcaseHttpServer(options: ShowcaseHttpOptions): Server {
	const { version, widget, part = null, log } = options;
	const allowed = [...loopbackNames, ...(options.hosts ?? [])];
	const onerror = (error: Error) => log('showcase.http-error', { error: error.name });

	const handler = createMcpHandler(
		() =>
			createShowcaseServer({
				version,
				widget,
				part,
				diagnostic: options.diagnostic,
				log,
				serverRevision: options.serverRevision
			}),
		{
			onerror
		}
	);
	const serve = toNodeHandler(handler, { onerror });
	const guards = [
		hostHeaderValidation(allowed),
		forwardedHostValidation(allowed),
		originValidation(allowed)
	];

	const server = createServer((req, res) => {
		const path = new URL(req.url ?? '/', 'http://localhost').pathname;
		if (path !== '/mcp') {
			res.writeHead(404, { 'content-type': 'application/json' });
			res.end(JSON.stringify({ error: "Knead's showcase answers only at /mcp." }));
			return;
		}
		if (req.method !== 'POST' && req.method !== 'GET' && req.method !== 'DELETE') {
			res.writeHead(405, { 'content-type': 'application/json', allow: 'GET, POST, DELETE' });
			res.end(JSON.stringify({ error: 'Only GET, POST and DELETE reach /mcp.' }));
			return;
		}
		for (const guard of guards)
			if (!guard(req, res)) {
				log('showcase.http-refused', { status: res.statusCode });
				return;
			}
		void serve(req as Parameters<typeof serve>[0], res);
	});
	server.on('close', () => void handler.close());
	return server;
}
