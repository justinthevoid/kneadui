// The ReviewDesk template as the showcase widget's fullscreen view, in the stub hosts at ChatGPT's
// recorded sidebar sizes and on a phone: it takes the whole frame, stays above the inset without
// scrolling it, follows the theme and gives the keyboard back.
import { expect, test } from '@playwright/test';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

test('the review desk fills the frame above the message box, and goes back', async ({
	context,
	page
}) => {
	const { outside } = await serveBuilt(context);
	const errors: string[] = [];
	onPageError(page, (message) => errors.push(message));

	for (const [width, height] of [
		[1748, 1014],
		[1992, 996],
		[390, 844]
	] as const) {
		await page.setViewportSize({ width: width + 8, height: height + 14 });
		await page.goto(
			`${origin}/harness/index.html?host=chatgpt&theme=light&maxWidth=${width}&maxHeight=${height}`
		);
		await page.evaluate(() => window.harness.initialized);
		const frame = page.frameLocator('#frame');
		await frame.getByRole('tab', { name: 'Look' }).click();
		const opener = frame.getByRole('button', { name: 'Open the review desk' });
		await opener.focus();
		await page.keyboard.press('Enter');
		const back = frame.getByRole('button', { name: 'Leave' });
		await expect(back).toBeFocused();
		const view = frame.locator('[data-review-view]');
		const fits = () =>
			view.evaluate((element) => ({
				size: [element.clientWidth, element.clientHeight],
				scrolls: element.scrollHeight > element.clientHeight,
				across: element.scrollWidth > element.clientWidth
			}));
		const fitted = { size: [width, height], scrolls: false, across: false };
		await expect.poll(fits).toEqual(fitted);

		await frame.getByRole('button', { name: /^Harbor loop/ }).click();
		await expect(view.locator('[data-part="stage"]')).toBeFocused();
		await expect.poll(fits).toEqual(fitted);
		expect(
			await view
				.locator('[data-part="actions"]')
				.evaluate((element) => element.getBoundingClientRect().bottom)
		).toBeLessThanOrEqual(height - 112);

		const pageColour = () =>
			view.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
		const light = await pageColour();
		await page.evaluate(() => window.harness.update({ theme: 'dark' }));
		await expect.poll(pageColour).not.toBe(light);

		await back.press('Enter');
		await expect(opener).toBeFocused();
		await expect(view).toHaveCount(0);
	}
	expect(errors).toEqual([]);
	expect(outside, 'the bundle fetched nothing from outside').toEqual([]);
});
