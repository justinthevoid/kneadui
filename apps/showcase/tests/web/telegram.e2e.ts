// The Telegram adapter in a browser. /consumer/telegram runs the real adapter over
// a stub of Telegram: size, inset and colour changes arrive live, Back and haptics fire, view state
// survives a reload through CloudStorage and stays in memory without it, and an old client reports
// what it lacks instead of throwing. Then the same adapter over Telegram's own events, as the phone
// app and the web client speak them, with no Telegram script on the page. No real client is tested.
import { expect, test, type Page } from '@playwright/test';
import type { TelegramConnection } from '@kneadui/host/telegram';
import type { TelegramStub } from '@kneadui/host/stubs';
import { kneadHostCapabilities } from '../../../../packages/core/src/lib/host/normalise.ts';
import { onPageError } from '../page-errors.ts';

declare global {
	interface Window {
		telegram: {
			stub: TelegramStub | undefined;
			connection: TelegramConnection;
			again: () => TelegramConnection;
		};
	}
}

let problems: string[] = [];
let warnings: string[] = [];
let outside: string[] = [];

test.beforeEach(async ({ page, baseURL }) => {
	problems = [];
	warnings = [];
	outside = [];
	onPageError(page, (message) => problems.push(message));
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(message.text());
		if (message.type() === 'warning') warnings.push(message.text());
	});
	page.on('request', (request) => {
		if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(baseURL!))
			outside.push(request.url());
	});
	await page.setViewportSize({ width: 390, height: 844 });
});

test.afterEach(() => {
	expect(problems).toEqual([]);
	expect(outside, "nothing is fetched, Telegram's script least of all").toEqual([]);
});

async function open(page: Page, query = '') {
	await page.goto(`/consumer/telegram${query}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const connected = (page: Page) => page.evaluate(() => window.telegram.connection.ready);
const field = (page: Page, name: string) => page.locator(`[data-field="${name}"]`);
const changes = (page: Page) => page.locator('[data-log="change"] li');
const result = (page: Page, id: string) => page.locator(`[data-result="${id}"]`);
const click = (page: Page, id: string) => page.locator(`[data-action="${id}"]`).click();
const calls = (page: Page) => page.evaluate(() => window.telegram.stub!.calls);

async function expectOffers(page: Page, offers: readonly string[]) {
	for (const capability of kneadHostCapabilities)
		await expect(page.locator(`[data-capability="${capability}"]`)).toHaveAttribute(
			'data-offered',
			String(offers.includes(capability))
		);
}

const everything = ['openLink', 'viewState', 'floatingPanels', 'haptics', 'back', 'holdSwipes'];

test('a current client: its context, its offers, one session, and it is told the app is ready', async ({
	page
}) => {
	await open(page);
	expect(await connected(page)).toBe(true);
	await expect(field(page, 'client')).toHaveText('ios 8.0');
	await expect(field(page, 'theme')).toHaveText('light');
	await expect(field(page, 'locale')).toHaveText('en');
	await expect(field(page, 'display-mode')).toHaveText('fullscreen');
	await expect(field(page, 'height')).toHaveText('exact 760 px');
	await expect(field(page, 'width')).toHaveText(/^measured \d+ px$/);
	await expect(field(page, 'view-state')).toHaveText('{}');
	await expectOffers(page, everything);
	expect((await calls(page)).map((call) => call.method)).toEqual([
		'BackButton.hide',
		'ready',
		'expand'
	]);
	expect(await page.evaluate(() => window.telegram.again() === window.telegram.connection)).toBe(
		true
	);
	expect(warnings).toEqual([]);
});

test('size, inset and colour changes arrive live, one change event each', async ({ page }) => {
	await open(page);
	await connected(page);
	await expect(field(page, 'view-state')).toHaveText('{}');
	const before = await changes(page).count();

	// While the user drags, the port's stable height holds; the connection has the moving one.
	await page.evaluate(() => window.telegram.stub!.setHeight(500, { stable: false }));
	expect(await page.evaluate(() => window.telegram.connection.viewportHeight)).toBe(500);
	await page.waitForTimeout(100);
	await expect(field(page, 'height')).toHaveText('exact 760 px');
	await expect(changes(page)).toHaveCount(before);
	await page.evaluate(() => window.telegram.stub!.setHeight(620));
	await expect(field(page, 'height')).toHaveText('exact 620 px');
	await expect(changes(page)).toHaveCount(before + 1);
	await expect(changes(page).last()).toHaveText('height');

	// The device's inset and the one Telegram's controls cover add up.
	await page.evaluate(() => window.telegram.stub!.setInsets({ safe: { top: 47, bottom: 34 } }));
	await expect(field(page, 'bottom-inset')).toHaveText('34 px');
	await page.evaluate(() => window.telegram.stub!.setInsets({ content: { top: 46, bottom: 10 } }));
	await expect(field(page, 'bottom-inset')).toHaveText('44 px');
	await expect(changes(page).last()).toHaveText('bottomInset');
	expect(await page.evaluate(() => ({ ...window.telegram.connection.insets }))).toEqual({
		top: 93,
		right: 0,
		bottom: 44,
		left: 0
	});
	await expect(page.locator('main')).toHaveCSS('padding-top', '109px');

	// A theme switch brings the colours with it, all the way to Knead's own tokens.
	const provider = page.locator('main [data-knead-theme]').first();
	const token = (name: string) =>
		provider.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name).trim(), name);
	expect(await token('--knead-accent')).toBe('#007aff');
	await page.evaluate(() =>
		window.telegram.stub!.setTheme('dark', {
			button_color: '#ff8800',
			subtitle_text_color: 'url(x)'
		})
	);
	await expect(field(page, 'theme')).toHaveText('dark');
	await expect(provider).toHaveAttribute('data-mode', 'dark');
	expect(await token('--knead-accent')).toBe('#ff8800');
	expect(await token('--knead-surface-raised')).toBe('#17212b');
	// What isn't a colour is dropped for the neutral fallback.
	expect(await token('--knead-tone-neutral-text')).toBe('#b4b4b4');
	await expect(changes(page).last()).toHaveText('theme, colors');
});

test('Back shows while held and its press arrives; haptics and links reach Telegram', async ({
	page
}) => {
	await open(page);
	const shown = () => page.evaluate(() => window.telegram.stub!.backShown);
	const press = () => page.evaluate(() => window.telegram.stub!.pressBack());
	expect(await shown()).toBe(false);
	await click(page, 'back');
	expect(await shown()).toBe(true);
	await press();
	await expect(result(page, 'back')).toHaveText('pressed');
	await click(page, 'back');
	expect(await shown()).toBe(false);
	await press();
	await expect(result(page, 'back')).toHaveText('released');

	const start = (await calls(page)).length;
	await page.evaluate(() => {
		const { port } = window.telegram.connection;
		for (const kind of ['light', 'medium', 'heavy', 'success', 'error', 'selection'] as const)
			port.haptic(kind);
		port.haptic('unheard of' as never);
	});
	expect((await calls(page)).slice(start)).toEqual([
		{ method: 'HapticFeedback.impactOccurred', args: ['light'] },
		{ method: 'HapticFeedback.impactOccurred', args: ['medium'] },
		{ method: 'HapticFeedback.impactOccurred', args: ['heavy'] },
		{ method: 'HapticFeedback.notificationOccurred', args: ['success'] },
		{ method: 'HapticFeedback.notificationOccurred', args: ['error'] },
		{ method: 'HapticFeedback.selectionChanged', args: [] }
	]);

	await click(page, 'openLink');
	await expect(result(page, 'openLink')).toHaveText('ok');
	expect((await calls(page)).at(-1)).toEqual({
		method: 'openLink',
		args: ['https://example.com/knead']
	});
	expect(
		await page.evaluate(() => window.telegram.connection.port.openLink('mailto:a@example.com'))
	).toMatchObject({ ok: false, reason: 'failed' });
	// What Telegram has no way to do is reported, not thrown.
	await click(page, 'callTool');
	await expect(result(page, 'callTool')).toHaveText('unsupported');
});

test('view state survives a reload through CloudStorage', async ({ page }) => {
	await open(page);
	await connected(page);
	await click(page, 'saveViewState');
	await click(page, 'patchViewState');
	await expect(result(page, 'patchViewState')).toHaveText('ok');
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"c":3}');
	expect((await calls(page)).at(-1)).toEqual({
		method: 'CloudStorage.setItem',
		args: ['knead-view-state', '{"a":1,"c":3}']
	});
	await open(page);
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"c":3}');
});

test('a save that Telegram would refuse or fails leaves the last kept state', async ({ page }) => {
	await open(page);
	await connected(page);
	const save = (patch: Record<string, unknown>) =>
		page.evaluate((patch) => window.telegram.connection.port.saveViewState(patch), patch);
	expect(await save({ a: 1 })).toEqual({ ok: true, value: { a: 1 } });
	// The largest value Telegram takes, then one character more.
	const room = 4096 - '{"a":1,"b":""}'.length;
	expect(await save({ b: 'x'.repeat(room) })).toMatchObject({ ok: true });
	expect(await save({ b: 'x'.repeat(room + 1) })).toEqual({
		ok: false,
		reason: 'failed',
		message: 'The view state is 4097 characters; Telegram keeps at most 4096.'
	});
	expect(await save({ b: 2 })).toEqual({ ok: true, value: { a: 1, b: 2 } });
	await page.evaluate(() => window.telegram.stub!.setCloud('fails'));
	expect(await save({ c: 3 })).toEqual({ ok: false, reason: 'failed', message: 'STUB_ERROR' });
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"b":2}');
});

test('CloudStorage that fails or never answers: memory for the visit, nothing overwritten', async ({
	page
}) => {
	await open(page);
	await connected(page);
	await click(page, 'saveViewState');
	await expect(result(page, 'saveViewState')).toHaveText('ok');

	await page.clock.install();
	for (const cloud of ['fails', 'silent'] as const) {
		await open(page, `?cloud=${cloud}`);
		if (cloud === 'silent') {
			// Until it has answered, a save could overwrite what it holds, so none is taken.
			await click(page, 'patchViewState');
			await expect(result(page, 'patchViewState')).toHaveText('unsupported');
		}
		await page.clock.runFor(9000);
		expect(await connected(page)).toBe(true);
		await expectOffers(
			page,
			everything.filter((name) => name !== 'viewState')
		);
		await click(page, 'patchViewState');
		await expect(result(page, 'patchViewState')).toHaveText('ok');
		await expect(field(page, 'view-state')).toHaveText('{"c":3}');
		expect(warnings.at(-1)).toContain('kept for this visit only');
	}
	await open(page);
	await page.clock.runFor(100);
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"b":2}');
});

test('a client too old for CloudStorage keeps view state in memory, and a reload loses it', async ({
	page
}) => {
	await open(page, '?version=6.8');
	await connected(page);
	await expectOffers(page, ['openLink', 'floatingPanels', 'haptics', 'back']);
	await click(page, 'saveViewState');
	await expect(result(page, 'saveViewState')).toHaveText('ok');
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"b":2}');
	await open(page, '?version=6.8');
	await connected(page);
	await expect(field(page, 'view-state')).toHaveText('{}');
	expect(warnings).toEqual([]);
});

test('the oldest client reports what it lacks, and every action resolves without throwing', async ({
	page
}) => {
	await open(page, '?version=6.0');
	expect(await connected(page)).toBe(true);
	await expectOffers(page, ['floatingPanels']);
	await click(page, 'openLink');
	await expect(result(page, 'openLink')).toHaveText('unsupported');
	await click(page, 'haptic');
	await expect(result(page, 'haptic')).toHaveText('no-op');
	await click(page, 'back');
	await expect(result(page, 'back')).toHaveText('no-op');
	expect((await calls(page)).map((call) => call.method)).toEqual(['ready', 'expand']);
});

test('no Telegram around the page: the plain-web context, nothing offered, one warning', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	// Telegram's script makes its object in any browser; that alone isn't Telegram.
	await page.addInitScript(() => {
		Object.assign(window, {
			Telegram: { WebApp: { initData: '', platform: 'unknown', version: '6.0' } }
		});
	});
	await open(page, '?stub=none');
	expect(await connected(page)).toBe(false);
	await expect(field(page, 'client')).toHaveText('not in Telegram');
	await expect(field(page, 'theme')).toHaveText('dark');
	await expect(field(page, 'display-mode')).toHaveText('inline');
	await expectOffers(page, []);
	await click(page, 'saveViewState');
	await expect(result(page, 'saveViewState')).toHaveText('unsupported');
	expect(warnings.filter((text) => text.includes('no Telegram'))).toHaveLength(1);
});

/** Launch data as Telegram puts it in the page's fragment. */
const launch = `#${new URLSearchParams({
	tgWebAppData: new URLSearchParams({
		user: JSON.stringify({ id: 1, language_code: 'de' }),
		hash: 'x'
	}).toString(),
	tgWebAppVersion: '8.0',
	tgWebAppPlatform: 'android',
	tgWebAppThemeParams: JSON.stringify({ bg_color: '#17212b', button_color: '#5288c1' })
})}`;

test("without Telegram's script: the phone app's own events, both ways, and across a reload", async ({
	page
}) => {
	// Telegram's side: records what the page posts and answers CloudStorage calls from sessionStorage.
	await page.addInitScript(() => {
		const posted: { type: string; data: Record<string, unknown> }[] = [];
		const send = (type: string, data: unknown) =>
			(
				window as unknown as {
					Telegram: { WebView: { receiveEvent(type: string, data: unknown): void } };
				}
			).Telegram.WebView.receiveEvent(type, data);
		Object.assign(window, {
			posted,
			send,
			TelegramWebviewProxy: {
				postEvent(type: string, json: string) {
					const data = JSON.parse(json);
					posted.push({ type, data });
					if (type !== 'web_app_invoke_custom_method') return;
					const { req_id, method, params } = data;
					if (method === 'saveStorageValue') sessionStorage.setItem(params.key, params.value);
					const result =
						method === 'saveStorageValue'
							? true
							: { [params.keys[0]]: sessionStorage.getItem(params.keys[0]) ?? '' };
					setTimeout(() => send('custom_method_invoked', { req_id, result }), 0);
				}
			}
		});
	});
	type Fake = Window & {
		posted: { type: string; data: unknown }[];
		send(type: string, data: unknown): void;
	};
	const send = (type: string, data: unknown) =>
		page.evaluate(({ type, data }) => (window as unknown as Fake).send(type, data), { type, data });
	const posted = () => page.evaluate(() => (window as unknown as Fake).posted);

	await open(page, `?stub=none${launch}`);
	expect(await connected(page)).toBe(true);
	await expect(field(page, 'client')).toHaveText('android 8.0');
	await expect(field(page, 'theme')).toHaveText('dark');
	await expect(field(page, 'locale')).toHaveText('de');
	await expectOffers(page, everything);
	expect((await posted()).map(({ type }) => type)).toEqual([
		'web_app_request_theme',
		'web_app_request_viewport',
		'web_app_request_safe_area',
		'web_app_request_content_safe_area',
		'web_app_setup_back_button',
		'web_app_ready',
		'web_app_expand',
		'web_app_invoke_custom_method'
	]);
	// Telegram hasn't said a height yet, so the port measures.
	await expect(field(page, 'height')).toHaveText(/^measured/);

	await send('viewport_changed', { height: 700, is_state_stable: true, is_expanded: true });
	await expect(field(page, 'height')).toHaveText('exact 700 px');
	await send('viewport_changed', { height: 400, is_state_stable: false, is_expanded: false });
	expect(await page.evaluate(() => window.telegram.connection.viewportHeight)).toBe(400);
	await expect(field(page, 'height')).toHaveText('exact 700 px');
	await send('safe_area_changed', { top: 0, bottom: 34, left: 0, right: 0 });
	await send('content_safe_area_changed', { top: 0, bottom: 6, left: 0, right: 0 });
	await expect(field(page, 'bottom-inset')).toHaveText('40 px');
	await send('theme_changed', { theme_params: { bg_color: '#ffffff' } });
	await expect(field(page, 'theme')).toHaveText('light');

	await click(page, 'back');
	expect((await posted()).at(-1)).toEqual({
		type: 'web_app_setup_back_button',
		data: { is_visible: true }
	});
	await send('back_button_pressed', null);
	await expect(result(page, 'back')).toHaveText('pressed');
	await click(page, 'haptic');
	expect((await posted()).at(-1)).toEqual({
		type: 'web_app_trigger_haptic_feedback',
		data: { type: 'impact', impact_style: 'light' }
	});
	await click(page, 'openLink');
	expect((await posted()).at(-1)).toEqual({
		type: 'web_app_open_link',
		data: { url: 'https://example.com/knead' }
	});
	await page.evaluate(() => window.telegram.connection.port.holdSwipes!()());
	expect((await posted()).slice(-2)).toEqual([
		{ type: 'web_app_setup_swipe_behavior', data: { allow_vertical_swipe: false } },
		{ type: 'web_app_setup_swipe_behavior', data: { allow_vertical_swipe: true } }
	]);
	await click(page, 'saveViewState');
	await expect(result(page, 'saveViewState')).toHaveText('ok');

	// A reload that lost the fragment still knows Telegram, and gets its view state back.
	await page.goto('about:blank');
	await open(page, '?stub=none');
	await expect(field(page, 'client')).toHaveText('android 8.0');
	await expect(field(page, 'view-state')).toHaveText('{"a":1,"b":2}');
});

/**
 * Opens the app in a frame of a page at `parent`, which notes what the frame posts. The app gets an
 * https origin of its own: Chromium keeps a public page from framing a loopback address.
 */
async function openFramed(page: Page, parent: string, baseURL: string) {
	const site = 'https://app.test';
	await page.route(`${site}/**`, async (route) => {
		const url = route.request().url().replace(site, baseURL);
		await route.fulfill({ response: await route.fetch({ url }) });
	});
	await page.route(parent, (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<link rel="icon" href="data:," /><script>
				window.got = [];
				addEventListener('message', (event) => got.push(JSON.parse(event.data).eventType));
			</script><iframe src="${site}/consumer/telegram?stub=none${launch.replaceAll('&', '&amp;')}"></iframe>`
		})
	);
	await page.goto(parent);
	const app = page.frameLocator('iframe');
	await expect(app.locator('main')).toHaveAttribute('data-ready', 'true');
	// Everything else came from the two stand-ins.
	expect(outside.filter((url) => url !== parent && !url.startsWith(`${site}/`))).toEqual([]);
	outside = [];
	return {
		app,
		got: () => page.evaluate(() => (window as unknown as { got: string[] }).got),
		send: (height: number) =>
			page.evaluate((height) => {
				const eventData = { height, is_state_stable: true };
				window.frames[0].postMessage(
					JSON.stringify({ eventType: 'viewport_changed', eventData }),
					'*'
				);
			}, height)
	};
}

test("in Telegram's web client the page talks to the client around it", async ({
	page,
	baseURL
}) => {
	const { app, got, send } = await openFramed(page, 'https://web.telegram.org/k/', baseURL!);
	await expect.poll(got).toContain('web_app_ready');
	await send(555);
	await expect(app.locator('[data-field="height"]')).toHaveText('exact 555 px');
});

test('a page of any other site around the app hears nothing and is not believed', async ({
	page,
	baseURL
}) => {
	const { app, got, send } = await openFramed(page, 'https://elsewhere.test/', baseURL!);
	await send(555);
	await page.waitForTimeout(200);
	expect(await got()).toEqual([]);
	await expect(app.locator('[data-field="height"]')).toHaveText(/^measured/);
	// The browser says so for each message it didn't deliver.
	const undelivered = /Failed to execute .postMessage.|Unable to post message|target origin/;
	expect(problems.filter((text) => !undelivered.test(text))).toEqual([]);
	problems = [];
});
