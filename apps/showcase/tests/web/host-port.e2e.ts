// The host port against each stub host (AD-5, AD-6). /consumer/host runs a test part
// that reads only the port, through the built @kneadui/core/host and @kneadui/host/stubs: it shows
// each stub's context exactly as its profile says (measured where the profile reports no size), an
// unknown capability taking its fallback, a panel floating only where floating panels are allowed,
// live changes with one change event, actions recorded only where offered, and inbound tool events
// in order. With ?host=none it reads core's plain-web default.
import { expect, test, type Page } from '@playwright/test';
import type { KneadHostStub } from '@kneadui/host/stubs';
import { kneadHostCapabilities } from '../../../../packages/core/src/lib/host/normalise.ts';
import {
	kneadHostStubNames,
	kneadHostStubProfiles,
	type KneadHostStubName
} from '../../../../packages/host/src/lib/stubs/profiles.ts';
import { onPageError } from '../page-errors.ts';

declare global {
	interface Window {
		kneadHostStub: KneadHostStub | undefined;
	}
}

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
	pageErrors = [];
	onPageError(page, (message) => pageErrors.push(message));
	await page.setViewportSize({ width: 1280, height: 900 });
});

test.afterEach(() => {
	expect(pageErrors).toEqual([]);
});

async function open(page: Page, host: KneadHostStubName | 'none') {
	await page.goto(`/consumer/host?host=${host}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(page.locator('[data-probe]')).toBeVisible();
}

const field = (page: Page, name: string) => page.locator(`[data-probe] [data-field="${name}"]`);
const changeLog = (page: Page) => page.locator('[data-log="change"] li');
const inboundLog = (page: Page) => page.locator('[data-log="inbound"] li');

/** The frame's viewport, as the port measures it. */
const viewport = (page: Page) =>
	page.evaluate(() => ({
		width: document.documentElement.clientWidth,
		height: document.documentElement.clientHeight
	}));

const sizeText = (size: { kind: string; px: number } | undefined, measured: number) =>
	size ? `${size.kind} ${size.px} px` : `measured ${measured} px`;

for (const name of kneadHostStubNames) {
	const profile = kneadHostStubProfiles[name];
	const { report } = profile;
	const inCard = report.displayMode === 'inline';
	const offers = (capability: string) =>
		(profile.capabilities as readonly string[]).includes(capability) &&
		!(capability === 'floatingPanels' && inCard);

	test(`${name}: the probe reads the stub's context, and teleport takes its fallback`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await open(page, name);
		await expect(page.locator('[data-field="host"]')).toHaveText(name);
		const measured = await viewport(page);
		const locale = report.locale ?? (await page.evaluate(() => navigator.language));

		await expect(field(page, 'theme')).toHaveText(report.theme ?? 'dark');
		await expect(field(page, 'locale')).toHaveText(locale);
		await expect(field(page, 'display-mode')).toHaveText(report.displayMode ?? 'inline');
		await expect(field(page, 'display-modes')).toHaveText(report.displayModes!.join(', '));
		await expect(field(page, 'width')).toHaveText(sizeText(report.width, measured.width));
		// A card with no height given has none: its frame is as tall as its content.
		await expect(field(page, 'height')).toHaveText(
			inCard && !report.height ? 'not available' : sizeText(report.height, measured.height)
		);
		await expect(field(page, 'bottom-inset')).toHaveText(`${report.bottomInset ?? 0} px`);
		await expect(field(page, 'view-state')).toHaveText(offers('viewState') ? '{}' : 'not kept');
		await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute(
			'data-mode',
			report.theme ?? 'dark'
		);

		for (const capability of kneadHostCapabilities)
			await expect(page.locator(`[data-capability="${capability}"]`)).toHaveAttribute(
				'data-offered',
				String(offers(capability))
			);
		await expect(page.locator('[data-capability="teleport"]')).toHaveText('teleport: not offered');
		await expect(page.locator('[data-fallback="teleport"]')).toBeVisible();
		await expect(page.locator('[data-feature="teleport"]')).toHaveCount(0);
	});

	test(`${name}: a context change shows live, with one change event naming the changed keys`, async ({
		page
	}) => {
		await open(page, name);
		const theme = (await field(page, 'theme').textContent()) === 'dark' ? 'light' : 'dark';
		const bottomInset = (report.bottomInset ?? 0) + 24;
		await page.evaluate(
			({ theme, bottomInset }) =>
				window.kneadHostStub!.update({ theme, bottomInset, width: { kind: 'exact', px: 500 } }),
			{ theme, bottomInset }
		);
		await expect(field(page, 'theme')).toHaveText(theme);
		await expect(field(page, 'bottom-inset')).toHaveText(`${bottomInset} px`);
		await expect(field(page, 'width')).toHaveText('exact 500 px');
		await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', theme);
		await expect(changeLog(page)).toHaveCount(1);
		const keys = (await changeLog(page).first().textContent())!.split(', ').sort();
		expect(keys).toEqual(['bottomInset', 'theme', 'width']);
		// Nothing else follows: the change is one event.
		await page.waitForTimeout(250);
		await expect(changeLog(page)).toHaveCount(1);

		// A change of what the host offers is a change too.
		const haptics = !offers('haptics');
		await page.evaluate((haptics) => window.kneadHostStub!.setCapabilities({ haptics }), haptics);
		await expect(page.locator('[data-capability="haptics"]')).toHaveAttribute(
			'data-offered',
			String(haptics)
		);
		await expect(changeLog(page)).toHaveCount(2);
		await expect(changeLog(page).nth(1)).toHaveText('capabilities');
	});

	test(`${name}: offered actions are recorded with their arguments, the rest are unsupported`, async ({
		page
	}) => {
		await open(page, name);
		const expectedCalls: { action: string; args: unknown[] }[] = [];
		const click = async (id: string, result: string) => {
			await page.locator(`[data-action="${id}"]`).click();
			await expect(page.locator(`[data-result="${id}"]`)).toHaveText(result);
		};
		const action = async (
			id: string,
			capability: string,
			call: { action: string; args: unknown[] }
		) => {
			await click(id, offers(capability) ? 'ok' : 'unsupported');
			if (offers(capability)) expectedCalls.push(call);
		};

		await action('callTool', 'callTool', {
			action: 'callTool',
			args: ['knead.probe', { from: 'probe' }]
		});
		await action('sendMessage', 'sendMessage', {
			action: 'sendMessage',
			args: ['Hello from the probe', { draft: false }]
		});
		await action('draftMessage', 'draftMessage', {
			action: 'sendMessage',
			args: ['Draft from the probe', { draft: true }]
		});
		await action('openLink', 'openLink', {
			action: 'openLink',
			args: ['https://example.com/knead']
		});
		await action('updateModelContext', 'updateModelContext', {
			action: 'updateModelContext',
			args: [{ structuredContent: { probe: true } }]
		});
		await action('downloadFile', 'downloadFile', {
			action: 'downloadFile',
			args: [{ name: 'probe.txt', data: 'From the probe', mimeType: 'text/plain' }]
		});

		// Picture-in-picture is listed by no stub: refused, the current mode, nothing asked.
		const current = report.displayMode ?? 'inline';
		await click('requestPip', current);
		// Fullscreen is listed by every stub but the plain web.
		const fullscreen = offers('requestDisplayMode') && report.displayModes!.includes('fullscreen');
		await click('requestFullscreen', fullscreen ? 'fullscreen' : current);
		if (fullscreen && current !== 'fullscreen')
			expectedCalls.push({ action: 'requestDisplayMode', args: ['fullscreen'] });
		await expect(field(page, 'display-mode')).toHaveText(fullscreen ? 'fullscreen' : current);

		await click('reportSize', offers('reportSize') ? 'sent' : 'no-op');
		if (offers('reportSize'))
			expectedCalls.push({ action: 'reportSize', args: [{ width: 400, height: 300 }] });
		await click('haptic', offers('haptics') ? 'sent' : 'no-op');
		if (offers('haptics')) expectedCalls.push({ action: 'haptic', args: ['light'] });

		// The host's Back button shows while the probe holds it, and a press reaches the holder.
		await click('back', offers('back') ? 'held' : 'no-op');
		await page.evaluate(() => window.kneadHostStub!.back());
		await expect(page.locator('[data-result="back"]')).toHaveText(
			offers('back') ? 'pressed' : 'no-op'
		);
		await click('back', offers('back') ? 'released' : 'no-op');
		if (offers('back'))
			expectedCalls.push(
				{ action: 'backButton', args: [true] },
				{ action: 'backButton', args: [false] }
			);

		// View state, written as patches: merged where the host keeps it, never kept elsewhere.
		await action('saveViewState', 'viewState', {
			action: 'saveViewState',
			args: [{ a: 1, b: 2 }]
		});
		await action('patchViewState', 'viewState', {
			action: 'saveViewState',
			args: [{ a: 1, c: 3 }]
		});
		await expect(field(page, 'view-state')).toHaveText(
			offers('viewState') ? '{"a":1,"c":3}' : 'not kept'
		);

		const calls = await page.evaluate(() => window.kneadHostStub!.calls);
		expect(calls).toEqual(expectedCalls);
	});

	test(`${name}: tool input, a result and a cancellation arrive in order`, async ({ page }) => {
		await open(page, name);
		await page.evaluate(() => {
			const stub = window.kneadHostStub!;
			stub.toolInput({ city: 'Oslo' }, true);
			stub.toolInput({ city: 'Oslo', days: 3 });
			stub.toolResult({ structuredContent: { forecast: 'snow' } });
			stub.toolCancelled('user');
		});
		await expect(inboundLog(page)).toHaveText([
			'toolinput (partial) {"city":"Oslo"}',
			'toolinput {"city":"Oslo","days":3}',
			'toolresult {"forecast":"snow"}',
			'toolcancelled user'
		]);
	});
}

test('Claude fullscreen allows no floating panels, so the panel is inline; ChatGPT floats it', async ({
	page
}) => {
	await open(page, 'claude-fullscreen');
	await expect(field(page, 'floating-panels')).toHaveText('Floating panels: not allowed');
	await expect(page.locator('[data-panel]')).toHaveAttribute('data-placement', 'inline');
	await expect(page.locator('[data-panel]')).toHaveCSS('position', 'static');

	await open(page, 'chatgpt');
	await expect(field(page, 'floating-panels')).toHaveText('Floating panels: allowed');
	await expect(page.locator('[data-panel]')).toHaveAttribute('data-placement', 'floating');
	await expect(page.locator('[data-panel]')).toHaveCSS('position', 'absolute');
});

test('an action the stub is told to fail resolves failed with its message, and nothing throws', async ({
	page
}) => {
	await open(page, 'chatgpt');
	await page.evaluate(() => window.kneadHostStub!.respond('callTool', new Error('boom')));
	await page.locator('[data-action="callTool"]').click();
	await expect(page.locator('[data-result="callTool"]')).toHaveText('failed: boom');
	await page.evaluate(() => window.kneadHostStub!.respond('callTool', undefined));
	await page.locator('[data-action="callTool"]').click();
	await expect(page.locator('[data-result="callTool"]')).toHaveText('ok');
});

test('with no adapter, the probe reads the plain-web default: inline, inset 0, measured size', async ({
	page
}) => {
	await page.addInitScript(() => {
		const opened: unknown[][] = [];
		Object.assign(window, { opened });
		window.open = (...args: unknown[]) => {
			opened.push(args);
			return null;
		};
	});
	await page.emulateMedia({ colorScheme: 'light' });
	await open(page, 'none');
	expect(await page.evaluate(() => window.kneadHostStub)).toBeUndefined();

	const measured = await viewport(page);
	await expect(field(page, 'theme')).toHaveText('light');
	await expect(field(page, 'locale')).toHaveText(await page.evaluate(() => navigator.language));
	await expect(field(page, 'display-mode')).toHaveText('inline');
	await expect(field(page, 'display-modes')).toHaveText('inline');
	await expect(field(page, 'width')).toHaveText(`measured ${measured.width} px`);
	await expect(field(page, 'height')).toHaveText(`measured ${measured.height} px`);
	await expect(field(page, 'bottom-inset')).toHaveText('0 px');
	await expect(field(page, 'view-state')).toHaveText('not kept');
	for (const capability of kneadHostCapabilities)
		await expect(page.locator(`[data-capability="${capability}"]`)).toHaveAttribute(
			'data-offered',
			String(['openLink', 'downloadFile', 'floatingPanels'].includes(capability))
		);
	await expect(page.locator('[data-fallback="teleport"]')).toBeVisible();

	// The system theme, live.
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(field(page, 'theme')).toHaveText('dark');

	// The measured size follows a viewport resize, as one change.
	const changesBefore = await changeLog(page).count();
	await page.setViewportSize({ width: 1000, height: 700 });
	const resized = await viewport(page);
	expect(resized.width).toBeLessThan(measured.width);
	await expect(field(page, 'width')).toHaveText(`measured ${resized.width} px`);
	await expect(field(page, 'height')).toHaveText(`measured ${resized.height} px`);
	await expect(changeLog(page).last()).toHaveText('width, height');
	expect(await changeLog(page).count()).toBe(changesBefore + 1);

	// What the plain web does by itself: open a link in a new tab, download a file.
	await page.locator('[data-action="openLink"]').click();
	await expect(page.locator('[data-result="openLink"]')).toHaveText('ok');
	expect(await page.evaluate(() => (window as unknown as { opened: unknown[][] }).opened)).toEqual([
		['https://example.com/knead', '_blank', 'noopener,noreferrer']
	]);
	const download = page.waitForEvent('download');
	await page.locator('[data-action="downloadFile"]').click();
	expect((await download).suggestedFilename()).toBe('probe.txt');
	await expect(page.locator('[data-result="downloadFile"]')).toHaveText('ok');

	// And nothing it can't.
	await page.locator('[data-action="callTool"]').click();
	await expect(page.locator('[data-result="callTool"]')).toHaveText('unsupported');
	await page.locator('[data-action="saveViewState"]').click();
	await expect(page.locator('[data-result="saveViewState"]')).toHaveText('unsupported');
	await page.locator('[data-action="requestFullscreen"]').click();
	await expect(page.locator('[data-result="requestFullscreen"]')).toHaveText('inline');
});

test('with no adapter, mode="host" is unchanged: the system mode and the house colours', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await open(page, 'none');
	const provider = page.locator('main [data-knead-theme]').first();
	await expect(provider).toHaveAttribute('data-mode', 'light');
	await expect(provider).not.toHaveAttribute('data-host-colors');
	expect(
		(
			await provider.evaluate((node) =>
				getComputedStyle(node).getPropertyValue('--knead-surface-desk')
			)
		).trim()
	).toBe('#eceae6');
});
