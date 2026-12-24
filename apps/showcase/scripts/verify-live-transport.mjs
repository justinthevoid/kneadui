// Explicit read-only transport qualification. Never invoked by the ordinary
// offline test suite, deploy, or host acceptance ledger. Does not render a UI.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const [targetArg, revision, ...extra] = process.argv.slice(2);
if (!targetArg || !/^[a-f0-9]{40}$/.test(revision ?? '') || extra.length) {
	console.error(
		'usage: node scripts/verify-live-transport.mjs <private-https-mcp-url> <expected-full-revision>'
	);
	process.exit(2);
}
const target = new URL(targetArg);
assert.equal(target.protocol, 'https:');
assert.equal(target.username, '');
assert.equal(target.password, '');
assert.equal(target.search, '');
assert.equal(target.hash, '');
assert.equal(target.pathname, '/mcp');

const expected = [
	'knead.showcase.open',
	'knead.showcase.show_part',
	'knead.showcase.host_diagnostics'
];
const bridge = fileURLToPath(new URL('../dist/bridge/knead-showcase-bridge.mjs', import.meta.url));
const results = [];
/** @param {unknown} value @returns {Record<string, unknown>} */
function record(value) {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? /** @type {Record<string, unknown>} */ (value)
		: {};
}
// A bounded one-shot CLI, including the SDK handshake and child shutdown.
const deadline = setTimeout(() => {
	console.error('Live transport qualification exceeded 90 seconds; no acceptance asserted.');
	process.exit(1);
}, 90000);
try {
	for (const kind of ['bridge-legacy', 'bridge-modern', 'http-legacy', 'http-modern']) {
		const mode = kind.endsWith('modern') ? { pin: '2026-07-28' } : 'legacy';
		const client = new Client(
			{ name: 'knead-transport-qualification', version: '1.0.0' },
			{ versionNegotiation: { mode } }
		);
		const throughBridge = kind.startsWith('bridge');
		const transport = throughBridge
			? new StdioClientTransport({
					command: process.execPath,
					args: [bridge, target.href],
					stderr: 'pipe'
				})
			: new StreamableHTTPClientTransport(target);
		let stderr = '';
		if (transport instanceof StdioClientTransport)
			transport.stderr?.on('data', (chunk) => {
				stderr = (stderr + String(chunk)).slice(-4096);
			});
		const entries = [];
		try {
			await client.connect(transport);
			const { tools } = await client.listTools();
			assert.deepEqual(
				tools.map((tool) => tool.name).sort(),
				expected.slice().sort(),
				kind + ': unexpected live tool inventory'
			);
			for (const name of expected) {
				const tool = tools.find((entry) => entry.name === name);
				const uri = record(tool?._meta?.ui).resourceUri;
				assert.ok(typeof uri === 'string');
				const receipt = await client.callTool({
					name,
					arguments: name.endsWith('show_part') ? { part: 'popover' } : {}
				});
				assert.notEqual(receipt.isError, true);
				const structured = record(receipt.structuredContent);
				if (name.endsWith('show_part')) {
					assert.equal(structured.part, 'popover');
				} else {
					assert.equal(structured.serverRevision, revision);
					assert.equal(structured.advertisedResourceUri, uri);
				}
				const resource = await client.readResource({ uri });
				assert.equal(resource.contents.length, 1);
				const item = resource.contents[0];
				assert.equal(item.uri, uri);
				assert.equal(item.mimeType, 'text/html;profile=mcp-app');
				assert.ok('text' in item && typeof item.text === 'string');
				const sha256 = createHash('sha256').update(item.text).digest('hex');
				assert.ok(uri.endsWith('/sha256-' + sha256));
				if (name.endsWith('host_diagnostics') || name.endsWith('.open')) {
					assert.ok(item.text.includes(revision), 'compiled revision missing');
					assert.ok(item.text.includes('Capture host measurements'), 'capture control missing');
				}
				entries.push({ name, uri, bytes: Buffer.byteLength(item.text), sha256 });
			}
		} finally {
			await client.close();
		}
		if (throughBridge) assert.match(stderr, /"event":"bridge.started"/);
		results.push({ kind, negotiation: mode, entries });
	}
	for (const result of results.slice(1)) assert.deepEqual(result.entries, results[0].entries);
	console.log(
		JSON.stringify(
			{
				schema: 'knead.live-transport-evidence.v1',
				expectedRevision: revision,
				transportChecks: results.map(({ kind, negotiation }) => ({ kind, negotiation })),
				resources: results[0].entries,
				actualClientRenderingObserved: false,
				automaticAcceptance: false
			},
			null,
			2
		)
	);
} finally {
	clearTimeout(deadline);
}
