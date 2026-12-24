// The widget's Host tab in a stub host (R4): Card, Button and a live readout of exactly what the
// host says, updated without a reload, content kept above the bottom inset; and the plain web with
// no host. The gallery itself (the Parts tab) is tests/gallery.e2e.ts.
import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeOpenai, seedWidgetState } from './openai-fake.ts';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

const evidence = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../evidence');

let outside: string[] = [];
let pageErrors: string[] = [];

test.beforeEach(async ({ context, page }) => {
	({ outside } = await serveBuilt(context));
	pageErrors = [];
	onPageError(page, (message) => pageErrors.push(message));
});

test.afterEach(() => {
	expect(outside, 'the bundle fetched nothing from outside').toEqual([]);
	expect(pageErrors).toEqual([]);
});

async function openInHost(page: Page, query: string) {
	await page.goto(`${origin}/harness/index.html?${query}`);
	await page.evaluate(() => window.harness.initialized);
	const frame = page.frameLocator('#frame');
	await expect(frame.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
	await frame.getByRole('tab', { name: 'Host' }).click();
	await expect(frame.locator('[data-field="host"]')).toBeVisible();
	return frame;
}

/** A size the host left out: the port measured it, and the readout says both. */
const measuredOnly = /^not reported \(measured [1-9]\d* px\)$/;

const field = (frame: ReturnType<Page['frameLocator']>, name: string) =>
	frame.locator(`[data-field="${name}"]`);

/**
 * The lowest visible content in the root: each element's bottom edge, clipped by every ancestor
 * that clips (a scroll container ends above the inset), and the frame's height.
 */
async function contentEnd(page: Page) {
	const widget = page.frames().find((frame) => frame.url().endsWith('/widget/index.html'))!;
	return widget.evaluate(() => {
		const root = document.querySelector<HTMLElement>('[data-showcase-root]')!;
		let content = 0;
		for (const element of root.querySelectorAll('*')) {
			const rect = element.getBoundingClientRect();
			if (rect.width === 0 || rect.height === 0) continue;
			let { top, bottom } = rect;
			for (let clip = element.parentElement; clip && clip !== root; clip = clip.parentElement) {
				if (getComputedStyle(clip).overflowY === 'visible') continue;
				const box = clip.getBoundingClientRect();
				top = Math.max(top, box.top);
				bottom = Math.min(bottom, box.bottom);
			}
			if (bottom > top) content = Math.max(content, bottom);
		}
		return {
			content,
			frame: document.documentElement.clientHeight,
			padding: getComputedStyle(root).paddingBlockEnd
		};
	});
}

/** Whether the page, the body and the root are taller than they show. */
async function pageScrolls(page: Page) {
	const widget = page.frames().find((frame) => frame.url().endsWith('/widget/index.html'))!;
	return widget.evaluate(() => {
		const overflows = (element: Element) => element.scrollHeight > element.clientHeight + 1;
		return {
			html: overflows(document.documentElement),
			body: overflows(document.body),
			root: overflows(document.querySelector('[data-showcase-root]')!)
		};
	});
}

test('in a host: dark, exact 1280 x 1340, inset 120, then live changes without a reload', async ({
	page
}) => {
	await page.setViewportSize({ width: 1400, height: 1400 });
	const frame = await openInHost(page, 'theme=dark&width=1280&height=1340&inset=120');

	await expect(frame.getByRole('button', { name: 'Press me' })).toBeVisible();
	await expect(field(frame, 'host')).toHaveText('Knead stub host 1.0.0');
	// A bare host reports no capabilities: the frame only reports its size, and panels may float.
	await expect(field(frame, 'capabilities')).toHaveText('reportSize, floatingPanels');
	await expect(field(frame, 'opened-by')).toHaveText('not reported');
	await expect(frame.getByText('This host offers no drafts.')).toBeVisible();
	await expect(field(frame, 'theme')).toHaveText('dark');
	await expect(field(frame, 'reported-theme')).toHaveText('dark');
	await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'dark');
	await expect(field(frame, 'display-mode')).toHaveText('fullscreen');
	await expect(field(frame, 'display-modes')).toHaveText('inline, fullscreen');
	await expect(field(frame, 'width')).toHaveText('exact 1280 px');
	await expect(field(frame, 'height')).toHaveText('exact 1340 px');
	await expect(field(frame, 'bottom-inset')).toHaveText('120 px');
	await expect(field(frame, 'reported-bottom-inset')).toHaveText('120 px');
	await expect(field(frame, 'measured')).toHaveText('1280 × 1340 px');

	const before = await contentEnd(page);
	expect(before.frame).toBe(1340);
	expect(before.content).toBeLessThanOrEqual(1340 - 120);
	await page.screenshot({ path: path.join(evidence, 'showcase-host-dark.png') });

	// The Button works, and its count proves the frame is never reloaded below.
	await frame.getByRole('button', { name: 'Press me' }).click();
	await expect(frame.getByText('Pressed 1 time')).toBeVisible();

	await page.evaluate(() =>
		window.harness.update({
			theme: 'light',
			containerDimensions: { width: 1200, height: 900 },
			safeAreaInsets: { top: 0, right: 0, bottom: 96, left: 0 }
		})
	);
	await expect(field(frame, 'theme')).toHaveText('light');
	await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'light');
	await expect(field(frame, 'width')).toHaveText('exact 1200 px');
	await expect(field(frame, 'height')).toHaveText('exact 900 px');
	await expect(field(frame, 'bottom-inset')).toHaveText('96 px');
	await expect(field(frame, 'reported-bottom-inset')).toHaveText('96 px');
	await expect(field(frame, 'measured')).toHaveText('1200 × 900 px');
	// Fields the change didn't carry are kept.
	await expect(field(frame, 'display-mode')).toHaveText('fullscreen');
	await expect(frame.getByText('Pressed 1 time')).toBeVisible();

	const after = await contentEnd(page);
	expect(after.frame).toBe(900);
	expect(after.content).toBeLessThanOrEqual(900 - 96);
	await page.screenshot({ path: path.join(evidence, 'showcase-host-light.png') });
});

test('the phone: the Host tab scrolls within itself, ending above the inset; the page never scrolls', async ({
	page
}) => {
	await page.setViewportSize({ width: 600, height: 900 });
	const frame = await openInHost(page, 'host=chatgpt&maxWidth=440&maxHeight=842');
	await expect(field(frame, 'measured')).toHaveText('440 × 842 px');
	await expect(field(frame, 'bottom-inset')).toHaveText('112 px');
	const widget = page.frames().find((candidate) => candidate.url().endsWith('/widget/index.html'))!;
	const overflows = await widget.evaluate(() => {
		const view = document.querySelector<HTMLElement>('[role="tabpanel"] > *')!;
		return view.scrollHeight > view.clientHeight;
	});
	expect(overflows, 'the Host tab overflows the phone').toBe(true);
	expect(await pageScrolls(page)).toEqual({ html: false, body: false, root: false });
	const end = await contentEnd(page);
	expect(end.frame).toBe(842);
	expect(end.content).toBeLessThanOrEqual(842 - 112);
	// Not just short content: the visible content runs right up to above the inset.
	expect(end.content).toBeGreaterThan(842 - 112 - 40);
});

test('a host that only caps the width: max 760, height not reported', async ({ page }) => {
	const frame = await openInHost(page, 'theme=light&maxWidth=760');
	await expect(field(frame, 'width')).toHaveText('max 760 px');
	await expect(field(frame, 'height')).toHaveText(measuredOnly);
	await expect(field(frame, 'bottom-inset')).toHaveText('0 px');
	await expect(field(frame, 'measured')).toHaveText(/^760 × [1-9]\d* px$/);
});

test('a host that reports no size: both not reported, the measured size beside them', async ({
	page
}) => {
	const frame = await openInHost(page, 'theme=light');
	await expect(field(frame, 'width')).toHaveText(measuredOnly);
	await expect(field(frame, 'height')).toHaveText(measuredOnly);
	await expect(field(frame, 'measured')).toHaveText(/^[1-9]\d* × [1-9]\d* px$/);
});

test("an inline card with no height given: the card's own height is not taken for the host's", async ({
	page
}) => {
	const frame = await openInHost(page, 'theme=light&mode=inline');
	await expect(field(frame, 'height')).toHaveText('not reported');
	await expect(field(frame, 'width')).toHaveText(measuredOnly);
});

test('the plain web, with no host: system theme, inline, no inset, one warning', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	const warnings: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'warning') warnings.push(message.text());
	});
	await page.goto(`${origin}/widget/index.html`);
	await expect(page.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
	await page.getByRole('tab', { name: 'Host' }).click();
	await expect(page.getByRole('button', { name: 'Press me' })).toBeVisible();
	await expect(page.locator('[data-field="host"]')).toHaveText('no host (plain web)');
	await expect(page.locator('[data-field="theme"]')).toHaveText('dark');
	await expect(page.locator('[data-field="reported-theme"]')).toHaveText('not reported');
	await expect(page.locator('[data-field="capabilities"]')).toHaveText('nothing');
	await expect(page.locator('[data-field="display-mode"]')).toHaveText('inline');
	await expect(page.locator('[data-field="width"]')).toHaveText(measuredOnly);
	await expect(page.locator('[data-field="bottom-inset"]')).toHaveText('0 px');
	await expect(page.locator('[data-field="reported-bottom-inset"]')).toHaveText('not reported');

	await page.emulateMedia({ colorScheme: 'light' });
	await expect(page.locator('[data-field="theme"]')).toHaveText('light');
	expect(warnings.filter((text) => text.startsWith('Knead: '))).toHaveLength(1);
	expect(warnings.find((text) => text.startsWith('Knead: '))).toMatch(/no MCP Apps host/);
});

test('in ChatGPT: the count lives in widget state, a draft reaches the message box, a reload restores it', async ({
	context,
	page
}) => {
	await fakeOpenai(context);
	const frame = await openInHost(page, 'host=chatgpt');
	await expect(field(frame, 'host')).toHaveText('chatgpt 26.1111.21308');
	// ChatGPT lists fullscreen only, the mode it is in, so there is no mode to ask for.
	await expect(field(frame, 'capabilities')).toHaveText(
		'callTool, sendMessage, draftMessage, openLink, updateModelContext, reportSize, viewState, floatingPanels'
	);
	await expect(field(frame, 'opened-by')).toHaveText('knead.showcase.open');

	await frame.getByRole('button', { name: 'Press me' }).click();
	await expect(frame.getByText('Pressed 1 time')).toBeVisible();
	await frame.getByRole('button', { name: 'Press me' }).click();
	await expect(frame.getByText('Pressed 2 times')).toBeVisible();
	const widget = page.frames().find((candidate) => candidate.url().endsWith('/widget/index.html'))!;
	await expect
		.poll(() => widget.evaluate(() => window.openaiFake!.writes.at(-1)))
		.toEqual({ presses: 2 });

	await frame.getByRole('button', { name: 'Draft a message' }).click();
	await expect(field(frame, 'draft-outcome')).toHaveText('The draft is in the message box.');
	const drafts = await page.evaluate(() =>
		window.harness.calls.filter((call) => call.method === 'ui/message')
	);
	expect(drafts).toEqual([
		{
			method: 'ui/message',
			params: {
				role: 'user',
				content: [{ type: 'text', text: "Show me Knead's Card and Button." }],
				_meta: { 'openai/message': { target: 'active', send: false } }
			}
		}
	]);

	// ChatGPT hands the saved state back when the widget opens again.
	await seedWidgetState(context, await widget.evaluate(() => window.openaiFake!.writes.at(-1)));
	const again = await openInHost(page, 'host=chatgpt');
	await expect(again.getByText('Pressed 2 times')).toBeVisible();
});

test('in Claude: no draft button, the fallback line, and no floating panels on offer', async ({
	page
}) => {
	for (const query of ['host=claude', 'host=claude&mode=fullscreen']) {
		const frame = await openInHost(page, query);
		await expect(field(frame, 'host')).toHaveText('Claude stub 1.0.0');
		await expect(frame.getByRole('button', { name: 'Draft a message' })).toHaveCount(0);
		await expect(frame.getByText('This host offers no drafts.')).toBeVisible();
		await expect(field(frame, 'capabilities')).not.toHaveText(/floatingPanels/);
		await expect(field(frame, 'capabilities')).toHaveText(/callTool/);
	}
});

test('in ChatGPT: content ends above the floating composer though the host reports no inset', async ({
	page
}) => {
	// A short frame, so the content overflows and its end is right above what the port keeps clear.
	const frame = await openInHost(page, 'host=chatgpt&maxHeight=420');
	await expect(field(frame, 'bottom-inset')).toHaveText('112 px');
	await expect(field(frame, 'raw')).toContainText('"bottom": 0');
	const end = await contentEnd(page);
	expect(end.frame).toBe(420);
	expect(end.content).toBeLessThanOrEqual(420 - 112);
	expect(end.content).toBeGreaterThan(420 - 112 - 40);

	// Inline, ChatGPT's composer sits below the conversation: the reported inset stands.
	const inline = await openInHost(page, 'host=chatgpt&mode=inline&modes=inline,fullscreen');
	await expect(field(inline, 'bottom-inset')).toHaveText('0 px');
});

test('the popover floats in a host that allows it and sits inline in Claude', async ({ page }) => {
	const bare = await openInHost(page, '');
	const trigger = bare.getByRole('button', { name: 'Show the popover' });
	const root = bare.locator('[data-knead="popover"]');
	await expect(root).toHaveAttribute('data-placement', 'floating');
	await trigger.click();
	const floating = bare.getByRole('dialog', { name: 'A Knead popover' });
	await expect(floating).toBeVisible();
	await expect(bare.locator('[data-knead="portal"]').getByRole('dialog')).toHaveCount(1);
	await expect(floating).toContainText('it floats over the frame');
	await page.keyboard.press('Escape');
	await expect(floating).toBeHidden();
	await expect(trigger).toBeFocused();

	const claude = await openInHost(page, 'host=claude');
	await expect(claude.locator('[data-knead="popover"]')).toHaveAttribute(
		'data-placement',
		'inline'
	);
	await claude.getByRole('button', { name: 'Show the popover' }).click();
	const inline = claude.locator('[data-knead="popover"]').getByRole('dialog', {
		name: 'A Knead popover'
	});
	await expect(inline).toBeVisible();
	await expect(inline).toContainText('it sits inline after its button');
	await expect(claude.locator('[data-knead="portal"] *')).toHaveCount(0);
	expect(await inline.evaluate((element) => getComputedStyle(element).position)).toBe('static');
});

test('browser features are observed in the frame, not inferred from the host name', async ({
	page
}) => {
	await page.setViewportSize({ width: 600, height: 900 });
	const frame = await openInHost(page, 'host=chatgpt&maxWidth=440&maxHeight=842');
	await expect(field(frame, 'reported-bottom-inset')).toHaveText('0 px');
	await expect(field(frame, 'bottom-inset')).toHaveText('112 px');
	await frame.getByText('Browser features', { exact: true }).click();
	const widget = page.frames().find((candidate) => candidate.url().endsWith('/widget/index.html'))!;
	const actual = await widget.evaluate(() => ({
		'user-agent': navigator.userAgent,
		screen: `${screen.width} × ${screen.height} CSS px, DPR ${devicePixelRatio}`,
		'popover-api': typeof HTMLElement.prototype.showPopover === 'function',
		'css-anchors':
			CSS.supports('anchor-name', '--knead-probe') &&
			CSS.supports('position-anchor', '--knead-probe'),
		'view-transitions': typeof document.startViewTransition === 'function'
	}));
	for (const [name, value] of Object.entries(actual)) {
		await expect(field(frame, name)).toHaveText(
			typeof value === 'boolean' ? (value ? 'available' : 'unavailable') : value
		);
	}
	expect(
		await widget.evaluate(
			() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
		)
	).toBe(true);
	expect(await pageScrolls(page)).toEqual({ html: false, body: false, root: false });
});

test('measurement capture is local until an explicit unsent draft, with reported and measured data kept separate', async ({
	context,
	page
}) => {
	await fakeOpenai(context);
	await page.setViewportSize({ width: 640, height: 900 });
	const frame = await openInHost(page, 'host=chatgpt&maxWidth=440&maxHeight=842');
	await frame.getByText('Capture host measurements', { exact: true }).click();
	const capture = frame.getByRole('button', { name: 'Capture measurements', exact: true });
	await capture.click();
	const viewer = frame
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const text = (await viewer.textContent())!;
	const report = JSON.parse(text);
	expect(report.schema).toBe('knead.host-measurement.v1');
	await expect(field(frame, 'core-version')).toHaveText(report.build.coreVersion);
	await expect(field(frame, 'showcase-revision')).toHaveText(
		report.build.showcaseRevision ?? 'not supplied'
	);
	// The frame identifies its own compiled bytes, not the server's tool receipt.
	expect(report.build.coreVersion).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
	if (report.build.showcaseRevision !== null)
		expect(report.build.showcaseRevision).toMatch(/^[a-f0-9]{40}$/);
	expect(report.host.name).toBe('chatgpt');
	expect(report.reportedMode).toBe('fullscreen');
	expect(report.reportedModes).toEqual(['fullscreen']);
	expect(report.effectiveMode).toBe('fullscreen');
	expect(report.effectiveModes).toEqual(['fullscreen']);
	expect(report.width).toEqual({ kind: 'max', px: 440 });
	expect(report.height).toEqual({ kind: 'max', px: 842 });
	expect(report.reportedBottomInsetCssPx).toBe(0);
	expect(report.effectiveBottomInsetCssPx).toBe(112);
	expect(report.measuredRootCssPx.width).toBeGreaterThan(0);
	expect(report.nativeComposerOverlap).toBe('not observed');
	expect(report.manualInteractionAndPersistence).toBe('not observed');
	expect(Object.keys(report)).not.toContain('raw');
	expect(Object.keys(report)).not.toContain('viewState');
	expect(Object.keys(report.browser)).not.toContain('userAgent');
	expect(
		await page.evaluate(() =>
			window.harness.calls.filter(
				(c) => c.method === 'ui/message' || c.method === 'ui/update-model-context'
			)
		)
	).toEqual([]);
	await page.setViewportSize({ width: 800, height: 900 });
	expect(await viewer.textContent()).toBe(text);
	await frame.getByRole('button', { name: 'Draft report in chat' }).click();
	await expect(field(frame, 'measurement-outcome')).toHaveText(
		'Draft prepared. Review it before sending.'
	);
	const messages = await page.evaluate(() =>
		window.harness.calls.filter((c) => c.method === 'ui/message')
	);
	expect(messages).toEqual([
		{
			method: 'ui/message',
			params: {
				role: 'user',
				content: [
					{ type: 'text', text: 'Knead host measurements (frame-local capture):\n' + text }
				],
				_meta: { 'openai/message': { target: 'active', send: false } }
			}
		}
	]);
});

test('without a draft capability, the captured report remains selectable and no message is sent', async ({
	page
}) => {
	const frame = await openInHost(page, 'host=claude');
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await frame.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	const viewer = frame
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const text = (await viewer.textContent())!;
	expect(JSON.parse(text).host.name).toBe('Claude stub');
	await expect(frame.getByRole('button', { name: 'Draft report in chat' })).toHaveCount(0);
	await frame.getByRole('button', { name: 'Select report' }).click();
	expect(
		await viewer.evaluate((el) => {
			const selection = el.ownerDocument.getSelection();
			if (!selection?.rangeCount) return null;
			const range = selection.getRangeAt(0);
			return el.contains(range.commonAncestorContainer) ? range.toString() : null;
		})
	).toBe(text);
	expect(
		await page.evaluate(() =>
			window.harness.calls.filter(
				(c) => c.method === 'ui/message' || c.method === 'ui/update-model-context'
			)
		)
	).toEqual([]);
});

test('copying the report requires a user action and reports clipboard refusal without losing the snapshot', async ({
	context,
	page
}) => {
	await context.addInitScript(() => {
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: {
				async writeText(text: string) {
					if (!Reflect.get(window, 'allowMeasurementClipboard'))
						throw Error('Fixture denied clipboard');
					Reflect.set(window, 'copiedMeasurementReport', text);
				}
			}
		});
	});
	const frame = await openInHost(page, 'host=claude');
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await frame.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	const viewer = frame
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const text = (await viewer.textContent())!;
	expect(
		await viewer.evaluate((el) =>
			Reflect.get(el.ownerDocument.defaultView!, 'copiedMeasurementReport')
		)
	).toBeUndefined();
	await frame.getByRole('button', { name: 'Copy report' }).click();
	await expect(field(frame, 'measurement-outcome')).toHaveText(
		'Clipboard unavailable. Select report and copy it manually.'
	);
	expect(await viewer.textContent()).toBe(text);
	await viewer.evaluate((el) =>
		Reflect.set(el.ownerDocument.defaultView!, 'allowMeasurementClipboard', true)
	);
	await frame.getByRole('button', { name: 'Copy report' }).click();
	await expect(field(frame, 'measurement-outcome')).toHaveText('Report copied to the clipboard.');
	expect(
		await viewer.evaluate((el) =>
			Reflect.get(el.ownerDocument.defaultView!, 'copiedMeasurementReport')
		)
	).toBe(text);
	expect(
		await page.evaluate(() =>
			window.harness.calls.filter(
				(c) => c.method === 'ui/message' || c.method === 'ui/update-model-context'
			)
		)
	).toEqual([]);
});

test('plain web capture distinguishes an absent host mode from the effective fallback', async ({
	page
}) => {
	await page.goto(origin + '/widget/index.html');
	await page.getByRole('tab', { name: 'Host' }).click();
	await page.getByText('Capture host measurements', { exact: true }).click();
	await page.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	const viewer = page
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const report = JSON.parse((await viewer.textContent())!);
	expect(report.host).toBeNull();
	expect(report.reportedMode).toBeNull();
	expect(report.reportedModes).toBeNull();
	expect(report.effectiveMode).toBe('inline');
	expect(report.effectiveModes).toEqual(['inline']);
	await expect(page.getByRole('button', { name: 'Draft report in chat' })).toHaveCount(0);
});
