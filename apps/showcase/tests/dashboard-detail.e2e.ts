// A Dashboard tile's detail in the showcase widget, through the real host adapter: a side drawer in
// ChatGPT's frame, the bottom drawer at a phone's size, and in place under the Claude stub.
import { expect, test } from '@playwright/test';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

for (const [host, width, height, side] of [
	['chatgpt', 1748, 1014, 'right'],
	['chatgpt', 375, 812, 'bottom'],
	['claude', 900, 900, undefined]
] as const)
	test(`${host} at ${width}x${height}: a tile's detail opens ${side ? `in the ${side} drawer` : 'in place'} and closes`, async ({
		context,
		page
	}) => {
		const { outside } = await serveBuilt(context);
		const errors: string[] = [];
		onPageError(page, (message) => errors.push(message));
		await page.setViewportSize({ width: width + 8, height: height + 14 });
		await page.goto(
			`${origin}/harness/index.html?host=${host}&theme=light&maxWidth=${width}&maxHeight=${height}`
		);
		await page.evaluate(() => window.harness.initialized);
		const frame = page.frameLocator('#frame');
		await frame.getByRole('tab', { name: 'Look' }).click();
		await frame.getByRole('button', { name: 'Open the dashboard' }).click();
		const button = frame.getByRole('button', { name: 'Revenue by day', exact: true });
		const detail = frame.getByRole(side ? 'dialog' : 'region', { name: 'Revenue by day' });

		await button.focus();
		await page.keyboard.press('Enter');
		await expect(detail.getByRole('rowheader', { name: 'Sunday' })).toBeVisible();
		if (side) await expect(detail).toHaveAttribute('data-side', side);
		else await expect(detail).toHaveAttribute('data-placement', 'inline');
		await expect
			.poll(() => detail.evaluate((element) => element.contains(document.activeElement)))
			.toBe(true);
		await page.keyboard.press('Escape');
		await expect(detail).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await detail.getByRole('button', { name: 'Close' }).click();
		await expect(detail).toHaveCount(0);
		await expect(button).toBeFocused();
		// Escape closed the detail, not the view around it.
		await expect(frame.locator('[data-dashboard-view]')).toBeVisible();
		expect(errors).toEqual([]);
		expect(outside, 'the bundle fetched nothing from outside').toEqual([]);
	});
