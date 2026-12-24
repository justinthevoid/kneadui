// The Home template as the showcase widget's fullscreen view, through the real host adapter: it
// takes the whole frame with no scrolling, opens a tile and gives the keyboard back.
import { expect, test } from '@playwright/test';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

for (const [host, width, height] of [
	['chatgpt', 1748, 1014],
	['chatgpt', 1992, 996],
	['chatgpt', 375, 812],
	['claude', 720, 600]
] as const)
	test(`${host} at ${width}x${height}: the home fills the frame, and a tile opens and closes`, async ({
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
		const opener = frame.getByRole('button', { name: 'Open the home' });
		await opener.focus();
		await page.keyboard.press('Enter');
		const leave = frame.getByRole('button', { name: 'Leave' });
		await expect(leave).toBeFocused();
		const view = frame.locator('[data-home-view]');
		const fits = () =>
			view.evaluate((element) => ({
				down: element.scrollHeight > element.clientHeight,
				across: element.scrollWidth > element.clientWidth
			}));
		await expect.poll(fits).toEqual({ down: width < 960, across: false });

		const tile = view.locator('[data-board-tile="projects"]');
		const claude = host === 'claude';
		const detail = frame.getByRole(claude ? 'tabpanel' : 'dialog', { name: 'Projects' });
		await tile.focus();
		await page.keyboard.press('Enter');
		await expect(detail.getByRole('rowheader', { name: 'Harbor' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(claude ? detail.locator('[data-part="place"]') : detail).toHaveCount(0);
		await expect(tile).toBeFocused();

		await leave.press('Enter');
		await expect(opener).toBeFocused();
		await expect(view).toHaveCount(0);
		expect(errors).toEqual([]);
		expect(outside, 'the bundle fetched nothing from outside').toEqual([]);
	});
