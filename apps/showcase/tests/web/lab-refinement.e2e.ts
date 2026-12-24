import { expect, test, type Locator, type Page } from '@playwright/test';

const initialOrder = [
	'entry-dusk',
	'entry-window',
	'entry-orbit',
	'entry-afterglow',
	'entry-dusk-reprise'
];
const firstMove = [initialOrder[1], initialOrder[0], ...initialOrder.slice(2)];
const player = (page: Page) => page.locator('[data-knead="player-queue"]').first();
const status = (page: Page) => player(page).locator('[data-knead="player-status"]');
const experiment = (page: Page) => page.getByRole('button', { name: 'Move a track', exact: true });

async function gotoApp(page: Page) {
	await page.goto('/');
	await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
}

async function stressControls(page: Page) {
	const details = page.locator('details.stress-controls');
	if (!(await details.evaluate((node) => (node as HTMLDetailsElement).open))) {
		await details.locator(':scope > summary').click();
	}
}

async function delay(page: Page, milliseconds: 0 | 900) {
	await stressControls(page);
	await page.getByLabel('Response delay', { exact: true }).selectOption(String(milliseconds));
}

async function order(page: Page) {
	return player(page)
		.locator('[data-queue-entry-id]')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-queue-entry-id')));
}

async function expectOrder(page: Page, expected: string[]) {
	await expect.poll(() => order(page)).toEqual(expected);
}

async function expectPlaybackUnchanged(page: Page) {
	const current = player(page).locator('[data-entry-id="entry-dusk"]');
	await expect(current).toHaveAttribute('data-current', 'true');
	await expect(current).toHaveAttribute('data-selected', 'true');
	await expect(player(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await expect(player(page)).toHaveAttribute('data-playback', 'paused');
}

async function queueAtRest(page: Page) {
	await player(page).evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
			)
	);
	await expect
		.poll(() =>
			player(page)
				.locator('[data-queue-entry-id]')
				.evaluateAll((nodes) =>
					nodes.every(
						(node) =>
							getComputedStyle(node).transform === 'none' &&
							node
								.getAnimations()
								.every((animation) => !['running', 'paused'].includes(animation.playState))
					)
				)
		)
		.toBe(true);
}

test('the guided move opens the queue, keeps focus, and repeats from confirmed order', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 900);
	const disclosure = player(page).locator('details[data-knead="disclosure"]');
	await disclosure.locator(':scope > summary').click();
	await expect(disclosure).toHaveJSProperty('open', false);

	await page.getByRole('link', { name: 'Try queue movement', exact: true }).click();
	await expect(disclosure).toHaveJSProperty('open', true);
	await expect(
		page.getByRole('heading', { name: 'Feel a small move.', exact: true })
	).toBeFocused();
	await expectOrder(page, initialOrder);
	await expect(status(page)).toHaveAttribute('data-pending', 'false');

	await page.keyboard.press('Tab');
	await expect(experiment(page)).toBeFocused();
	await experiment(page).press('Enter');
	await expect(status(page)).toHaveAttribute('data-pending', 'true');
	await expectOrder(page, initialOrder);
	const operationId = await status(page).getAttribute('data-operation-id');
	expect(operationId).toBeTruthy();
	await expect(experiment(page)).toHaveAttribute('aria-disabled', 'true');
	await experiment(page).press('Enter');
	await expect(status(page)).toHaveAttribute('data-operation-id', operationId!);

	await expectOrder(page, firstMove);
	await expect(player(page).locator('[data-knead="queue-status"]')).toHaveText(
		'Moved Open window to position 1 of 5.'
	);
	await expect(experiment(page)).toBeFocused();
	await expectPlaybackUnchanged(page);
	await experiment(page).press('Enter');
	await expectOrder(page, initialOrder);
	await expectPlaybackUnchanged(page);
	await expect(experiment(page)).toBeFocused();
});

test('the experiment uses manual queue changes and leaves a failed move recoverable', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	await player(page)
		.locator('[data-queue-entry-id="entry-window"] [data-action="move-down"]')
		.click();
	await expectOrder(page, [
		'entry-dusk',
		'entry-orbit',
		'entry-window',
		'entry-afterglow',
		'entry-dusk-reprise'
	]);
	await experiment(page).click();
	await expectOrder(page, initialOrder);
	await page.getByRole('button', { name: 'Make next command fail', exact: true }).click();
	await experiment(page).click();
	await expect(player(page)).toContainText('The demo command failed.');
	await expectOrder(page, initialOrder);
	await expectPlaybackUnchanged(page);
	await player(page).getByRole('button', { name: 'Try again', exact: true }).click();
	await expectOrder(page, firstMove);
	await experiment(page).click();
	await expectOrder(page, initialOrder);
	await expectPlaybackUnchanged(page);
});

test('unavailable experiments explain capability, missing tracks, and empty queues without resetting them', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const capability = page.getByRole('checkbox', { name: /Allow queue movement/ });
	await capability.uncheck();
	await expect(experiment(page)).toHaveAttribute('aria-disabled', 'true');
	await expect(page.locator('#experiment-action-hint')).toContainText(
		'Enable Allow queue movement'
	);
	await experiment(page).press('Enter');
	await expect(status(page)).toHaveAttribute('data-pending', 'false');
	await expectOrder(page, initialOrder);

	await capability.check();
	await player(page).locator('[data-entry-id="entry-window"]').click();
	await expect(player(page).locator('[data-entry-id="entry-window"]')).toHaveAttribute(
		'data-current',
		'true'
	);
	await page.getByRole('button', { name: 'Remove selected entry', exact: true }).click();
	await expect(experiment(page)).toHaveAttribute('aria-disabled', 'true');
	await expect(page.locator('#experiment-action-hint')).toContainText('The demo track was removed');
	const remaining = await order(page);
	await experiment(page).press('Enter');
	await expectOrder(page, remaining as string[]);
	await expect(player(page).locator('[data-queue-entry-id]')).toHaveCount(4);

	await page.getByLabel('Fixture scene', { exact: true }).selectOption('empty');
	await expect(page.locator('#experiment-action-hint')).toContainText('Choose Evening rotation');
	await expect(experiment(page)).toHaveAttribute('aria-disabled', 'true');
	await experiment(page).press('Enter');
	await expect(player(page).locator('[data-queue-entry-id]')).toHaveCount(0);
	await page.getByLabel('Fixture scene', { exact: true }).selectOption('normal');
	await expect(experiment(page)).toHaveAttribute('aria-disabled', 'false');
	await expectOrder(page, initialOrder);
});

test('nearby comparisons share state, explain host colors, and respect motion restrictions', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page);
	await delay(page, 0);
	const provider = page.locator('[data-knead-theme]').first();
	const quickTheme = page.getByRole('combobox', { name: 'Compare theme', exact: true });
	const quickCharacter = page.getByRole('combobox', { name: 'Compare character', exact: true });
	const fullCharacter = page.getByLabel('Motion character', { exact: true });

	await quickTheme.selectOption('iris');
	await expect(provider).toHaveAttribute('data-brand', 'iris');
	await expect(page.getByRole('button', { name: /^Iris Cool/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: /^Linen Warm/ }).click();
	await expect(quickTheme).toHaveValue('linen');
	await quickCharacter.selectOption('expressive');
	await expect(fullCharacter).toHaveValue('expressive');
	await fullCharacter.selectOption('precise');
	await expect(quickCharacter).toHaveValue('precise');

	await page.getByLabel('Motion preference', { exact: true }).selectOption('none');
	await quickCharacter.selectOption('expressive');
	await expect(provider).toHaveAttribute('data-motion', 'none');
	await expect(page.locator('.experiment-observe')).toContainText('Motion is restricted');
	await experiment(page).click();
	await expectOrder(page, firstMove);
	await queueAtRest(page);
	await page.getByLabel('Motion preference', { exact: true }).selectOption('system');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await quickCharacter.selectOption('tactile');
	await expect(provider).toHaveAttribute('data-motion', 'reduced');
	await experiment(page).click();
	await expectOrder(page, initialOrder);
	await queueAtRest(page);

	await page.getByRole('button', { name: 'ChatGPT preview', exact: true }).click();
	const hostColor = await player(page).evaluate((node) => getComputedStyle(node).backgroundColor);
	await quickTheme.selectOption('iris');
	await expect(player(page)).toHaveCSS('background-color', hostColor);
	await expect(page.locator('#quick-theme-context')).toHaveText(
		'ChatGPT uses host colors. Your Iris choice is kept for Standalone.'
	);
	await expect(page.locator('#theme-context')).toHaveText(
		'ChatGPT uses host colors. Your Iris choice is kept for Standalone.'
	);
	await page.getByRole('button', { name: 'Standalone', exact: true }).click();
	await expect(provider).toHaveAttribute('data-brand', 'iris');
	await expect(player(page)).not.toHaveCSS('background-color', hostColor);
	await expect(page.locator('#quick-theme-context')).toHaveCount(0);

	const comfortableTargets = page.locator(
		'.quick-compare select, .controls select, .segmented button, .stress-controls > summary, nav a'
	);
	for (const target of await comfortableTargets.all()) {
		const box = await target.boundingBox();
		expect(box, 'A visible lab control needs a layout box').not.toBeNull();
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}
});

async function splitWords(scope: Locator) {
	return scope.evaluateAll((nodes) => {
		const broken: { word: string; text: string; lines: number }[] = [];
		for (const element of nodes) {
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			let textNode: Node | null;
			while ((textNode = walker.nextNode())) {
				const text = textNode.textContent ?? '';
				for (const match of text.matchAll(/\S+/g)) {
					const range = document.createRange();
					range.setStart(textNode, match.index!);
					range.setEnd(textNode, match.index! + match[0].length);
					const tops = Array.from(range.getClientRects())
						.filter((rect) => rect.width > 0.5 && rect.height > 0.5)
						.map((rect) => Math.round(rect.top));
					const lines = [...new Set(tops)].length;
					if (lines > 1) broken.push({ word: match[0], text, lines });
				}
			}
		}
		return broken;
	});
}

test('200 percent text preserves readable track words and reachable controls on a narrow viewport', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await gotoApp(page);
	await stressControls(page);
	await page.evaluate(() => {
		document.documentElement.style.fontSize = '200%';
	});
	for (const scene of ['normal', 'long']) {
		await page.getByLabel('Fixture scene', { exact: true }).selectOption(scene);
		for (const expanded of [false, true]) {
			const artwork = player(page).locator('.artwork-toggle');
			if ((await artwork.getAttribute('aria-expanded')) !== String(expanded)) await artwork.click();
			expect(
				await page.evaluate(() => ({
					width: window.innerWidth,
					scrollWidth: document.documentElement.scrollWidth
				}))
			).toEqual({ width: 390, scrollWidth: 390 });
			const identity = player(page).locator(
				'.metadata h2, .metadata .artist, .queue-title, .queue-artist'
			);
			expect(
				await splitWords(identity),
				scene + ': ordinary track words must not break into letter columns'
			).toEqual([]);
			for (const button of await player(page)
				.locator('[data-action="move-up"], [data-action="move-down"]')
				.all()) {
				const box = await button.boundingBox();
				expect(box).not.toBeNull();
				expect(box!.x).toBeGreaterThanOrEqual(0);
				expect(box!.x + box!.width).toBeLessThanOrEqual(390);
				expect(box!.height).toBeGreaterThanOrEqual(44);
			}
		}
	}
});

const contrastCases = [
	{ brand: 'linen', host: 'standalone', mode: 'light' },
	{ brand: 'linen', host: 'standalone', mode: 'dark' },
	{ brand: 'iris', host: 'standalone', mode: 'light' },
	{ brand: 'iris', host: 'standalone', mode: 'dark' },
	{ brand: 'linen', host: 'chatgpt', mode: 'light' },
	{ brand: 'iris', host: 'chatgpt', mode: 'dark' }
] as const;

for (const appearance of contrastCases) {
	test(
		'pending caption has readable effective contrast: ' + Object.values(appearance).join(' / '),
		async ({ page }) => {
			await gotoApp(page);
			await delay(page, 900);
			await page
				.getByRole('combobox', { name: 'Compare theme', exact: true })
				.selectOption(appearance.brand);
			await page.getByLabel('Color mode', { exact: true }).selectOption(appearance.mode);
			if (appearance.host === 'chatgpt') {
				await page.getByRole('button', { name: 'ChatGPT preview', exact: true }).click();
			}
			await player(page).locator('[data-action="play"]').click();
			const caption = player(page).locator('.status-detail');
			await expect(caption).toBeVisible();
			const contrast = await caption.evaluate((node) => {
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 1;
				const context = canvas.getContext('2d', { willReadFrequently: true })!;
				const rgba = (color: string) => {
					context.clearRect(0, 0, 1, 1);
					context.fillStyle = color;
					context.fillRect(0, 0, 1, 1);
					return Array.from(context.getImageData(0, 0, 1, 1).data);
				};
				let current: Element | null = node;
				let opacity = 1;
				let background = [255, 255, 255, 255];
				while (current) {
					const style = getComputedStyle(current);
					opacity *= Number(style.opacity);
					const candidate = rgba(style.backgroundColor);
					if (candidate[3] === 255) {
						background = candidate;
						break;
					}
					current = current.parentElement;
				}
				const foreground = rgba(getComputedStyle(node).color);
				const alpha = (foreground[3] / 255) * opacity;
				const effective = foreground
					.slice(0, 3)
					.map((channel, index) => channel * alpha + background[index] * (1 - alpha));
				const luminance = (channels: number[]) =>
					channels.slice(0, 3).reduce((sum, channel, index) => {
						const value = channel / 255;
						return (
							sum +
							(value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) *
								[0.2126, 0.7152, 0.0722][index]
						);
					}, 0);
				const lighter = Math.max(luminance(effective), luminance(background));
				const darker = Math.min(luminance(effective), luminance(background));
				return { ratio: (lighter + 0.05) / (darker + 0.05), foreground, background, opacity };
			});
			expect(contrast.ratio, JSON.stringify(contrast)).toBeGreaterThanOrEqual(4.5);
			await expect(caption).toHaveCount(0);
			await expect(player(page)).toHaveAttribute('data-playback', 'playing');
		}
	);
}
