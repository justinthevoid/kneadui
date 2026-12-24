// The stdio-to-HTTP bridge: what Claude desktop runs from its config to reach the showcase's HTTP
// entry over a private network, since its config entries are stdio commands and its cloud connectors
// can't reach it. It passes MCP messages unchanged between stdin/stdout and the URL.
//
//   node knead-showcase-bridge.mjs https://server.example.com:9448/mcp
//
// `bun run build` bundles it to dist/bridge/knead-showcase-bridge.mjs, one file that runs on Node 20
// or later with no node_modules. The URL is its only argument: https, or http on a loopback host.
//
// The HTTP transport derives a 2026-07-28 message's headers from its own `_meta`; for a 2025-era
// client the bridge tells it the version an `initialize` result settled on, so later requests
// carry `MCP-Protocol-Version`. A request it can't deliver, or whose reply ends without an answer,
// is answered with a JSON-RPC error under the same id, so the client never waits forever. It runs
// until stdin closes (or SIGINT, SIGTERM). stdout is the protocol; logs go to stderr as JSON lines.
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { JSONRPCMessage } from '@modelcontextprotocol/client';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

type Id = string | number;

const log = (event: string, fields: Record<string, unknown> = {}) =>
	process.stderr.write(`${JSON.stringify({ at: new Date().toISOString(), event, ...fields })}\n`);

const usage =
	'usage: knead-showcase-bridge <url>\n' +
	'  url: the showcase MCP endpoint, https (or http on localhost), for example\n' +
	'       https://server.example.com:9448/mcp';

/** The target URL, or `null` when the argument isn't an https URL or a loopback http one. */
function parseTarget(argument: string | undefined): URL | null {
	if (!argument) return null;
	let url: URL;
	try {
		url = new URL(argument);
	} catch {
		return null;
	}
	if (url.username || url.password) return null;
	if (url.protocol === 'https:') return url;
	if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
		return url;
	return null;
}

const args = process.argv.slice(2);
const target = args.length === 1 ? parseTarget(args[0]) : null;
if (!target) {
	process.stderr.write(`${usage}\n`);
	process.exit(1);
}
const where = target.href;

const local = new StdioServerTransport();
const remote = new StreamableHTTPClientTransport(target);

/** Requests sent to the server and not answered yet. */
const pending = new Set<Id>();
/** Of those, the `initialize` requests, whose result settles a 2025-era protocol version. */
const initializing = new Set<Id>();

const isRequest = (
	message: JSONRPCMessage
): message is JSONRPCMessage & { id: Id; method: string } =>
	'method' in message && 'id' in message && message.id !== undefined;
const isResponse = (message: JSONRPCMessage): message is JSONRPCMessage & { id: Id } =>
	!('method' in message) && 'id' in message && ('result' in message || 'error' in message);

function reasonOf(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const cause = (error as { cause?: { code?: unknown; message?: unknown } }).cause;
	const detail = cause?.code ?? cause?.message;
	return detail ? `${error.message} (${String(detail)})` : error.message;
}

/** Answers a request the server didn't, with a JSON-RPC error under its id. */
function answerFailed(id: Id, reason: string) {
	if (!pending.delete(id)) return;
	initializing.delete(id);
	log('bridge.request-failed', { url: where, reason });
	void local
		.send({
			jsonrpc: '2.0',
			id,
			error: {
				code: -32000,
				message: `The Knead showcase bridge couldn't get an answer from ${where}: ${reason}`,
				data: { url: where }
			}
		})
		.catch(() => {});
}

async function toServer(message: JSONRPCMessage) {
	if (!isRequest(message)) {
		try {
			await remote.send(message);
		} catch (error) {
			log('bridge.message-failed', { url: where, reason: reasonOf(error) });
		}
		return;
	}
	const { id } = message;
	pending.add(id);
	if (message.method === 'initialize') initializing.add(id);
	try {
		await remote.send(message, {
			// A streamed reply that ended without the answer.
			onRequestStreamEnd: () => answerFailed(id, 'the reply ended without an answer')
		});
	} catch (error) {
		answerFailed(id, reasonOf(error));
	}
}

function toClient(message: JSONRPCMessage) {
	if (isResponse(message)) {
		if (!pending.delete(message.id)) return; // already answered with an error
		if (initializing.delete(message.id) && 'result' in message) {
			const version = (message.result as { protocolVersion?: unknown }).protocolVersion;
			if (typeof version === 'string') remote.setProtocolVersion(version);
		}
	}
	void local.send(message).catch(() => {});
}

local.onmessage = (message) => void toServer(message);
local.onerror = (error) => log('bridge.stdio-error', { reason: reasonOf(error) });
remote.onmessage = toClient;
remote.onerror = (error) => log('bridge.http-error', { url: where, reason: reasonOf(error) });

let stopping = false;
const stop = () => {
	if (stopping) return;
	stopping = true;
	void Promise.allSettled([remote.close(), local.close()]).finally(() => {
		log('bridge.stopped', { url: where });
		process.exit(0);
	});
};
local.onclose = stop;
remote.onclose = stop;
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

await remote.start();
await local.start();
log('bridge.started', { url: where });
