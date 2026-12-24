import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { hydrated } from './part-harness';

const trend = (scope: Locator | Page, name: string) =>
	scope.getByRole('group', { name, exact: true });

async function open(page: Page) {
	await page.goto('/cards');
	await hydrated(page);
}

test('a trend card shows its number, change and history; stale and empty say so in words', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page);
	for (const mode of ['light', 'dark']) {
		const panel = page.locator(`[data-mode-panel=${mode}]`);

		const normal = trend(panel, `Active subscriptions (${mode})`);
		await expect(normal).toHaveAttribute('data-state', 'normal');
		await expect(normal).toContainText('1,284');
		await expect(normal).toContainText('Up 37 from last week');
		await expect(normal.getByRole('img', { name: 'Last 7 days', exact: true })).toBeVisible();
		await expect(normal).toHaveCSS('border-inline-start-style', 'solid');
		// Normal and empty have no rail; only stale keeps its dashed one.
		await expect(normal).toHaveCSS('border-inline-start-width', '1px');
		// Up is never a colour: the change line uses the same ink as the label.
		const ink = await normal.evaluate((node) => {
			const color = (part: string) =>
				getComputedStyle(node.querySelector(`[data-part=${part}]`)!).color;
			return {
				change: color('change'),
				label: getComputedStyle(node.querySelector('.label')!).color
			};
		});
		expect(ink.change).toBe(ink.label);

		const stale = trend(panel, `Site visits this week (${mode})`);
		await expect(stale).toHaveAttribute('data-state', 'stale');
		await expect(stale.locator('[data-part=stale]')).toHaveText('Out of date');
		await expect(stale).toContainText('Last updated 7:30 AM');
		await expect(stale).toHaveCSS('border-inline-start-style', 'dashed');
		await expect(stale).toHaveCSS('border-inline-start-width', '5px');
		await expect(stale.locator('[data-knead=sparkline]')).toHaveAttribute('data-dashed', 'true');
		// Dimmed through colour tokens, never opacity.
		expect(
			await stale.evaluate((node) =>
				[node, ...node.querySelectorAll('*')].every((el) => getComputedStyle(el).opacity === '1')
			)
		).toBe(true);

		const empty = trend(panel, `New this week (${mode})`);
		await expect(empty).toHaveAttribute('data-state', 'empty');
		await expect(empty).toContainText('Nothing from Stripe yet.');
		await expect(empty.locator('[data-part=change], [data-part=spark]')).toHaveCount(0);
		await expect(empty).toHaveCSS('border-inline-start-style', 'solid');
		await expect(empty).toHaveCSS('border-inline-start-width', '1px');
	}
});

test('rows lay out across, tiles stack with the sparkline at the bottom, and the range redraws', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page);
	const panel = page.locator('[data-mode-panel=light]');
	const card = trend(panel, 'Active subscriptions (light)');
	const box = (part: string) => card.locator(`[data-part=${part}]`).boundingBox();

	// Rows: label, number, change and sparkline left to right on one line.
	await expect(card).toHaveAttribute('data-layout', 'row');
	const [head, value, change, spark] = await Promise.all(
		['head', 'value', 'change', 'spark'].map(box)
	);
	expect(head!.x).toBeLessThan(value!.x);
	expect(value!.x).toBeLessThan(change!.x);
	expect(change!.x).toBeLessThan(spark!.x);
	expect(Math.abs(value!.y + value!.height / 2 - (spark!.y + spark!.height / 2))).toBeLessThan(8);

	// 30 days redraws the line over the month; the number and change stay.
	const line = () => card.locator('[data-knead=sparkline] .line').getAttribute('d');
	const week = await line();
	await page.getByRole('radio', { name: '30 days' }).check();
	await expect(card.getByRole('img', { name: 'Last 30 days', exact: true })).toBeVisible();
	expect(await line()).not.toBe(week);
	await expect(card).toContainText('1,284');
	await expect(card).toContainText('Up 37 from last week');

	// Tiles: label, number, change, then the sparkline under them, filling the card's width.
	await page.getByRole('radio', { name: 'Tiles' }).check();
	await expect(card).toHaveAttribute('data-layout', 'tile');
	const [tHead, tValue, tChange, tSpark] = await Promise.all(
		['head', 'value', 'change', 'spark'].map(box)
	);
	expect(tHead!.y).toBeLessThan(tValue!.y);
	expect(tValue!.y).toBeLessThan(tChange!.y);
	expect(tChange!.y).toBeLessThan(tSpark!.y);
	const tile = (await card.boundingBox())!;
	expect(tSpark!.width).toBeGreaterThan(tile.width * 0.7);
});

test('a narrow row stacks its words and keeps the sparkline on the right, axe clean', async ({
	page
}) => {
	await page.setViewportSize({ width: 375, height: 900 });
	await open(page);
	const card = trend(page.locator('[data-mode-panel=dark]'), 'AI spend this week (dark)');
	const [head, value, change, spark] = await Promise.all(
		['head', 'value', 'change', 'spark'].map((part) =>
			card.locator(`[data-part=${part}]`).boundingBox()
		)
	);
	expect(head!.y).toBeLessThan(value!.y);
	expect(value!.y).toBeLessThan(change!.y);
	expect(spark!.x).toBeGreaterThan(value!.x + value!.width);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const results = await new AxeBuilder({ page }).include('[data-trends]').analyze();
	expect(results.violations).toEqual([]);
});
