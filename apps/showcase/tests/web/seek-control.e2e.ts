import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const first = (page: Page) => page.getByRole('region', { name: 'Observed timeline example' });
const second = (page: Page) => page.getByRole('region', { name: 'Requested timeline example' });
const seek = (page: Page) =>
	first(page).getByRole('slider', { name: 'Observed player seek', includeHidden: true });

async function open(page: Page) {
	await page.goto('/consumer/seek');
	await expect(page.locator('[data-lab-ready]')).toHaveAttribute('data-lab-ready', 'true');
}
async function preview(slider: Locator, value: number) {
	await slider.focus();
	await slider.evaluate((input, next) => {
		(input as HTMLInputElement).value = String(next);
		input.dispatchEvent(new Event('input', { bubbles: true }));
	}, value);
}
async function publish(page: Page, name: string) {
	// An incoming observation changes state without stealing focus from the active gesture.
	await page
		.getByRole('button', { name, exact: true })
		.evaluate((button) => (button as HTMLButtonElement).click());
}

test('built controls preserve observed and requested policies without coupling instances', async ({
	page
}) => {
	await open(page);
	const input = seek(page);
	await preview(input, 90);
	await expect(input).toHaveValue('90');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveText('Preview 1:30');
	await expect(second(page).getByRole('slider', { name: 'Requested player seek' })).toHaveValue(
		'42'
	);
	await expect(second(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await input.dispatchEvent('change');
	await expect(input).toHaveValue('42');
	await expect(input).toHaveAttribute('aria-busy', 'true');
	await expect(input).toBeEnabled();
	await expect(first(page)).toContainText('Requested 1:30');
	await expect(first(page)).toHaveAttribute('data-commit-count', '1');
	await expect(second(page)).toHaveAttribute('data-commit-count', '0');

	const requested = second(page).getByRole('slider', { name: 'Requested player seek' });
	await requested.focus();
	await requested.press('Home');
	await expect(requested).toHaveValue('0');
	await expect(requested).toHaveAttribute('aria-valuetext', '0:00 of 3:40');
	await expect(second(page)).toContainText('Requested 0:00');
	await expect(second(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await expect(second(page)).toHaveAttribute('data-commit-count', '1');
	await expect(first(page)).toHaveAttribute('data-commit-count', '1');
	await expect(input).toHaveValue('42');
	await first(page).getByRole('button', { name: 'Confirm first request' }).click();
	await expect(input).toHaveValue('90');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('1:30');
	await expect(second(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');

	await preview(requested, 125);
	await publish(page, 'Replace source');
	await expect(requested).toHaveValue('125');
	await expect(requested).toBeFocused();
	await expect(second(page).locator('[data-knead="seek-preview"]')).toHaveText('Preview 2:05');
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await expect(first(page)).toHaveAttribute('data-commit-count', '1');
	await expect(second(page)).toHaveAttribute('data-commit-count', '1');
	await requested.press('Escape');
	await expect(requested).toHaveValue('0');
});

test('new observations preserve a draft while replacement invalidates stale change with the same input', async ({
	page
}) => {
	await open(page);
	const input = seek(page);
	await input.evaluate((node) => {
		(node as HTMLElement).dataset.identity = 'original-range';
	});
	await preview(input, 140);
	await publish(page, 'Publish 1:01');
	await expect(input).toHaveValue('140');
	await expect(input).toBeFocused();
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('1:01');
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveText('Preview 2:20');
	await publish(page, 'Replace source');
	await expect(input).toHaveValue('42');
	await expect(input).toBeFocused();
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await input.dispatchEvent('change');
	await expect(first(page)).toHaveAttribute('data-commit-count', '0');
	await expect(input).toHaveAttribute('data-identity', 'original-range');
	await input.press('ArrowRight');
	await expect(first(page)).toHaveAttribute('data-commit-count', '1');
	await expect(first(page)).toContainText('Requested 0:43');
});

test('unknown time remains unavailable with a custom formatter while known zero stays exact', async ({
	page
}) => {
	await open(page);
	const input = seek(page);
	await expect(input).toHaveAttribute('aria-valuetext', '42 seconds');
	await preview(input, 130);
	await publish(page, 'Remove duration');
	await expect(input).toBeVisible();
	await expect(input).toBeDisabled();
	await expect(input).toHaveAttribute('aria-valuetext', 'Time unavailable');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await expect(first(page)).toContainText('Time unavailable');
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await input.dispatchEvent('change');
	await publish(page, 'Forget time');
	await expect(input).toHaveAttribute('aria-valuetext', 'Time unavailable');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('—');
	await publish(page, 'Report invalid time');
	await expect(input).toBeDisabled();
	await expect(input).toHaveAttribute('aria-valuetext', 'Time unavailable');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('—');
	await publish(page, 'Show known zero');
	await expect(input).toBeEnabled();
	await expect(input).toHaveValue('0');
	await expect(input).toHaveAttribute('aria-valuetext', '0 seconds');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:00');
	await expect(first(page)).toHaveAttribute('data-commit-count', '0');

	await preview(input, 80);
	await input.dispatchEvent('change');
	await publish(page, 'Remove duration');
	await expect(input).toBeDisabled();
	await expect(first(page)).toContainText('Requested 1:20');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:00');
	await publish(page, 'Forget time');
	await expect(first(page)).toContainText('Requested 1:20');
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('—');
	await expect(first(page)).toHaveAttribute('data-commit-count', '1');
});

test('visibility and capability loss abandon drafts without remounting or submitting', async ({
	page
}) => {
	await open(page);
	const input = seek(page);
	await input.evaluate((node) => {
		(node as HTMLElement).dataset.identity = 'stable-range';
	});
	await preview(input, 115);
	await publish(page, 'Disable seeking');
	await expect(input).toBeDisabled();
	await expect(first(page)).toContainText('Seeking is temporarily unavailable.');
	await input.dispatchEvent('change');
	await publish(page, 'Enable seeking');
	await preview(input, 125);
	await publish(page, 'Hide timeline');
	await expect(input).toBeHidden();
	await input.dispatchEvent('change');
	await publish(page, 'Show timeline');
	await expect(input).toBeVisible();
	await expect(input).toHaveValue('42');
	await expect(input).toHaveAttribute('data-identity', 'stable-range');
	await expect(first(page)).toHaveAttribute('data-commit-count', '0');
});

test('escape and cancelled pointer gestures clear the preview without a seek', async ({ page }) => {
	await open(page);
	const input = seek(page);
	await preview(input, 88);
	await input.press('Escape');
	await expect(input).toHaveValue('42');
	await expect(first(page).locator('[data-knead="seek-preview"]')).toHaveCount(0);
	await input.dispatchEvent('pointerdown', { button: 0, pointerId: 7, pointerType: 'mouse' });
	await preview(input, 120);
	await page.evaluate(() =>
		window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7 }))
	);
	await input.dispatchEvent('change');
	await expect(input).toHaveValue('42');
	await expect(first(page)).toHaveAttribute('data-commit-count', '0');
	await expect(second(page)).toHaveAttribute('data-commit-count', '0');
});

test('narrow packaged controls retain keyboard access under theme and motion changes', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 1100 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page);
	const input = seek(page);
	await input.focus();
	await input.press('End');
	await expect(first(page)).toContainText('Requested 3:40');
	await publish(page, 'Change first theme');
	await expect(input).toBeFocused();
	await expect(first(page).locator('[data-knead-theme]')).toHaveAttribute('data-mode', 'dark');
	await expect(first(page).locator('[data-knead-theme]')).toHaveAttribute('data-motion', 'reduced');
	await expect(second(page).locator('[data-knead-theme]')).toHaveAttribute('data-motion', 'none');
	const focusClearance = await input.evaluate((node) => {
		const caption = node
			.closest('[data-knead="seek-control"]')!
			.querySelector('[data-knead="confirmed-position"]')!;
		const style = getComputedStyle(node);
		return (
			caption.getBoundingClientRect().top -
			node.getBoundingClientRect().bottom -
			parseFloat(style.outlineWidth) -
			parseFloat(style.outlineOffset)
		);
	});
	expect(
		focusClearance,
		'Time labels must clear the visible native focus outline.'
	).toBeGreaterThanOrEqual(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
		.analyze();
	expect(result.violations).toEqual([]);
	await page.emulateMedia({ forcedColors: 'active' });
	await expect(input).toBeVisible();
	await input.press('Home');
	await expect(first(page)).toContainText('Requested 0:00');
});

test('packaged seek content renders without JavaScript', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
	const page = await context.newPage();
	await page.goto('/consumer/seek');
	await expect(first(page).getByRole('heading', { name: 'Daylight, slowly' })).toBeVisible();
	await expect(seek(page)).toBeVisible();
	await expect(first(page).locator('[data-knead="confirmed-position"]')).toHaveText('0:42');
	await context.close();
});
