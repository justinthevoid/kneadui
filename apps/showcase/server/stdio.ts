// The stdio MCP entry: what OpenAI's Secure MCP Tunnel client runs for ChatGPT (`docker exec -i
// kneadui-showcase-server-1 node /app/server/stdio.js` on the server; `node server/stdio.ts` here).
// stdout is the protocol, so every log line goes to stderr. It exits when the client closes stdin
// or on SIGTERM.
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createShowcaseServer, type Log } from './showcase.ts';
import { diagnosticPath, partPath, readVersion, readWidget, widgetPath } from './widget.ts';

const log: Log = (event, fields = {}) =>
	process.stderr.write(`${JSON.stringify({ at: new Date().toISOString(), event, ...fields })}\n`);

const version = readVersion();
const widget = readWidget(version, process.env.KNEAD_SHOWCASE_WIDGET || widgetPath);
const part = readWidget(version, process.env.KNEAD_SHOWCASE_PART || partPath, 'part');
const diagnostic = readWidget(
	version,
	process.env.KNEAD_SHOWCASE_DIAGNOSTIC || diagnosticPath,
	'diagnostic'
);

const handle = serveStdio(
	() =>
		createShowcaseServer({
			version,
			widget,
			part,
			diagnostic,
			log,
			serverRevision: process.env.KNEAD_REVISION
		}),
	{
		onerror: (error) => log('showcase.stdio-error', { error: error.name })
	}
);
log('showcase.started', {
	transport: 'stdio',
	version,
	widget: widget?.uri ?? null,
	part: part?.uri ?? null
});

let stopping = false;
const stop = () => {
	if (stopping) return;
	stopping = true;
	void handle.close().finally(() => {
		log('showcase.stopped', { transport: 'stdio' });
		process.exit(0);
	});
};
process.stdin.on('end', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
