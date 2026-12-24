// The showcase server in this process (R1, R2, R3): a global-entrypoint tool opening one MCP Apps
// resource, and show_part opening the part card, each at a versioned address whose older forms
// still answer, within ChatGPT's limits.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import {
	createShowcaseServer,
	partResourceMeta,
	partToolName,
	resourceMeta,
	toolName
} from '../server/showcase.ts';
import { readVersion, widgetOf, type Widget } from '../server/widget.ts';

const version = readVersion();
const html = '<!doctype html><title>Knead showcase</title>';
const widget = widgetOf('showcase', version, new TextEncoder().encode(html));
const partHtml = '<!doctype html><title>Knead part</title>';
const part = widgetOf('part', version, new TextEncoder().encode(partHtml));

async function connect(widget: Widget | null, logs: string[] = [], partWidget?: Widget | null) {
	const server = createShowcaseServer({
		version,
		widget,
		part: partWidget,
		log: (event) => logs.push(event)
	});
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: 'showcase-test', version: '1.0.0' });
	await client.connect(clientSide);
	return client;
}

test('the address names the version and the bundle digest, and changes with the bytes', () => {
	const escaped = version.replaceAll('.', '\\.');
	assert.match(widget.uri, new RegExp(`^ui://knead/${escaped}/showcase/sha256-[0-9a-f]{64}$`));
	assert.equal(widget.html, html);
	const same = widgetOf('showcase', version, new TextEncoder().encode(html));
	const changed = widgetOf('showcase', version, new TextEncoder().encode(`${html}!`));
	assert.equal(same.uri, widget.uri);
	assert.notEqual(changed.uri, widget.uri);
});

test('one tool, the sidebar entrypoint, linked to the widget, with no outputTemplate', async () => {
	const client = await connect(widget);
	try {
		const { tools } = await client.listTools();
		assert.deepEqual(
			tools.map((tool) => tool.name),
			[toolName]
		);
		const [tool] = tools;
		const meta = tool._meta as Record<string, unknown>;
		assert.deepEqual(meta.ui, { resourceUri: widget.uri });
		assert.deepEqual(meta['openai/ui'], { entrypoints: [{ type: 'global' }] });
		assert.equal('openai/outputTemplate' in meta, false);
		assert.equal(tool.annotations?.readOnlyHint, true);
		// The sidebar's icon is a line drawing, inline.
		assert.match(String(tool.icons?.[0]?.src), /^data:image\/svg\+xml,/);

		const result = await client.callTool({ name: toolName, arguments: {} });
		assert.equal(result.isError, undefined);
		assert.deepEqual(result.structuredContent, {
			version,
			advertisedResourceUri: widget.uri,
			serverRevision: null
		});
	} finally {
		await client.close();
	}
});

test('the tool list stays under 48 KB and no input schema carries \\p{', async () => {
	const client = await connect(widget);
	try {
		const listed = await client.listTools();
		const line = JSON.stringify(listed);
		assert.ok(line.length < 48 * 1024, `the tool list is ${line.length} bytes`);
		for (const tool of listed.tools)
			assert.equal(JSON.stringify(tool.inputSchema).includes('\\p{'), false, tool.name);
	} finally {
		await client.close();
	}
});

test('reading the address gives one MCP App document with the CSP and display-mode _meta', async () => {
	const client = await connect(widget);
	try {
		const { resources } = await client.listResources();
		assert.deepEqual(
			resources.map((resource) => resource.uri),
			[widget.uri]
		);
		assert.deepEqual(resources[0]._meta, resourceMeta);

		const { contents } = await client.readResource({ uri: widget.uri });
		assert.equal(contents.length, 1);
		const [content] = contents;
		assert.equal(content.mimeType, 'text/html;profile=mcp-app');
		assert.equal('text' in content ? content.text : undefined, html);
		assert.deepEqual(content._meta, {
			ui: { csp: {}, prefersBorder: false },
			'openai/widgetDescription': resourceMeta['openai/widgetDescription'],
			'openai/ui': { availableDisplayModes: ['fullscreen'], preferredDisplayMode: 'fullscreen' }
		});
	} finally {
		await client.close();
	}
});

test('an older address serves today’s widget; an unknown name is not found', async () => {
	const client = await connect(widget);
	try {
		const old = 'ui://knead/0.0.9/showcase/sha256-old';
		const { contents } = await client.readResource({ uri: old });
		assert.equal(contents[0].uri, old);
		assert.equal('text' in contents[0] ? contents[0].text : undefined, html);
		assert.deepEqual(contents[0]._meta, resourceMeta);
		await assert.rejects(
			client.readResource({ uri: 'ui://knead/0.0.9/elsewhere/sha256-old' }),
			/not found/i
		);
	} finally {
		await client.close();
	}
});

test('the instructions point at show_part only when the part card is built', async () => {
	const withPart = await connect(widget, [], part);
	const without = await connect(widget, [], null);
	try {
		const sentence =
			'To show one component (part) by name as a card in the conversation, use knead.showcase.show_part.';
		assert.equal(
			withPart.getInstructions(),
			`Knead's showcase opens in the host's sidebar with Knead's gallery: every part in the kit, and what the host reports. ${sentence} It reads and changes nothing.`
		);
		assert.equal(
			without.getInstructions(),
			"Knead's showcase opens in the host's sidebar with Knead's gallery: every part in the kit, and what the host reports. It reads and changes nothing."
		);
	} finally {
		await withPart.close();
		await without.close();
	}
});

test('without a built widget the server starts with no tool and says why in its log', async () => {
	const logs: string[] = [];
	const client = await connect(null, logs, null);
	try {
		assert.deepEqual((await client.listTools()).tools, []);
		assert.deepEqual((await client.listResources()).resources, []);
		assert.deepEqual(logs, ['showcase.no-widget', 'showcase.no-part']);
	} finally {
		await client.close();
	}
});

test('with the part card built: the open tool unchanged, and show_part with its _meta and schemas', async () => {
	const client = await connect(widget, [], part);
	try {
		const { tools } = await client.listTools();
		assert.deepEqual(
			tools.map((tool) => tool.name),
			[toolName, partToolName]
		);
		const [open, show] = tools;
		assert.deepEqual((open._meta as Record<string, unknown>).ui, { resourceUri: widget.uri });
		assert.deepEqual((open._meta as Record<string, unknown>)['openai/ui'], {
			entrypoints: [{ type: 'global' }]
		});

		assert.equal(show.title, 'Show a Knead part');
		assert.ok(
			String(show.description).startsWith(
				"Use this when the user asks to see, show, preview or try one of Knead's components (parts) by name"
			)
		);
		for (const word of ['button', 'card', 'popover', 'inline card', 'knead.showcase.open'])
			assert.ok(String(show.description).includes(word), word);
		const meta = show._meta as Record<string, unknown>;
		assert.deepEqual(meta.ui, { resourceUri: part.uri });
		assert.equal(meta['openai/toolInvocation/invoking'], 'Showing a Knead part');
		assert.equal(meta['openai/toolInvocation/invoked'], 'Showing the Knead part');
		for (const key of ['openai/toolInvocation/invoking', 'openai/toolInvocation/invoked'])
			assert.ok(String(meta[key]).length <= 64, key);
		for (const key of ['openai/ui', 'openai/outputTemplate']) assert.equal(key in meta, false, key);
		assert.equal('visibility' in (meta.ui as object), false);
		assert.deepEqual(show.annotations, {
			readOnlyHint: true,
			destructiveHint: false,
			openWorldHint: false,
			idempotentHint: true
		});

		const input = show.inputSchema as {
			properties: Record<string, Record<string, unknown>>;
			required?: string[];
		};
		assert.deepEqual(input.required, ['part']);
		assert.equal(input.properties.part.type, 'string');
		assert.equal(input.properties.part.minLength, 1);
		assert.equal(input.properties.part.maxLength, 64);
		assert.equal('pattern' in input.properties.part, false);
		assert.match(String(input.properties.part.description), /button, card or popover/);

		const output = show.outputSchema as {
			properties: Record<string, Record<string, unknown>>;
			required?: string[];
		};
		assert.deepEqual([...(output.required ?? [])].sort(), ['asked', 'part', 'parts']);
		assert.deepEqual(Object.keys(output.properties).sort(), ['asked', 'part', 'parts']);
	} finally {
		await client.close();
	}
});

test('show_part: a known name, loose names, an unknown one; none is an error', async () => {
	const client = await connect(widget, [], part);
	try {
		const call = (asked: string) =>
			client.callTool({ name: partToolName, arguments: { part: asked } });
		const parts = ['button', 'card', 'popover'];

		const started = performance.now();
		const popover = await call('popover');
		assert.ok(performance.now() - started < 1000, 'it answers well under a second');
		assert.equal(popover.isError, undefined);
		assert.deepEqual(popover.structuredContent, { asked: 'popover', part: 'popover', parts });
		assert.deepEqual(popover.content, [
			{ type: 'text', text: "Showing Knead's Popover as a card." }
		]);

		for (const [asked, expected] of [
			[' The Buttons ', 'button'],
			['Knead card component', 'card'],
			['POPOVER', 'popover']
		] as const) {
			const result = await call(asked);
			assert.equal(result.isError, undefined, asked);
			assert.deepEqual(result.structuredContent, { asked, part: expected, parts }, asked);
		}

		const slider = await call('slider');
		assert.equal(slider.isError, undefined);
		assert.deepEqual(slider.structuredContent, { asked: 'slider', part: null, parts });
		assert.deepEqual(slider.content, [
			{ type: 'text', text: 'Knead has no part called "slider". It has: button, card, popover.' }
		]);
	} finally {
		await client.close();
	}
});

test('show_part refuses an empty name and one over 64 characters, and the server carries on', async () => {
	const client = await connect(widget, [], part);
	try {
		for (const asked of ['', 'x'.repeat(65)]) {
			const refused = await client
				.callTool({ name: partToolName, arguments: { part: asked } })
				.then(
					(result) => result.isError === true,
					() => true
				);
			assert.equal(refused, true, `${asked.length} characters`);
		}
		const after = await client.callTool({ name: partToolName, arguments: { part: 'card' } });
		assert.equal((after.structuredContent as { part: string }).part, 'card');
	} finally {
		await client.close();
	}
});

test('the part card: its address, one MCP App document with the inline _meta, older addresses', async () => {
	const client = await connect(widget, [], part);
	try {
		const escaped = version.replaceAll('.', '\\.');
		assert.match(part.uri, new RegExp(`^ui://knead/${escaped}/part/sha256-[0-9a-f]{64}$`));
		const { resources } = await client.listResources();
		assert.deepEqual(
			resources.map((resource) => resource.uri),
			[widget.uri, part.uri]
		);
		assert.deepEqual(resources[1]._meta, partResourceMeta);

		const { contents } = await client.readResource({ uri: part.uri });
		assert.equal(contents.length, 1);
		const [content] = contents;
		assert.equal(content.mimeType, 'text/html;profile=mcp-app');
		assert.equal('text' in content ? content.text : undefined, partHtml);
		assert.deepEqual(content._meta, {
			ui: { csp: {}, prefersBorder: false },
			'openai/widgetDescription': partResourceMeta['openai/widgetDescription'],
			'openai/ui': { availableDisplayModes: ['inline'] }
		});

		const old = 'ui://knead/0.0.9/part/sha256-old';
		const older = await client.readResource({ uri: old });
		assert.equal(older.contents[0].uri, old);
		assert.equal('text' in older.contents[0] ? older.contents[0].text : undefined, partHtml);
		assert.deepEqual(older.contents[0]._meta, partResourceMeta);
		// The showcase's older addresses still serve the showcase.
		const showcase = await client.readResource({ uri: 'ui://knead/0.0.9/showcase/sha256-old' });
		assert.equal('text' in showcase.contents[0] ? showcase.contents[0].text : undefined, html);
	} finally {
		await client.close();
	}
});

test('both tools listed stay under 48 KB and nothing in the list carries \\p{', async () => {
	const client = await connect(widget, [], part);
	try {
		const listed = await client.listTools();
		assert.equal(listed.tools.length, 2);
		const line = JSON.stringify(listed);
		assert.ok(line.length < 48 * 1024, `the tool list is ${line.length} bytes`);
		assert.equal(line.includes('\\p{'), false);
	} finally {
		await client.close();
	}
});

test('the part card alone: show_part is listed without the showcase widget', async () => {
	const logs: string[] = [];
	const client = await connect(null, logs, part);
	try {
		assert.deepEqual(
			(await client.listTools()).tools.map((tool) => tool.name),
			[partToolName]
		);
		assert.deepEqual(logs, ['showcase.no-widget']);
	} finally {
		await client.close();
	}
});

test("the open tool, its resource and the widget description name Knead's gallery", async () => {
	const gallery = "Knead's gallery: every part in the kit, and what the host reports";
	const client = await connect(widget);
	try {
		const [tool] = (await client.listTools()).tools;
		assert.ok(String(tool.description).includes(gallery), 'tool');
		const [resource] = (await client.listResources()).resources;
		assert.ok(String(resource.description).includes(gallery), 'resource');
		assert.ok(resourceMeta['openai/widgetDescription'].includes(gallery), 'widget description');
		assert.ok(String(client.getInstructions()).includes(gallery), 'instructions');
	} finally {
		await client.close();
	}
});

test('open receipts and resource-read logs identify server bytes without claiming host rendering', async () => {
	const serverRevision = 'a'.repeat(40);
	const logs: { event: string; fields?: Record<string, unknown> }[] = [];
	const server = createShowcaseServer({
		version,
		widget,
		serverRevision,
		log: (event, fields) => logs.push({ event, fields })
	});
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: 'identity-test', version: '1' });
	await client.connect(clientSide);
	try {
		const receipt = { version, advertisedResourceUri: widget.uri, serverRevision };
		const opened = await client.callTool({ name: toolName, arguments: {} });
		assert.deepEqual(opened.structuredContent, receipt);
		const old = 'ui://knead/0.0.9/showcase/sha256-private-fixture';
		const current = await client.readResource({ uri: widget.uri });
		const earlier = await client.readResource({ uri: old });
		assert.equal('text' in current.contents[0] ? current.contents[0].text : undefined, html);
		assert.equal('text' in earlier.contents[0] ? earlier.contents[0].text : undefined, html);
		assert.deepEqual(
			logs.filter(({ event }) => event === 'showcase.resource-read'),
			[
				{ event: 'showcase.resource-read', fields: { ...receipt, alias: false } },
				{ event: 'showcase.resource-read', fields: { ...receipt, alias: true } }
			]
		);
		assert.ok(!JSON.stringify(logs).includes('private-fixture'));
		assert.ok(!Object.hasOwn(opened.structuredContent as object, 'rendered'));
	} finally {
		await client.close();
	}
});

test('non-commit server revision is not exposed in the receipt', async () => {
	const server = createShowcaseServer({
		version,
		widget,
		serverRevision: 'untrusted-value',
		log: () => {}
	});
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: 'identity-invalid-test', version: '1' });
	await client.connect(clientSide);
	try {
		const result = await client.callTool({ name: toolName, arguments: {} });
		assert.deepEqual(result.structuredContent, {
			version,
			advertisedResourceUri: widget.uri,
			serverRevision: null
		});
	} finally {
		await client.close();
	}
});

test('the optional inline diagnostic has its own resource and no automatic measurement result', async () => {
	const diagnostic = widgetOf(
		'diagnostic',
		version,
		new TextEncoder().encode('<!doctype html><title>Host diagnostic</title>')
	);
	const logs: { event: string; fields?: Record<string, unknown> }[] = [];
	const server = createShowcaseServer({
		version,
		widget,
		part,
		diagnostic,
		serverRevision: 'd'.repeat(40),
		log: (event, fields) => logs.push({ event, fields })
	});
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: 'diagnostic-test', version: '1' });
	await client.connect(clientSide);
	try {
		const listed = await client.listTools();
		assert.deepEqual(
			listed.tools.map((tool) => tool.name),
			[toolName, partToolName, 'knead.showcase.host_diagnostics']
		);
		const tool = listed.tools[2];
		assert.deepEqual(tool._meta?.ui, { resourceUri: diagnostic.uri });
		assert.equal(tool._meta?.['openai/ui'], undefined, 'not a global entrypoint');
		assert.equal(tool.annotations?.readOnlyHint, true);
		assert.ok(JSON.stringify(listed).length < 48 * 1024);
		const result = await client.callTool({ name: tool.name, arguments: {} });
		assert.deepEqual(result.structuredContent, {
			version,
			advertisedResourceUri: diagnostic.uri,
			serverRevision: 'd'.repeat(40)
		});
		const read = await client.readResource({ uri: diagnostic.uri });
		assert.equal('text' in read.contents[0] ? read.contents[0].text : undefined, diagnostic.html);
		assert.deepEqual(read.contents[0]._meta?.['openai/ui'], { availableDisplayModes: ['inline'] });
		assert.deepEqual(read.contents[0]._meta?.ui, { csp: {}, prefersBorder: false });
		const earlier = await client.readResource({
			uri: 'ui://knead/0.0.9/diagnostic/sha256-private-alias'
		});
		assert.equal(
			'text' in earlier.contents[0] ? earlier.contents[0].text : undefined,
			diagnostic.html
		);
		assert.ok(
			logs.some(
				(row) => row.event === 'showcase.diagnostic-resource-read' && row.fields?.alias === true
			)
		);
		assert.ok(!JSON.stringify(logs).includes('private-alias'));
	} finally {
		await client.close();
	}
});
