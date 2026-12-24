// The gallery in the stub hosts: one tile per catalog part, fitted to the frame with no
// scrolling on wide frames and clear of the bottom inset; a part's states in a modal Dialog where
// the host allows floating panels and in place where it doesn't; the phone's scrolling board; the
// full-screen button only where the host lets the frame ask; the plain web.
import { expect, test, type Frame, type FrameLocator, type Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalog } from '../widget/catalog.ts';
import { fullPreviewFrame, fullPreviewViewport, fullPreviewQuery } from './full-preview-frame.ts';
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

const widgetOf = (page: Page) =>
	page.frames().find((frame) => frame.url().endsWith('/widget/index.html'))!;

async function openGallery(page: Page, query: string) {
	await page.goto(`${origin}/harness/index.html?${query}`);
	await page.evaluate(() => window.harness.initialized);
	const frame = page.frameLocator('#frame');
	await expect(frame.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
	await expect(frame.locator('li[data-part]')).toHaveCount(catalog.length);
	return { frame, widget: widgetOf(page) };
}

const tileButton = (frame: FrameLocator, id: string) =>
	frame.locator(`li[data-part="${id}"] button.open`);

/** The board's mode, what scrolls, and the lowest tile's bottom edge. */
function layout(widget: Frame) {
	return widget.evaluate(() => {
		const html = document.documentElement;
		const root = document.querySelector<HTMLElement>('[data-showcase-root]')!;
		const board = document.querySelector<HTMLElement>('ul[data-mode]')!;
		const overflows = (element: HTMLElement) => element.scrollHeight > element.clientHeight + 1;
		const tiles = [...board.querySelectorAll(':scope > li')].map((tile) =>
			tile.getBoundingClientRect()
		);
		return {
			mode: board.dataset.mode,
			frame: { width: html.clientWidth, height: html.clientHeight },
			scrolls: {
				html: overflows(html),
				body: overflows(document.body),
				root: overflows(root),
				board: overflows(board)
			},
			boardBottom: board.getBoundingClientRect().bottom,
			lowestTile: Math.max(...tiles.map((tile) => tile.bottom)),
			rightmostTile: Math.max(...tiles.map((tile) => tile.right))
		};
	});
}

/** The frame fits every tile, nothing scrolls, and every tile ends above the inset. */
async function expectFits(widget: Frame, height: number, inset: number, modes: string[]) {
	// Retried: the board re-fits once the host's sizes arrive.
	await expect(async () => {
		const shown = await layout(widget);
		expect(modes).toContain(shown.mode);
		expect(shown.frame.height).toBe(height);
		expect(shown.scrolls).toEqual({ html: false, body: false, root: false, board: false });
		expect(shown.lowestTile).toBeLessThanOrEqual(height - inset);
		expect(shown.rightmostTile).toBeLessThanOrEqual(shown.frame.width);
	}).toPass({ timeout: 5000 });
}

test('in every stub host the Parts tab is selected and shows one tile per catalog part', async ({
	page
}) => {
	for (const host of ['bare', 'chatgpt', 'claude', 'codex']) {
		const { frame } = await openGallery(page, `host=${host}`);
		await expect(frame.getByRole('tab', { name: 'Parts' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		// In catalog order, each named by its one real button and described by its summary.
		const ids = await frame
			.locator('li[data-part]')
			.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-part')));
		expect(ids).toEqual(catalog.map((part) => part.id));
		const first = tileButton(frame, catalog[0].id);
		await expect(first).toHaveAccessibleName(catalog[0].name);
		await expect(first).toHaveAccessibleDescription(catalog[0].summary);
	}
});

test('ChatGPT desktop sidebar: all compact tiles visible, no scrolling, above the composer; theme live', async ({
	page
}) => {
	await page.setViewportSize({ width: 2000, height: 1010 });
	const { frame, widget } = await openGallery(page, 'host=chatgpt&theme=light');
	await expectFits(widget, 996, 112, ['compact']);
	// At this historical stub geometry the expanded catalog needs compact tiles.
	await expect(frame.locator('li[data-part] .preview')).toHaveCount(0);
	await expect(frame.locator('li[data-part]')).toHaveCount(catalog.length);
	// The frame asks for the host's whole max height, once.
	const sizes = await page.evaluate(() =>
		window.harness.calls.filter((call) => call.method === 'ui/notifications/size-changed')
	);
	expect(sizes).toEqual([{ method: 'ui/notifications/size-changed', params: { height: 996 } }]);
	// ChatGPT lists fullscreen only: no button to ask for it.
	await expect(frame.getByRole('button', { name: 'Open full screen' })).toHaveCount(0);
	await page.screenshot({ path: path.join(evidence, 'gallery-chatgpt-light.png') });

	const tileColour = () =>
		widget.evaluate(
			() => getComputedStyle(document.querySelector('li[data-part]')!).backgroundColor
		);
	const light = await tileColour();
	await page.evaluate(() => window.harness.update({ theme: 'dark' }));
	await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'dark');
	await expect.poll(tileColour).not.toBe(light);
	await expectFits(widget, 996, 112, ['compact']);
	await page.screenshot({ path: path.join(evidence, 'gallery-chatgpt-dark.png') });
	await page.evaluate(() => window.harness.update({ theme: 'light' }));
	await expect(frame.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'light');
	await expect.poll(tileColour).toBe(light);
	expect(await page.evaluate(() => window.harness.initializations)).toBe(1);
});

test('a shorter wide frame goes compact, still without scrolling', async ({ page }) => {
	// Tall enough for the current catalog: at 700 its compact tiles stop at 49 (tests/board.test.ts).
	await page.setViewportSize({ width: 1300, height: 780 });
	const { frame, widget } = await openGallery(page, 'width=1280&height=760&inset=112');
	await expectFits(widget, 760, 112, ['compact']);
	// Compact tiles show the name and the state count only.
	await expect(frame.locator('li[data-part] .preview')).toHaveCount(0);
	await expect(frame.locator('li[data-part="button"] .count')).toHaveText('11 states');
	await expect(frame.locator('li[data-part="button"] .summary')).toBeHidden();
});

test('Claude fullscreen gallery exceeds compact capacity but keeps every part reachable above its inset', async ({
	page
}) => {
	await page.setViewportSize({ width: 800, height: 920 });
	const { frame, widget } = await openGallery(
		page,
		'host=claude&mode=fullscreen&width=640&height=900&inset=112'
	);
	await expect(async () => {
		const shown = await layout(widget);
		expect(shown.mode).toBe('scroll');
		expect(shown.frame).toEqual({ width: 640, height: 900 });
		expect(shown.scrolls).toEqual({ html: false, body: false, root: false, board: true });
		expect(shown.boardBottom).toBeLessThanOrEqual(900 - 112);
		expect(shown.rightmostTile).toBeLessThanOrEqual(640);
	}).toPass({ timeout: 5000 });
	const last = tileButton(frame, catalog.at(-1)!.id);
	await last.focus();
	await expect(last).toBeFocused();
	await expect(last).toBeInViewport();
	await last.click();
	await expect(
		frame.getByRole('heading', { name: catalog.at(-1)!.name, exact: true })
	).toBeVisible();
	await frame.getByRole('button', { name: 'Back to all parts' }).click();
	await expect(last).toBeFocused();
	await expect(last).toBeInViewport();
	await page.screenshot({ path: path.join(evidence, 'gallery-claude-fullscreen.png') });
});

test('the phone: the board scrolls, ends above the inset; the page and root never scroll', async ({
	page
}) => {
	await page.setViewportSize({ width: 600, height: 900 });
	const { widget } = await openGallery(page, 'host=chatgpt&maxWidth=440&maxHeight=842');
	await expect(async () => {
		const shown = await layout(widget);
		expect(shown.mode).toBe('scroll');
		expect(shown.frame).toEqual({ width: 440, height: 842 });
		expect(shown.scrolls).toEqual({ html: false, body: false, root: false, board: true });
		expect(shown.boardBottom).toBeLessThanOrEqual(842 - 112);
	}).toPass({ timeout: 5000 });
	await page.screenshot({ path: path.join(evidence, 'gallery-phone.png') });

	const end = await widget.evaluate(() => {
		const board = document.querySelector<HTMLElement>('ul[data-mode]')!;
		board.scrollTop = board.scrollHeight;
		const last = board.querySelector(':scope > li:last-child')!.getBoundingClientRect();
		return { last: last.bottom, board: board.getBoundingClientRect().bottom };
	});
	expect(end.last).toBeLessThanOrEqual(end.board + 1);
	expect(end.last).toBeLessThanOrEqual(842 - 112);
	expect(end.last).toBeGreaterThan(842 - 112 - 40);
});

test('inline Claude with a max height: the max is reported, and Open full screen asks for it', async ({
	page
}) => {
	const { frame } = await openGallery(page, 'host=claude&width=720&maxHeight=600');
	await expect
		.poll(() =>
			page.evaluate(() =>
				window.harness.calls.filter((call) => call.method === 'ui/notifications/size-changed')
			)
		)
		.toEqual([{ method: 'ui/notifications/size-changed', params: { height: 600 } }]);
	const button = frame.getByRole('button', { name: 'Open full screen' });
	await expect(button).toBeVisible();
	await button.click();
	// Polled: the request crosses the frame boundary as a message, after the click returns.
	await expect
		.poll(() =>
			page.evaluate(() =>
				window.harness.calls.filter((call) => call.method === 'ui/request-display-mode')
			)
		)
		.toEqual([{ method: 'ui/request-display-mode', params: { mode: 'fullscreen' } }]);
	// Granted: the frame is in fullscreen now, so the button goes.
	await expect(button).toHaveCount(0);
});

test('a floating host opens a part in a modal Dialog; Escape closes it, focus back on the tile', async ({
	page
}) => {
	await page.setViewportSize({ width: 2000, height: 1010 });
	const { frame } = await openGallery(page, 'host=chatgpt');
	const tile = tileButton(frame, 'button');
	await tile.click();
	const dialog = frame.getByRole('dialog', { name: 'Button' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toHaveAttribute('aria-modal', 'true');
	const states = dialog.locator('figure[data-state]');
	await expect(states).toHaveCount(catalog[0].states.length);
	for (const name of catalog[0].states)
		await expect(dialog.locator(`figure[data-state="${name}"] > figcaption`)).toHaveText(name);
	await page.screenshot({ path: path.join(evidence, 'gallery-panel-chatgpt.png') });
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(tile).toBeFocused();
});

test('a host without floating panels opens a part in place; Back and Escape return', async ({
	page
}) => {
	await page.setViewportSize({ width: 800, height: 920 });
	const { frame } = await openGallery(
		page,
		'host=claude&mode=fullscreen&width=640&height=900&inset=112'
	);
	const tile = tileButton(frame, 'card');
	await tile.click();
	const region = frame.getByRole('region', { name: 'Card', exact: true });
	await expect(region).toBeVisible();
	await expect(frame.locator('[aria-modal="true"][data-state="open"]')).toHaveCount(0);
	await expect(frame.locator('ul[data-mode]')).toHaveCount(0);
	await expect(region.getByRole('heading', { name: 'Card', exact: true })).toBeFocused();
	await expect(region.locator('figure[data-state]')).toHaveCount(5);
	// The panel's body scrolls, if anything does, and ends above the message box.
	const bottom = await widgetOf(page).evaluate(
		() => document.querySelector('section .body')!.getBoundingClientRect().bottom
	);
	expect(bottom).toBeLessThanOrEqual(900 - 112);
	await page.screenshot({ path: path.join(evidence, 'gallery-panel-claude.png') });

	await region.getByRole('button', { name: 'Back to all parts' }).click();
	await expect(region).toHaveCount(0);
	await expect(tile).toBeFocused();

	await tile.press('Enter');
	await expect(region).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(region).toHaveCount(0);
	await expect(tile).toBeFocused();
});

test("every part's panel shows each catalog state, captioned, in catalog order", async ({
	page
}) => {
	// Opens every part's panel in turn, so it grows with the catalog.
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 2000, height: 1010 });
	const { frame } = await openGallery(page, 'host=chatgpt');
	for (const part of catalog) {
		await tileButton(frame, part.id).click();
		const dialog = frame.getByRole('dialog', { name: part.name, exact: true });
		await expect(dialog).toBeVisible();
		const shown = await dialog
			.locator('figure[data-state]')
			.evaluateAll((figures) => figures.map((figure) => figure.getAttribute('data-state')));
		expect(shown, part.name).toEqual(part.states);
		for (const name of part.states)
			await expect(dialog.locator(`figure[data-state="${name}"] > figcaption`)).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	}
});

test('the Popover panel floats in ChatGPT and sits inline in Claude, opening only when pressed', async ({
	page
}) => {
	await page.setViewportSize({ width: 2000, height: 1010 });
	const chatgpt = await openGallery(page, 'host=chatgpt');
	await tileButton(chatgpt.frame, 'popover').click();
	const dialog = chatgpt.frame.getByRole('dialog', { name: 'Popover', exact: true });
	const floating = dialog.locator('[data-knead="popover"]').first();
	await expect(floating).toHaveAttribute('data-placement', 'floating');
	await expect(dialog.locator('[data-field="popover-placement"]')).toContainText('floats');
	await expect(dialog.locator('[data-part="content"]')).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Show the popover' }).click();
	await expect(chatgpt.frame.getByRole('dialog', { name: 'A Knead popover' })).toBeVisible();

	await page.setViewportSize({ width: 800, height: 920 });
	const claude = await openGallery(
		page,
		'host=claude&mode=fullscreen&width=640&height=900&inset=112'
	);
	await tileButton(claude.frame, 'popover').click();
	const region = claude.frame.getByRole('region', { name: 'Popover', exact: true });
	const inline = region.locator('[data-knead="popover"]').first();
	await expect(inline).toHaveAttribute('data-placement', 'inline');
	await expect(region.locator('[data-field="popover-placement"]')).toContainText('inline');
	await expect(region.locator('[data-part="content"]')).toHaveCount(0);
	await region.getByRole('button', { name: 'Show the popover' }).click();
	const content = inline.getByRole('dialog', { name: 'A Knead popover' });
	await expect(content).toBeVisible();
	expect(await content.evaluate((element) => getComputedStyle(element).position)).toBe('static');
	// Escape closes the popover first, and leaves the panel open.
	await page.keyboard.press('Escape');
	await expect(content).toBeHidden();
	await expect(region).toBeVisible();
});

test('the Menu panel works by keyboard alone in every stub host, inline in Claude', async ({
	page
}) => {
	for (const [host, query, viewport] of [
		['bare', 'host=bare', { width: 2000, height: 1010 }],
		['chatgpt', 'host=chatgpt', { width: 2000, height: 1010 }],
		[
			'claude',
			'host=claude&mode=fullscreen&width=640&height=900&inset=112',
			{ width: 800, height: 920 }
		],
		['codex', 'host=codex', { width: 2000, height: 1010 }]
	] as const) {
		await page.setViewportSize(viewport);
		const { frame } = await openGallery(page, query);
		await tileButton(frame, 'menu').click();
		// A modal Dialog where the host allows floating panels, the panel in place where it doesn't.
		const region = frame.getByRole('region', { name: 'Menu', exact: true });
		const panel = frame.getByRole('dialog', { name: 'Menu', exact: true }).or(region);
		await expect(panel).toBeVisible();
		if (host === 'claude') await expect(region).toBeVisible();
		const root = panel.locator('[data-knead="menu"]').first();
		if (host === 'claude') await expect(root).toHaveAttribute('data-placement', 'inline');
		const button = panel.getByRole('button', { name: 'More actions', exact: true });
		await button.focus();
		await page.keyboard.press('Enter');
		const menu = frame.getByRole('menu', { name: 'More actions' });
		await expect(menu, host).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(menu.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
		await expect(panel.locator('[data-field="menu-chosen"]')).toHaveText('Duplicate');
		// Escape closes the menu first, and leaves the panel open.
		await page.keyboard.press('ArrowDown');
		await expect(menu.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
		await expect(panel, host).toBeVisible();
	}
});

test('Dialog has inline fallback and BottomSheet keeps its existing gallery gate in Claude; both float in ChatGPT', async ({
	page
}) => {
	await page.setViewportSize({ width: 800, height: 920 });
	const claude = await openGallery(
		page,
		'host=claude&mode=fullscreen&width=640&height=900&inset=112'
	);
	await tileButton(claude.frame, 'dialog').click();
	const inlineDialogPanel = claude.frame.getByRole('region', { name: 'Dialog', exact: true });
	await expect(inlineDialogPanel.locator('[data-field="dialog-fallback"]')).toContainText(
		'open inline'
	);
	await inlineDialogPanel.getByRole('button', { name: 'Open a medium dialog' }).click();
	const inlineDialog = inlineDialogPanel.getByRole('region', { name: 'A medium dialog' });
	await expect(inlineDialog).toBeVisible();
	await expect(inlineDialog).toHaveAttribute('data-placement', 'inline');
	await expect(claude.frame.getByRole('dialog')).toHaveCount(0);
	await inlineDialog.getByRole('button', { name: 'Close' }).click();
	await expect(inlineDialog).toHaveCount(0);
	await inlineDialogPanel.getByRole('button', { name: 'Back to all parts' }).click();
	for (const [id, name, gate] of [['bottom-sheet', 'BottomSheet', 'sheet-gate']]) {
		await tileButton(claude.frame, id).click();
		const region = claude.frame.getByRole('region', { name, exact: true });
		await expect(region.locator(`[data-field="${gate}"]`)).toContainText(
			"can't hold floating panels"
		);
		const triggers = region.locator('figure[data-state] button');
		await expect(triggers).not.toHaveCount(0);
		for (const trigger of await triggers.all()) await expect(trigger).toBeDisabled();
		await region.getByRole('button', { name: 'Back to all parts' }).click();
	}

	await page.setViewportSize({ width: 2000, height: 1010 });
	const chatgpt = await openGallery(page, 'host=chatgpt');
	await tileButton(chatgpt.frame, 'dialog').click();
	const panel = chatgpt.frame.getByRole('dialog', { name: 'Dialog', exact: true });
	await expect(panel.locator('[data-field="dialog-fallback"]')).toHaveCount(0);
	await panel.getByRole('button', { name: 'Open a medium dialog' }).click();
	const inner = chatgpt.frame.getByRole('dialog', { name: 'A medium dialog' });
	await expect(inner).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(inner).toBeHidden();
	await expect(panel).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();

	// A sheet a part opens docks above ChatGPT's composer (the port's 112 px inset), not under it.
	await tileButton(chatgpt.frame, 'bottom-sheet').click();
	const sheets = chatgpt.frame.getByRole('dialog', { name: 'BottomSheet', exact: true });
	await sheets.getByRole('button', { name: 'Open a sheet', exact: true }).click();
	const sheet = chatgpt.frame.getByRole('dialog', { name: 'A bottom sheet' });
	await expect(sheet).toBeVisible();
	const bottom = await sheet.evaluate((element) => element.getBoundingClientRect().bottom);
	expect(bottom).toBeLessThanOrEqual(996 - 112);
});

test('the plain web: the gallery renders, and the Host tab says there is no host', async ({
	page
}) => {
	await page.goto(`${origin}/widget/index.html`);
	await expect(page.getByRole('heading', { name: 'Knead showcase' })).toBeVisible();
	await expect(page.locator('li[data-part]')).toHaveCount(catalog.length);
	await page.getByRole('tab', { name: 'Host' }).click();
	await expect(page.locator('[data-field="host"]')).toHaveText('no host (plain web)');
});

test('the Drawer tile: over a scrim in the bare stub host, closing by Escape with focus back; inline on the unconnected plain web', async ({
	page
}) => {
	await page.setViewportSize({ width: 2000, height: 1010 });
	const { frame } = await openGallery(page, 'host=bare');
	await tileButton(frame, 'drawer').click();
	const panel = frame.getByRole('dialog', { name: 'Drawer', exact: true });
	await expect(panel).toBeVisible();
	await expect(panel.locator('[data-field="drawer-placement"]')).toContainText(
		'slides over a scrim'
	);
	const opener = panel.getByRole('button', { name: 'Open the bottom drawer' });
	await opener.click();
	const drawer = frame.getByRole('dialog', { name: 'A bottom drawer' });
	await expect(drawer).toBeVisible();
	// Opened from inside the gallery's modal panel, it stays there, over its own scrim.
	await expect(panel.locator('[data-part="scrim"]')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(drawer).toBeHidden();
	await expect(opener).toBeFocused();
	await expect(panel).toBeVisible();
	await expect(panel.locator('[data-field="drawer-reason"]')).toHaveText('escape');
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();

	// With no host connected the port offers no floating panels: the drawer opens inline.
	await page.setViewportSize({ width: 1400, height: 900 });
	await page.goto(`${origin}/widget/index.html`);
	await page.locator('li[data-part="drawer"] button.open').click();
	const region = page.getByRole('region', { name: 'Drawer', exact: true });
	await region.getByRole('button', { name: 'Open the bottom drawer' }).click();
	await expect(region.getByRole('region', { name: 'A bottom drawer' })).toBeVisible();
	await expect(page.locator('[data-part="scrim"]')).toHaveCount(0);
});

test('ChatGPT desktop galleries fit all parts, with whole previews or compact fallback, light and dark', async ({
	page
}) => {
	test.slow();
	// The catalog exceeds both historically qualified full-preview capacities.
	// A synthetic wider fixture exercises every full preview; historical sizes use compact.
	for (const size of [
		{ ...fullPreviewFrame, viewport: fullPreviewViewport, mode: 'full' as const },
		{ width: 1992, height: 996, viewport: { width: 2000, height: 1010 }, mode: 'compact' as const },
		{ width: 1654, height: 940, viewport: { width: 1662, height: 954 }, mode: 'compact' as const }
	]) {
		await page.setViewportSize(size.viewport);
		const { frame, widget } = await openGallery(
			page,
			`host=chatgpt&theme=light&maxWidth=${size.width}&maxHeight=${size.height}`
		);
		for (const mode of ['light', 'dark'] as const) {
			await page.evaluate((theme) => window.harness.update({ theme }), mode);
			await expect
				.poll(() =>
					widget.evaluate(() =>
						document.querySelector('[data-knead-theme]')!.getAttribute('data-mode')
					)
				)
				.toBe(mode);
			await expectFits(widget, size.height, 112, [size.mode]);
			if (size.mode === 'compact') {
				await expect(frame.locator('li[data-part]')).toHaveCount(catalog.length);
				await expect(frame.locator('li[data-part] .preview')).toHaveCount(0);
				for (const part of catalog) {
					await expect(tileButton(frame, part.id)).toHaveAccessibleName(part.name);
					await expect(tileButton(frame, part.id)).toBeVisible();
				}
				await page.screenshot({
					path: path.join(evidence, 'gallery-chatgpt-mac-' + mode + '.png')
				});
				continue;
			}
			await expect(frame.locator('li[data-part] .preview[inert][aria-hidden="true"]')).toHaveCount(
				catalog.length
			);
			// Retried: each preview fits on the frame after a resize.
			await expect(async () => {
				const previews = await widget.evaluate(() =>
					[...document.querySelectorAll<HTMLElement>('li[data-part] .preview')].map((preview) => {
						const fit = preview.querySelector('.fit')!.getBoundingClientRect();
						return {
							part: preview.closest('li')!.dataset.part,
							cropped: preview.hasAttribute('data-cropped'),
							scale: Number(preview.dataset.fit),
							overhang: fit.bottom - preview.getBoundingClientRect().bottom
						};
					})
				);
				expect(previews.length).toBeGreaterThan(0);
				// Every preview that doesn't fit, named, so one run lists them all.
				const misfits = previews
					.filter(
						(shown) =>
							shown.cropped || !(shown.scale >= 0.5 && shown.scale <= 0.8) || shown.overhang > 1
					)
					.map(
						(shown) =>
							`${shown.part}: scale ${shown.scale}, ${shown.cropped ? 'cropped' : 'whole'}, ` +
							`${shown.overhang.toFixed(1)}px over`
					);
				expect(misfits, `${size.width}x${size.height} ${mode}`).toEqual([]);
			}).toPass({ timeout: 20_000 });
			if (size.width === 1654)
				await page.screenshot({ path: path.join(evidence, `gallery-chatgpt-mac-${mode}.png`) });
		}
	}
});

test('ScrollArea is mounted only in the opened detail, never in a board tile', async ({ page }) => {
	await page.setViewportSize(fullPreviewViewport);
	const { frame, widget } = await openGallery(page, 'host=chatgpt&theme=light&' + fullPreviewQuery);
	await expectFits(widget, 996, 112, ['full']);
	await expect(frame.locator('li[data-part] [data-knead="scroll-area"]')).toHaveCount(0);
	await tileButton(frame, 'scroll-area').click();
	await expect(frame.getByRole('region', { name: 'Review sections' })).toBeVisible();
	await expect(frame.getByRole('region', { name: 'Reference names' })).toBeVisible();
});
test('Table opens a real scrollable detail only; gallery previews never mount it', async ({
	page
}) => {
	await page.setViewportSize(fullPreviewViewport);
	for (const host of ['chatgpt', 'bare', 'claude', 'codex']) {
		const { frame, widget } = await openGallery(
			page,
			'host=' + host + '&theme=light&' + fullPreviewQuery
		);
		if (host === 'chatgpt') await expectFits(widget, 996, 112, ['full']);
		await expect(frame.locator('li[data-part] [data-knead="table"]')).toHaveCount(0);
		await tileButton(frame, 'table').click();
		const t = frame.getByRole('table', { name: /Review files/ });
		await expect(t).toBeVisible();
		await t.getByRole('button', { name: 'MB', exact: true }).focus();
		await page.keyboard.press('Enter');
		await expect(t.getByRole('columnheader', { name: 'MB', exact: true })).toHaveAttribute(
			'aria-sort',
			'ascending'
		);
	}
});
