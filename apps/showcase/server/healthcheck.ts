// The containers' health check: healthy when the showcase answers MCP's handshake and lists the
// showcase tool, which it does only when the widget bundle is there. Prints nothing but a short
// reason when it fails.
//
//   node healthcheck.js [path/to/stdio entry]   the `server` container: starts the stdio entry
//                                               (default: stdio beside this file) and speaks
//                                               newline-delimited JSON-RPC to it
//   node healthcheck.js --socket <path>         the `http` container: POSTs a 2025-06-18
//                                               `initialize`, then `tools/list`, to /mcp on the
//                                               HTTP entry's Unix socket
//
// It speaks the protocol itself, so the image needs no MCP client.
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const timeoutMs = 6000;
const tool = 'knead.showcase.open';

interface Reply {
	id?: unknown;
	result?: { tools?: { name?: unknown }[] };
	error?: unknown;
}

function fail(reason: string): never {
	console.error(`Knead showcase isn't healthy: ${reason}`);
	process.exit(1);
}

const initialize = {
	jsonrpc: '2.0',
	id: 1,
	method: 'initialize',
	params: {
		protocolVersion: '2025-06-18',
		capabilities: {},
		clientInfo: { name: 'knead-showcase-healthcheck', version: '1' }
	}
};

const listsTheTool = (reply: Reply) => reply.result?.tools?.some((found) => found.name === tool);

/** The stdio entry, started as a child. */
function checkStdio(entry: string) {
	const child = spawn(process.execPath, [entry], { stdio: ['pipe', 'pipe', 'ignore'] });
	const timer = setTimeout(() => {
		child.kill();
		fail(`no answer within ${timeoutMs / 1000} s.`);
	}, timeoutMs);
	child.on('error', () => fail('the stdio entry would not start.'));
	child.on('exit', (code) => {
		if (code !== null && code !== 0) fail(`the stdio entry exited with ${code}.`);
	});

	const send = (message: Record<string, unknown>) =>
		child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

	let buffered = '';
	child.stdout.setEncoding('utf8');
	child.stdout.on('data', (chunk: string) => {
		buffered += chunk;
		for (let end = buffered.indexOf('\n'); end !== -1; end = buffered.indexOf('\n')) {
			const line = buffered.slice(0, end).trim();
			buffered = buffered.slice(end + 1);
			if (line) answer(line);
		}
	});

	function answer(line: string) {
		let message: Reply;
		try {
			message = JSON.parse(line);
		} catch {
			fail('stdout carried something other than the protocol.');
		}
		if (message.error) fail('the server refused a request.');
		if (message.id === 1) {
			send({ method: 'notifications/initialized' });
			send({ id: 2, method: 'tools/list', params: {} });
		} else if (message.id === 2) {
			if (!listsTheTool(message)) fail('the showcase tool is not listed (is the widget built?).');
			clearTimeout(timer);
			child.removeAllListeners('exit');
			child.stdin.end();
			child.kill();
			process.exit(0);
		}
	}

	send(initialize);
}

/** One POST to /mcp over the socket; the reply for `id`, from a JSON or an SSE body. */
function post(socket: string, body: Record<string, unknown>, id: number): Promise<Reply> {
	return new Promise((resolve, reject) => {
		const req = request(
			{
				socketPath: socket,
				path: '/mcp',
				method: 'POST',
				headers: {
					host: 'localhost',
					'content-type': 'application/json',
					accept: 'application/json, text/event-stream',
					'mcp-protocol-version': '2025-06-18'
				}
			},
			(res) => {
				let text = '';
				res.setEncoding('utf8');
				res.on('data', (chunk: string) => (text += chunk));
				res.on('end', () => {
					if (res.statusCode !== 200) return reject(new Error(`/mcp answered ${res.statusCode}.`));
					const bodies = String(res.headers['content-type']).includes('text/event-stream')
						? text
								.split(/\r?\n/)
								.filter((line) => line.startsWith('data:'))
								.map((line) => line.slice(5).trim())
						: [text];
					for (const raw of bodies) {
						let reply: Reply;
						try {
							reply = JSON.parse(raw);
						} catch {
							continue;
						}
						if (reply.id === id) return resolve(reply);
					}
					reject(new Error('/mcp gave no answer to the request.'));
				});
			}
		);
		req.on('error', (error: NodeJS.ErrnoException) =>
			reject(new Error(`couldn't reach the socket (${error.code ?? error.message}).`))
		);
		req.end(JSON.stringify(body));
	});
}

/** The HTTP entry, on its Unix socket. Stateless, so no notifications are needed. */
async function checkSocket(socket: string) {
	const timer = setTimeout(() => fail(`no answer within ${timeoutMs / 1000} s.`), timeoutMs);
	try {
		const started = await post(socket, initialize, 1);
		if (started.error) fail('the server refused the handshake.');
		const listed = await post(socket, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, 2);
		if (listed.error) fail('the server refused tools/list.');
		if (!listsTheTool(listed)) fail('the showcase tool is not listed (is the widget built?).');
	} catch (error) {
		fail(error instanceof Error ? error.message : String(error));
	}
	clearTimeout(timer);
	process.exit(0);
}

if (process.argv[2] === '--socket') {
	const socket = process.argv[3];
	if (!socket) fail('--socket needs the socket path.');
	void checkSocket(socket);
} else {
	const here = fileURLToPath(import.meta.url);
	checkStdio(
		process.argv[2] ?? path.join(path.dirname(here), `stdio${path.extname(here) || '.js'}`)
	);
}
