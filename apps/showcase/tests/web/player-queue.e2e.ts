import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { onPageError } from '../page-errors.ts';

const player = (page: Page) => page.locator('[data-knead="player-queue"]').first();
const entry = (page: Page, id: string) => player(page).locator(`[data-entry-id="${id}"]`);
const action = (page: Page, name: string) => player(page).locator(`[data-action="${name}"]`);

async function gotoApp(page: Page, path = '/') {
	await page.goto(path);
	await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
}

async function stressControls(page: Page) {
	const controls = page.locator('details.stress-controls');
	if (!(await controls.evaluate((node) => (node as HTMLDetailsElement).open))) {
		await controls.locator(':scope > summary').click();
	}
}

async function scene(page: Page, value: string) {
	await stressControls(page);
	await page.getByLabel('Fixture scene').selectOption(value);
}

async function delay(page: Page, milliseconds: number) {
	await stressControls(page);
	await page.getByLabel('Response delay').selectOption(String(milliseconds));
}

async function noPageOverflow(page: Page) {
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true
	);
}

test('acknowledges transport and keeps a failed command recoverable', async ({ page }) => {
	await gotoApp(page);
	await delay(page, 900);
	await action(page, 'play').click();
	await expect(player(page).getByRole('status')).toContainText(/starting|playback|pending/i);
	await expect(player(page)).toHaveAttribute('data-playback', 'paused');
	await expect(player(page)).toHaveAttribute('data-playback', 'playing', { timeout: 3000 });
	await action(page, 'pause').click();
	await expect(player(page)).toHaveAttribute('data-playback', 'paused', { timeout: 3000 });

	// A pending start can be countermanded without briefly claiming confirmed playback.
	await action(page, 'play').click();
	await action(page, 'pause').click();
	await expect(player(page)).toHaveAttribute('data-playback', 'paused');
	await expect(player(page).getByRole('status')).toHaveAttribute('data-pending', 'false', {
		timeout: 3000
	});
	await expect(player(page)).toHaveAttribute('data-playback', 'paused');

	await delay(page, 0);
	await page.getByRole('button', { name: 'Make next command fail', exact: true }).click();
	await action(page, 'play').click();
	await expect(player(page)).toContainText('The demo command failed.');
	await expect(action(page, 'play')).toHaveCount(1);
	await player(page).getByRole('button', { name: 'Try again', exact: true }).click();
	await expect(action(page, 'pause')).toHaveCount(1);
	await expect(player(page)).not.toContainText('The demo command failed.');
});

test('late acknowledgments cannot replace a newer queue selection or duplicate identity', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 900);
	await entry(page, 'entry-window').click();
	await expect(entry(page, 'entry-dusk')).toHaveAttribute('data-current', 'true');
	await entry(page, 'entry-orbit').click();
	await expect(entry(page, 'entry-orbit')).toHaveAttribute('data-current', 'true', {
		timeout: 3000
	});
	await expect(entry(page, 'entry-window')).not.toHaveAttribute('data-current', 'true');
	await delay(page, 0);
	await entry(page, 'entry-dusk-reprise').click();
	await expect(entry(page, 'entry-dusk-reprise')).toHaveAttribute('data-current', 'true');
	await expect(entry(page, 'entry-dusk')).not.toHaveAttribute('data-current', 'true');
});

test('native keyboard seeking and disclosure preserve an operable focus target', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	const seek = player(page).getByRole('slider', { name: /^Seek/ });
	await seek.focus();
	await seek.press('ArrowRight');
	await expect(seek).toHaveValue('43');
	await expect(seek).toBeFocused();
	await seek.press('End');
	await expect(seek).toHaveValue('248');
	await seek.press('Home');
	await expect(seek).toHaveValue('0');

	const disclosure = player(page).locator('details[data-knead="disclosure"]');
	const summary = disclosure.locator(':scope > summary');
	await summary.focus();
	await summary.press('Space');
	await expect(disclosure).toHaveJSProperty('open', false);
	await expect(summary).toBeFocused();
	await summary.press('Enter');
	await expect(disclosure).toHaveJSProperty('open', true);
	await expect(summary).toBeFocused();
});

test('a local seek draft is discarded when its queue entry changes', async ({ page }) => {
	await gotoApp(page);
	await delay(page, 0);
	const seek = player(page).getByRole('slider', { name: /^Seek/ });
	await seek.evaluate((node) => {
		const input = node as HTMLInputElement;
		input.value = '88';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(seek).toHaveValue('88');
	await expect(player(page).locator('[data-knead="seek-preview"]')).toHaveText('Preview 1:28');
	await expect(player(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await entry(page, 'entry-window').click();
	await expect(entry(page, 'entry-window')).toHaveAttribute('data-current', 'true');
	await expect(seek).toHaveValue('0');
});

test('empty and unknown-duration fixtures expose truthful availability', async ({ page }) => {
	await gotoApp(page);
	await scene(page, 'empty');
	await expect(player(page).locator('[data-entry-id]')).toHaveCount(0);
	await expect(action(page, 'play')).toBeDisabled();
	await scene(page, 'unknown-duration');
	await expect(player(page).getByRole('slider', { name: /^Seek/ })).toBeDisabled();
	await expect(entry(page, 'entry-dusk').locator('.queue-duration')).toHaveText('—');
	await expect(player(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await scene(page, 'missing-art');
	await expect(entry(page, 'entry-dusk')).toHaveAttribute('data-current', 'true');
	await expect(player(page)).toContainText('As the city slows');
});

test('long content reflows at a 320px viewport in both color modes', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 900 });
	await gotoApp(page);
	await scene(page, 'long');
	await noPageOverflow(page);
	await expect(action(page, 'play')).toBeVisible();
	await expect(player(page)).toContainText('Somewhere between the last train home');
	await page.getByLabel('Color mode', { exact: true }).selectOption('dark');
	await noPageOverflow(page);
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations).toEqual([]);
	await page.screenshot({ path: 'evidence/lab-narrow-dark.png', fullPage: true });
});

test('restricted motion settles a held press and keeps selection intact', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page);
	const provider = page.locator('[data-knead-theme]').first();
	await expect(provider).toHaveAttribute('data-motion', 'full');
	const play = action(page, 'play');
	await play.scrollIntoViewIfNeeded();
	const visual = play.locator('[data-knead="press-visual"]');
	const box = await play.boundingBox();
	if (!box) throw new Error('Play control has no layout box');
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await expect
		.poll(() => visual.evaluate((node) => getComputedStyle(node).transform))
		.not.toBe('none');
	const heldBox = await play.boundingBox();
	expect(heldBox?.width).toBe(box.width);
	expect(heldBox?.height).toBe(box.height);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(provider).toHaveAttribute('data-motion', 'reduced');
	await expect.poll(() => visual.evaluate((node) => getComputedStyle(node).transform)).toBe('none');
	// Reduced keeps only a 120ms opacity fade: the press's scale no longer transitions.
	await expect
		.poll(() => visual.evaluate((node) => getComputedStyle(node).transitionProperty))
		.toBe('opacity');
	await expect
		.poll(() => visual.evaluate((node) => getComputedStyle(node).transitionDuration))
		.toBe('0.12s');
	await page.mouse.up();
	await page.getByLabel('Motion preference', { exact: true }).selectOption('none');
	await expect(provider).toHaveAttribute('data-motion', 'none');
	await expect(entry(page, 'entry-dusk')).toHaveAttribute('data-current', 'true');
});

test('built package instances isolate state and inherited policy', async ({ page }) => {
	const errors: string[] = [];
	onPageError(page, (message) => errors.push(message));
	await gotoApp(page, '/consumer');
	const first = page.getByRole('region', { name: 'First package instance', exact: true });
	const second = page.getByRole('region', { name: 'Second package instance', exact: true });
	await first.locator('[data-action="play"]').click();
	await expect(first.locator('[data-action="pause"]')).toHaveCount(1);
	await expect(second.locator('[data-action="play"]')).toHaveCount(1);
	await page.getByRole('button', { name: 'Change first theme' }).click();
	await expect(first.locator('[data-knead-theme]').first()).toHaveAttribute('data-brand', 'iris');
	await expect(second.locator('[data-knead-theme]').first()).toHaveAttribute('data-mode', 'dark');
	await expect(second.locator('[data-knead-theme]').first()).toHaveAttribute('data-motion', 'none');
	const nested = page.getByRole('button', { name: 'Nested preference check' });
	await expect(nested.locator('xpath=ancestor::*[@data-knead-theme][1]')).toHaveAttribute(
		'data-motion',
		'none'
	);
	expect(errors).toEqual([]);
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations).toEqual([]);
	await page.screenshot({ path: 'evidence/package-instances.png', fullPage: true });
});

test('server-rendered identity and native disclosure work before hydration', async ({
	browser
}) => {
	const context = await browser.newContext({
		javaScriptEnabled: false,
		reducedMotion: 'reduce',
		baseURL: test.info().project.use.baseURL
	});
	const page = await context.newPage();
	await page.goto('/');
	await expect(page.getByRole('heading', { name: /Interfaces with/ })).toBeVisible();
	await expect(player(page)).toContainText('As the city slows');
	const disclosure = player(page).locator('details[data-knead="disclosure"]');
	await disclosure.locator(':scope > summary').click();
	await expect(disclosure).not.toHaveAttribute('open');
	await context.close();
});

test('light, dark, host preview, and forced colors retain accessible structure', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1100 });
	await gotoApp(page);
	const result = await new AxeBuilder({ page }).analyze();
	expect(result.violations).toEqual([]);
	await page.screenshot({ path: 'evidence/lab-linen-light.png', fullPage: true });
	await page.getByRole('button', { name: /Iris Cool/ }).click();
	await page.getByLabel('Color mode', { exact: true }).selectOption('dark');
	const dark = await new AxeBuilder({ page }).analyze();
	expect(dark.violations).toEqual([]);
	await page.screenshot({ path: 'evidence/lab-iris-dark.png', fullPage: true });
	await page.getByRole('button', { name: 'ChatGPT preview', exact: true }).click();
	await expect(
		page.getByText('ChatGPT profile preview · Live host integration comes in a later slice.')
	).toBeVisible();
	await page.emulateMedia({ forcedColors: 'active' });
	await action(page, 'play').focus();
	await expect(action(page, 'play')).toBeFocused();
	await expect(action(page, 'play')).toBeVisible();
	await noPageOverflow(page);
});
test('artwork expansion preserves its node and state through reversal and theme changes', async ({
	page
}) => {
	await gotoApp(page);
	const artwork = player(page).locator('[data-knead="artwork"]');
	await artwork.evaluate((node) => node.setAttribute('data-review-identity', 'same-artwork'));
	const toggle = action(page, 'toggle-artwork');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	await expect(player(page).getByText('Small hours', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: /Iris Cool/ }).click();
	await expect(artwork).toHaveAttribute('data-review-identity', 'same-artwork');
	await expect(player(page)).toHaveAttribute('data-current-entry-id', 'entry-dusk');
	await page.getByLabel('Motion preference', { exact: true }).selectOption('none');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	const details = player(page).locator('.artwork-details');
	await expect(details).toHaveAttribute('aria-hidden', 'true');
	await expect(details).toHaveJSProperty('inert', true);
	await expect.poll(() => details.evaluate((node) => node.getBoundingClientRect().height)).toBe(0);
	await expect(toggle).toBeFocused();
});

test('a failed keyboard seek keeps the same focused input and restores confirmed time', async ({
	page
}) => {
	await gotoApp(page);
	await delay(page, 0);
	await page.getByRole('button', { name: 'Make next command fail', exact: true }).click();
	const seek = player(page).getByRole('slider', { name: /^Seek/ });
	await seek.evaluate((node) => node.setAttribute('data-review-identity', 'same-input'));
	await seek.focus();
	await seek.press('ArrowRight');
	await expect(player(page).getByRole('alert')).toContainText('The demo command failed.');
	await expect(seek).toHaveValue('42');
	await expect(seek).toBeFocused();
	await expect(seek).toHaveAttribute('data-review-identity', 'same-input');
	await seek.press('ArrowRight');
	await expect(player(page).getByRole('alert')).toHaveCount(0);
	await expect(seek).toHaveValue('43');
	await expect(seek).toBeFocused();
});

test('new duration metadata cancels an active draft without replacing the input', async ({
	page
}) => {
	await gotoApp(page);
	await stressControls(page);
	const seek = player(page).getByRole('slider', { name: /^Seek/ });
	await seek.evaluate((node) => node.setAttribute('data-review-identity', 'same-input'));
	await seek.focus();
	await seek.evaluate((node) => {
		const input = node as HTMLInputElement;
		input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
		input.value = '88';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(player(page).locator('[data-knead="seek-preview"]')).toHaveText('Preview 1:28');
	// A provider can revise metadata without moving keyboard focus or ending a drag first.
	await page
		.getByRole('button', { name: 'Set duration to 1:00', exact: true })
		.evaluate((node) => (node as HTMLButtonElement).click());
	await expect(seek).toHaveAttribute('max', '60');
	await expect(seek).toHaveValue('42');
	await expect(seek).toHaveAttribute('aria-valuetext', '0:42 of 1:00');
	await expect(player(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await expect(seek).toBeFocused();
	await expect(seek).toHaveAttribute('data-review-identity', 'same-input');
	await seek.evaluate((node) => {
		const input = node as HTMLInputElement;
		input.value = '59';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		input.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
	});
	await expect(player(page).getByRole('status')).toHaveAttribute('data-pending', 'false');
	await expect(player(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
});

test('lifting a motion restriction does not replay a completed disclosure entrance', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await gotoApp(page);
	const disclosure = player(page).locator('details[data-knead="disclosure"]');
	const summary = disclosure.locator(':scope > summary');
	await summary.click();
	await summary.click();
	await page.getByLabel('Motion preference', { exact: true }).selectOption('none');
	await expect(disclosure).toHaveJSProperty('open', true);
	await expect
		.poll(() =>
			disclosure.evaluate(
				(node) =>
					node
						.getAnimations({ subtree: true })
						.filter((animation) => animation.playState === 'running').length
			)
		)
		.toBe(0);
	await page.getByLabel('Motion preference', { exact: true }).selectOption('system');
	await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute('data-motion', 'full');
	const state = await disclosure.locator(':scope > .content').evaluate((node) => ({
		running: node.getAnimations().filter((animation) => animation.playState === 'running').length,
		opacity: getComputedStyle(node).opacity,
		transform: getComputedStyle(node).transform
	}));
	expect(state).toEqual({ running: 0, opacity: '1', transform: 'none' });
	await page.getByLabel('Motion preference', { exact: true }).selectOption('reduced');
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe(
		'auto'
	);
});

test('a narrow allocated surface uses compact layout even in a wide browser', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1100 });
	await gotoApp(page);
	await page.getByRole('checkbox', { name: /Try a narrow surface/ }).check();
	await expect(entry(page, 'entry-dusk').locator('.queue-number')).toBeHidden();
	await expect
		.poll(() => player(page).evaluate((node) => node.getBoundingClientRect().width))
		.toBe(320);
	await action(page, 'toggle-artwork').click();
	await expect(action(page, 'toggle-artwork')).toHaveAttribute('aria-expanded', 'true');
	await noPageOverflow(page);
	expect(await player(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
	await page.screenshot({ path: 'evidence/lab-narrow-container.png', fullPage: true });
});
