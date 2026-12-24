// The MCP Apps adapter against ext-apps' AppBridge standing in for each host (ChatGPT, Claude
// inline and fullscreen, Codex, a bare host): what the port offers from what the host reports,
// each action as the request the host receives, the inbound tool events, ChatGPT's additions, and
// a frame with no host. The probe frame (tests/probe) runs the adapter; the stub host
// (tests/harness) records what it is sent.
import { expect, test, type Frame, type Page } from '@playwright/test';
import { fakeOpenai } from './openai-fake.ts';
import { origin, serveBuilt } from './serve.ts';
import type { HarnessCall } from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

let outside: string[] = [];
let pageErrors: string[] = [];

test.beforeEach(async ({ context, page }) => {
	({ outside } = await serveBuilt(context));
	pageErrors = [];
	onPageError(page, (message) => pageErrors.push(message));
});

test.afterEach(() => {
	expect(outside, 'nothing was fetched from outside').toEqual([]);
	expect(pageErrors).toEqual([]);
});

/** Frames the probe in the stub host and waits for the adapter to connect. */
async function openProbe(page: Page, query: string): Promise<Frame> {
	await page.goto(`${origin}/harness/index.html?frame=probe&${query}`);
	await page.evaluate(() => window.harness.initialized);
	await expect
		.poll(() => page.frames().some((f) => f.url().endsWith('/probe/index.html')))
		.toBe(true);
	const probe = page.frames().find((f) => f.url().endsWith('/probe/index.html'))!;
	await probe.waitForFunction(() => window.probe !== undefined);
	expect(await probe.evaluate(() => window.probe.connection.ready)).toBe(true);
	return probe;
}

const calls = (page: Page) => page.evaluate(() => window.harness.calls) as Promise<HarnessCall[]>;
const capabilities = (probe: Frame) => probe.evaluate(() => [...window.probe.port.capabilities]);

/** What each profile offers, in the closed list's order (the probe declares inline and fullscreen). */
const profiles = [
	{
		name: 'chatgpt',
		query: 'host=chatgpt',
		openai: true,
		offers: [
			'callTool',
			'sendMessage',
			'draftMessage',
			'openLink',
			// No requestDisplayMode: ChatGPT lists fullscreen only, so there is no mode to ask for.
			'updateModelContext',
			'reportSize',
			'viewState',
			'floatingPanels'
		]
	},
	{
		name: 'claude inline',
		query: 'host=claude',
		openai: false,
		offers: [
			'callTool',
			'sendMessage',
			'openLink',
			'requestDisplayMode',
			'downloadFile',
			'reportSize'
		]
	},
	{
		name: 'claude fullscreen',
		query: 'host=claude&mode=fullscreen',
		openai: false,
		offers: [
			'callTool',
			'sendMessage',
			'openLink',
			'requestDisplayMode',
			'downloadFile',
			'reportSize'
		]
	},
	{
		name: 'codex',
		query: 'host=codex',
		openai: false,
		offers: ['callTool', 'sendMessage', 'openLink', 'requestDisplayMode', 'reportSize']
	},
	{
		name: 'codex fullscreen',
		query: 'host=codex&mode=fullscreen',
		openai: false,
		offers: [
			'callTool',
			'sendMessage',
			'openLink',
			'requestDisplayMode',
			'reportSize',
			'floatingPanels'
		]
	},
	{
		name: 'bare',
		query: 'host=bare',
		openai: false,
		offers: ['requestDisplayMode', 'reportSize', 'floatingPanels']
	}
] as const;

/** Each action the probe can run, and the request the host should get for it. */
const actions: readonly {
	readonly capability: string;
	readonly run: () => Promise<unknown>;
	readonly method: string;
	readonly params: Record<string, unknown>;
}[] = [
	{
		capability: 'callTool',
		run: () => window.probe.port.callTool('knead.echo', { a: 1 }),
		method: 'tools/call',
		params: { name: 'knead.echo', arguments: { a: 1 } }
	},
	{
		capability: 'sendMessage',
		run: () => window.probe.port.sendMessage('Hi'),
		method: 'ui/message',
		params: { role: 'user', content: [{ type: 'text', text: 'Hi' }] }
	},
	{
		capability: 'draftMessage',
		run: () => window.probe.port.sendMessage('Hi', { draft: true, title: 'Greeting' }),
		method: 'ui/message',
		params: {
			role: 'user',
			content: [{ type: 'text', text: 'Hi', _meta: { 'openai/title': 'Greeting' } }],
			_meta: { 'openai/message': { target: 'active', send: false } }
		}
	},
	{
		capability: 'openLink',
		run: () => window.probe.port.openLink('https://example.com/'),
		method: 'ui/open-link',
		params: { url: 'https://example.com/' }
	},
	{
		capability: 'updateModelContext',
		run: () => window.probe.port.updateModelContext({ structuredContent: { a: 1 } }),
		method: 'ui/update-model-context',
		params: { structuredContent: { a: 1 } }
	},
	{
		capability: 'downloadFile',
		run: () => window.probe.port.downloadFile({ name: 'a b.txt', data: 'hi' }),
		method: 'ui/download-file',
		params: {
			contents: [
				{
					type: 'resource',
					resource: { uri: 'file:///a%20b.txt', mimeType: 'text/plain', text: 'hi' }
				}
			]
		}
	}
];

for (const profile of profiles) {
	test(`${profile.name}: the port offers exactly what the host reports`, async ({
		context,
		page
	}) => {
		if (profile.openai) await fakeOpenai(context);
		const probe = await openProbe(page, profile.query);
		expect(await capabilities(probe)).toEqual(profile.offers);
		expect(await probe.evaluate(() => window.probe.port.can('floatingPanels'))).toBe(
			(profile.offers as readonly string[]).includes('floatingPanels')
		);
		expect(await probe.evaluate(() => window.probe.port.can('haptics'))).toBe(false);
	});

	test(`${profile.name}: offered actions reach the host, the others resolve unsupported`, async ({
		context,
		page
	}) => {
		if (profile.openai) await fakeOpenai(context);
		const probe = await openProbe(page, profile.query);
		const offers: readonly string[] = profile.offers;
		for (const action of actions) {
			const before = (await calls(page)).length;
			const result = await probe.evaluate(action.run);
			const sent = (await calls(page)).slice(before);
			if (offers.includes(action.capability)) {
				expect(result, action.capability).toMatchObject({ ok: true });
				expect(sent, action.capability).toHaveLength(1);
				expect(sent[0].method).toBe(action.method);
				// The SDK adds its own progress token to a tool call; the rest is exact.
				const { _meta, ...params } = sent[0].params;
				if (action.capability === 'draftMessage') expect(_meta).toEqual(action.params._meta);
				else if (action.method !== 'tools/call') expect(_meta).toBeUndefined();
				const { _meta: _expected, ...expected } = action.params;
				expect(params, action.capability).toEqual(expected);
			} else {
				expect(result, action.capability).toEqual({ ok: false, reason: 'unsupported' });
				expect(sent, action.capability).toEqual([]);
			}
		}
		// The other display mode: asked for where offered, granted, and the port shows it.
		const current = await probe.evaluate(() => window.probe.port.displayMode);
		const other = current === 'inline' ? ('fullscreen' as const) : ('inline' as const);
		const before = (await calls(page)).length;
		const mode = await probe.evaluate((to) => window.probe.port.requestDisplayMode(to), other);
		const asked = (await calls(page)).slice(before);
		if (offers.includes('requestDisplayMode')) {
			expect(mode).toBe(other);
			expect(asked).toEqual([{ method: 'ui/request-display-mode', params: { mode: other } }]);
		} else {
			expect(mode).toBe(current);
			expect(asked).toEqual([]);
		}

		// View state, only through window.openai: without it, unsupported and nothing written.
		if (!profile.openai) {
			const calledBefore = (await calls(page)).length;
			expect(await probe.evaluate(() => window.probe.port.saveViewState({ a: 1 }))).toEqual({
				ok: false,
				reason: 'unsupported'
			});
			expect(await probe.evaluate(() => window.openaiFake?.writes ?? [])).toEqual([]);
			expect((await calls(page)).length).toBe(calledBefore);
		} else {
			expect(await probe.evaluate(() => window.probe.port.saveViewState({ a: 1 }))).toEqual({
				ok: true,
				value: { a: 1 }
			});
			expect(await probe.evaluate(() => window.openaiFake!.writes)).toEqual([{ a: 1 }]);
		}

		// A size is a notification, sent wherever the frame is connected.
		await probe.evaluate(() => window.probe.port.reportSize({ height: 300 }));
		await expect
			.poll(async () => (await calls(page)).at(-1))
			.toEqual({ method: 'ui/notifications/size-changed', params: { height: 300 } });
	});
}

test('a tool result comes back as the port’s, and an isError result is still ok', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=codex');
	expect(await probe.evaluate(() => window.probe.port.callTool('knead.echo', { a: 1 }))).toEqual({
		ok: true,
		value: {
			content: [{ type: 'text', text: 'Codex stub ran knead.echo' }],
			structuredContent: { tool: 'knead.echo', arguments: { a: 1 } }
		}
	});
	await page.evaluate(() =>
		window.harness.respond('tools/call', {
			content: [{ type: 'text', text: 'no such city' }],
			isError: true
		})
	);
	expect(await probe.evaluate(() => window.probe.port.callTool('knead.echo'))).toEqual({
		ok: true,
		value: { content: [{ type: 'text', text: 'no such city' }], isError: true }
	});
});

test('a draft where the host offers none is unsupported and sends nothing', async ({ page }) => {
	const probe = await openProbe(page, 'host=claude');
	expect(await probe.evaluate(() => window.probe.port.sendMessage('Hi', { draft: true }))).toEqual({
		ok: false,
		reason: 'unsupported'
	});
	expect(await calls(page)).toEqual([]);
});

test('a host that refuses or fails: the action resolves failed and nothing throws', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=claude');
	for (const method of ['ui/open-link', 'ui/message', 'ui/download-file']) {
		await page.evaluate((name) => window.harness.respond(name, { isError: true }), method);
	}
	expect(await probe.evaluate(() => window.probe.port.openLink('https://example.com/'))).toEqual({
		ok: false,
		reason: 'failed',
		message: 'The host refused to open the link.'
	});
	expect(await probe.evaluate(() => window.probe.port.sendMessage('Hi'))).toMatchObject({
		ok: false,
		reason: 'failed'
	});
	expect(
		await probe.evaluate(() => window.probe.port.downloadFile({ name: 'a.txt', data: 'a' }))
	).toMatchObject({ ok: false, reason: 'failed' });

	await page.evaluate(() => window.harness.respond('ui/open-link', 'error'));
	expect(
		await probe.evaluate(() => window.probe.port.openLink('https://example.com/'))
	).toMatchObject({ ok: false, reason: 'failed' });
});

test('a display mode request: granted at once, and a mode the frame never declared is not asked', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=chatgpt&modes=inline,fullscreen,pip');
	expect(await probe.evaluate(() => window.probe.port.displayMode)).toBe('fullscreen');
	// The probe declares inline and fullscreen only.
	expect(await probe.evaluate(() => window.probe.port.requestDisplayMode('pip'))).toBe(
		'fullscreen'
	);
	expect(await calls(page)).toEqual([]);

	const granted = await probe.evaluate(async () => {
		const mode = await window.probe.port.requestDisplayMode('inline');
		return { mode, now: window.probe.port.displayMode };
	});
	expect(granted).toEqual({ mode: 'inline', now: 'inline' });
	expect(await calls(page)).toEqual([
		{ method: 'ui/request-display-mode', params: { mode: 'inline' } }
	]);
	// Now inline, the frame can still ask for fullscreen.
	expect(await capabilities(probe)).toContain('requestDisplayMode');
});

test('downloads: a Blob, a data: URL and an https URL; any other scheme fails', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=claude');
	const results = await probe.evaluate(async () => {
		const port = window.probe.port;
		const blob = new Blob([new Uint8Array([0, 1, 2, 255])], { type: 'application/x-test' });
		return [
			await port.downloadFile({ name: 'b.bin', data: blob }),
			await port.downloadFile({ name: 't.txt', url: 'data:text/plain,hello%20there' }),
			await port.downloadFile({ name: 'r.pdf', url: 'https://example.com/r.pdf' }),
			await port.downloadFile({ name: 'x', url: 'javascript:alert(1)' })
		];
	});
	expect(results.slice(0, 3)).toEqual([
		{ ok: true, value: undefined },
		{ ok: true, value: undefined },
		{ ok: true, value: undefined }
	]);
	expect(results[3]).toMatchObject({ ok: false, reason: 'failed' });
	expect((await calls(page)).map((call) => call.params.contents)).toEqual([
		[
			{
				type: 'resource',
				resource: { uri: 'file:///b.bin', mimeType: 'application/x-test', blob: 'AAEC/w==' }
			}
		],
		[
			{
				type: 'resource',
				resource: { uri: 'file:///t.txt', mimeType: 'text/plain', text: 'hello there' }
			}
		],
		[{ type: 'resource_link', uri: 'https://example.com/r.pdf', name: 'r.pdf' }]
	]);
});

test('ChatGPT view state: read from window.openai, saved through it, and following set_globals', async ({
	context,
	page
}) => {
	await fakeOpenai(context, { a: 1 });
	const probe = await openProbe(page, 'host=chatgpt');
	expect(await probe.evaluate(() => window.probe.port.viewState)).toEqual({ a: 1 });
	expect(await probe.evaluate(() => window.probe.port.saveViewState({ b: 2 }))).toEqual({
		ok: true,
		value: { a: 1, b: 2 }
	});
	expect(await probe.evaluate(() => window.openaiFake!.writes)).toEqual([{ a: 1, b: 2 }]);
	expect(await probe.evaluate(() => window.probe.port.viewState)).toEqual({ a: 1, b: 2 });

	await probe.evaluate(() =>
		window.dispatchEvent(
			new CustomEvent('openai:set_globals', { detail: { globals: { widgetState: { c: 3 } } } })
		)
	);
	expect(await probe.evaluate(() => window.probe.port.viewState)).toEqual({ c: 3 });
});

test('ChatGPT without window.openai keeps no view state', async ({ page }) => {
	const probe = await openProbe(page, 'host=chatgpt');
	expect(await probe.evaluate(() => window.probe.port.can('viewState'))).toBe(false);
	expect(await probe.evaluate(() => window.probe.port.viewState)).toBeUndefined();
	expect(await probe.evaluate(() => window.probe.port.saveViewState({ a: 1 }))).toEqual({
		ok: false,
		reason: 'unsupported'
	});
});

test('a tool result sent at initialize reaches a listener added later, once', async ({ page }) => {
	const probe = await openProbe(page, 'host=chatgpt&result=init');
	expect(await probe.evaluate(() => window.probe.events)).toEqual([]);
	await probe.evaluate(() => window.probe.listen());
	await expect
		.poll(() => probe.evaluate(() => window.probe.events))
		.toEqual([
			{
				event: 'toolresult',
				detail: {
					content: [{ type: 'text', text: 'opened at initialize' }],
					structuredContent: { opened: 'init' }
				}
			}
		]);
	// Once: a short wait later there is still one.
	await page.waitForTimeout(100);
	expect(await probe.evaluate(() => window.probe.events.length)).toBe(1);
});

test('tool input (partial, then whole), a result and a cancellation arrive in order', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=codex');
	await probe.evaluate(() => window.probe.listen());
	await page.evaluate(async () => {
		await window.harness.toolInputPartial({ city: 'Os' });
		await window.harness.toolInput({ city: 'Oslo' });
		await window.harness.toolResult({
			structuredContent: { forecast: 'snow' },
			_meta: { token: 'once' }
		});
		await window.harness.toolCancelled('user');
	});
	await expect
		.poll(() => probe.evaluate(() => window.probe.events))
		.toEqual([
			{ event: 'toolinput', detail: { arguments: { city: 'Os' }, partial: true } },
			{ event: 'toolinput', detail: { arguments: { city: 'Oslo' }, partial: false } },
			// The SDK's schema fills in an empty content list the host left out.
			{
				event: 'toolresult',
				detail: { content: [], structuredContent: { forecast: 'snow' }, _meta: { token: 'once' } }
			},
			{ event: 'toolcancelled', detail: { reason: 'user' } }
		]);
});

test('the opening tool and the deep link are the host’s, live', async ({ page }) => {
	const probe = await openProbe(page, 'host=chatgpt');
	const read = () =>
		probe.evaluate(() => ({
			toolName: window.probe.connection.toolName,
			deepLink: window.probe.connection.deepLink
		}));
	expect(await read()).toEqual({ toolName: 'knead.showcase.open', deepLink: '/showcase/open' });
	await page.evaluate(() =>
		window.harness.update({
			toolInfo: { tool: { name: 'knead.other', inputSchema: { type: 'object' } } },
			'openai/deepLink': { url: 'https://elsewhere.example/' }
		})
	);
	await expect.poll(read).toEqual({ toolName: 'knead.other' });

	const bare = await openProbe(page, 'host=bare');
	expect(
		await bare.evaluate(() => ({
			toolName: window.probe.connection.toolName ?? 'none',
			deepLink: window.probe.connection.deepLink ?? 'none'
		}))
	).toEqual({ toolName: 'none', deepLink: 'none' });
});

test('one host session per frame: a second connect is the same connection', async ({ page }) => {
	const probe = await openProbe(page, 'host=codex');
	expect(await probe.evaluate(() => window.probe.again())).toBe(true);
	await page.waitForTimeout(100);
	expect(await page.evaluate(() => window.harness.initializations)).toBe(1);
});

test('no host around the frame: nothing offered, every action unsupported, one warning', async ({
	page
}) => {
	const warnings: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'warning' && message.text().startsWith('Knead: '))
			warnings.push(message.text());
	});
	await page.goto(`${origin}/probe/index.html`);
	await page.waitForFunction(() => window.probe !== undefined);
	expect(await page.evaluate(() => window.probe.connection.ready)).toBe(false);
	expect(await page.evaluate(() => [...window.probe.port.capabilities])).toEqual([]);
	const results = await page.evaluate(async () => {
		const port = window.probe.port;
		return [
			await port.callTool('knead.echo'),
			await port.sendMessage('Hi'),
			await port.openLink('https://example.com/'),
			await port.downloadFile({ name: 'a.txt', data: 'a' }),
			await port.saveViewState({ a: 1 })
		];
	});
	for (const result of results) expect(result).toEqual({ ok: false, reason: 'unsupported' });
	expect(await page.evaluate(() => window.probe.port.requestDisplayMode('fullscreen'))).toBe(
		'inline'
	);
	expect(warnings).toHaveLength(1);
	expect(warnings[0]).toMatch(/no MCP Apps host/);
});

test('ChatGPT fullscreen: the port keeps its floating composer clear though it reports 0', async ({
	page
}) => {
	const probe = await openProbe(page, 'host=chatgpt');
	const read = () =>
		probe.evaluate(() => ({
			port: window.probe.port.bottomInset,
			reported: window.probe.connection.reported?.safeAreaInsets?.bottom,
			mode: window.probe.port.displayMode
		}));
	expect(await read()).toEqual({ port: 112, reported: 0, mode: 'fullscreen' });

	// A larger reported inset wins.
	await page.evaluate(() =>
		window.harness.update({ safeAreaInsets: { top: 0, right: 0, bottom: 140, left: 0 } })
	);
	await expect.poll(read).toEqual({ port: 140, reported: 140, mode: 'fullscreen' });

	// Inline, the composer sits below the conversation: the reported inset stands.
	const inline = await openProbe(page, 'host=chatgpt&mode=inline&modes=inline,fullscreen&inset=8');
	expect(await inline.evaluate(() => window.probe.port.bottomInset)).toBe(8);
	// Granted fullscreen, the clearance applies at once.
	expect(await inline.evaluate(() => window.probe.port.requestDisplayMode('fullscreen'))).toBe(
		'fullscreen'
	);
	expect(await inline.evaluate(() => window.probe.port.bottomInset)).toBe(112);
});
