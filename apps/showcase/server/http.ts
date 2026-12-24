// The HTTP MCP entry: stateless Streamable HTTP at /mcp (http-server.ts), for Claude desktop
// (through the bridge) and the Codex desktop app over a private network. `node server/http.ts` here;
// `node /app/server/http.js` in the server's `http` container.
//
// It listens on the Unix socket KNEAD_SHOWCASE_SOCKET when set (on the server: the container has no
// network, and an HTTPS proxy in front of it connects to the socket), else on KNEAD_SHOWCASE_LISTEN
// (`host:port`, default 127.0.0.1:4880), never on a wildcard address. KNEAD_SHOWCASE_HOSTS lists
// the host names allowed beside the loopback ones. Logs go to stderr as JSON lines; it exits on
// SIGINT or SIGTERM.
import { chmodSync, lstatSync, rmSync } from 'node:fs';
import { createShowcaseHttpServer, parseHosts } from './http-server.ts';
import type { Log } from './showcase.ts';
import { diagnosticPath, partPath, readVersion, readWidget, widgetPath } from './widget.ts';

const log: Log = (event, fields = {}) =>
	process.stderr.write(`${JSON.stringify({ at: new Date().toISOString(), event, ...fields })}\n`);

function cannotStart(reason: string): never {
	log('showcase.cannot-start', { transport: 'http', reason });
	process.exit(1);
}

/** `host:port` as listen arguments; wildcard addresses are refused. */
function parseListen(value: string): { host: string; port: number } {
	const colon = value.lastIndexOf(':');
	const host = value.slice(0, colon).replace(/^\[(.*)\]$/, '$1');
	const port = Number(value.slice(colon + 1));
	if (colon < 1 || !host || !Number.isInteger(port) || port < 0 || port > 65535)
		cannotStart(`KNEAD_SHOWCASE_LISTEN must be host:port, not '${value}'.`);
	if (host === '0.0.0.0' || host === '::' || host === '*')
		cannotStart(`KNEAD_SHOWCASE_LISTEN may not be a wildcard address ('${value}').`);
	return { host, port };
}

/** Clears a socket left by a process that died; anything else at the path stops the start. */
function clearStaleSocket(socket: string) {
	let found;
	try {
		found = lstatSync(socket);
	} catch {
		return;
	}
	if (!found.isSocket())
		cannotStart(`${socket} exists and isn't a socket; remove it or choose another path.`);
	rmSync(socket);
	log('showcase.stale-socket-removed', { socket });
}

let hosts: string[];
try {
	hosts = parseHosts(process.env.KNEAD_SHOWCASE_HOSTS);
} catch (error) {
	cannotStart(error instanceof Error ? error.message : 'KNEAD_SHOWCASE_HOSTS is not valid.');
}

const version = readVersion();
const widget = readWidget(version, process.env.KNEAD_SHOWCASE_WIDGET || widgetPath);
const part = readWidget(version, process.env.KNEAD_SHOWCASE_PART || partPath, 'part');
const diagnostic = readWidget(
	version,
	process.env.KNEAD_SHOWCASE_DIAGNOSTIC || diagnosticPath,
	'diagnostic'
);
const server = createShowcaseHttpServer({
	version,
	widget,
	part,
	diagnostic,
	log,
	hosts,
	serverRevision: process.env.KNEAD_REVISION
});
const socket = process.env.KNEAD_SHOWCASE_SOCKET || undefined;

server.on('error', (error: NodeJS.ErrnoException) =>
	cannotStart(`couldn't listen (${error.code ?? error.message}).`)
);
const started = (where: string) =>
	log('showcase.started', {
		transport: 'http',
		version,
		widget: widget?.uri ?? null,
		part: part?.uri ?? null,
		where
	});

if (socket) {
	clearStaleSocket(socket);
	server.listen(socket, () => {
		chmodSync(socket, 0o660);
		started(`unix:${socket}`);
	});
} else {
	const { host, port } = parseListen(process.env.KNEAD_SHOWCASE_LISTEN || '127.0.0.1:4880');
	server.listen(port, host, () => {
		const address = server.address();
		const bound = typeof address === 'object' && address ? address.port : port;
		started(`http://${host.includes(':') ? `[${host}]` : host}:${bound}/mcp`);
	});
}

let stopping = false;
const stop = () => {
	if (stopping) return;
	stopping = true;
	server.close(() => {
		log('showcase.stopped', { transport: 'http' });
		process.exit(0);
	});
	server.closeAllConnections();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
