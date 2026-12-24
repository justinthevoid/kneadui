// The Dashboard template on its consumer page, from the built packages. ChatGPT's sizes are the
// recorded ones, 112px covered at the bottom; the others are design sizes.
import { expect, test, type Page } from '@playwright/test';
import { chatgptInset, expectNoAxeViolations, settled, watchErrors } from './part-harness';

declare global {
	interface Window {
		kneadDashboard: { loaded(): void; sell(): void };
	}
}

const dashboard = (page: Page) => page.locator('[data-knead="dashboard"]');
const ids = ['revenue', 'orders', 'subscribers', 'refunds', 'roasts', 'recent'];

async function open(
	page: Page,
	width: number,
	height: number,
	query: Record<string, string | number> = {}
) {
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams(
		Object.entries({ host: 'chatgpt', width, height, motion: 'none', ...query }).map(
			([key, value]) => [key, String(value)]
		)
	);
	await page.goto(`/consumer/dashboard?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

/** The tiles grouped into rows by their top edge, the lowest bottom edge, and what overflows. */
const layout = (page: Page) =>
	dashboard(page).evaluate((element) => {
		const tiles = [...element.querySelectorAll<HTMLElement>('[data-tile]')];
		const rows = new Map<number, string[]>();
		for (const tile of tiles) {
			const top = Math.round(tile.getBoundingClientRect().top);
			rows.set(top, [...(rows.get(top) ?? []), tile.dataset.tile!]);
		}
		const html = document.documentElement;
		return {
			rows: [...rows.values()],
			// A tile's part must fill the tile and stay inside it.
			loose: tiles
				.filter((tile) => {
					const part = tile.firstElementChild!.getBoundingClientRect();
					const box = tile.getBoundingClientRect();
					return Math.abs(part.height - box.height) > 1 || Math.abs(part.width - box.width) > 1;
				})
				.map((tile) => tile.dataset.tile),
			lowest: Math.max(...tiles.map((tile) => tile.getBoundingClientRect().bottom)),
			scrollsDown: html.scrollHeight > html.clientHeight,
			scrollsAcross: html.scrollWidth > html.clientWidth,
			// Tables that need their own sideways scroll.
			tables: [...element.querySelectorAll('[data-part="scroll-viewport"]')].filter(
				(view) => view.scrollWidth > view.clientWidth + 1
			).length
		};
	});

const wide = [ids.slice(0, 4), ids.slice(4)];
const paired = [ids.slice(0, 2), ids.slice(2, 4), ['roasts'], ['recent']];

for (const [width, height] of [
	[1748, 1014],
	[1992, 996]
]) {
	test(`ChatGPT's sidebar at ${width}x${height}: everything shows, ending above the message box`, async ({
		page
	}) => {
		const errors = watchErrors(page);
		await open(page, width, height);
		const shown = await layout(page);
		expect(shown).toMatchObject({
			rows: wide,
			loose: [],
			scrollsDown: false,
			scrollsAcross: false,
			tables: 0
		});
		// The tiles fill the room down to the page's 20px margin over the inset, and no further.
		expect(shown.lowest).toBeCloseTo(height - chatgptInset - 20, 0);
		expect(errors).toEqual([]);
	});
}

test('a phone pairs the numbers, stacks the tables and scrolls clear of the inset', async ({
	page
}) => {
	await open(page, 390, 844);
	const shown = await layout(page);
	expect(shown).toMatchObject({
		rows: paired,
		loose: [],
		scrollsDown: true,
		scrollsAcross: false,
		tables: 0
	});
	await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
	expect((await layout(page)).lowest).toBeLessThanOrEqual(844 - chatgptInset);

	await open(page, 320, 700);
	expect(await layout(page)).toMatchObject({ rows: ids.map((id) => [id]), scrollsAcross: false });
});

test('the board steps apply to the container, and larger text counts as a smaller one', async ({
	page
}) => {
	await open(page, 960, 900);
	expect(await layout(page)).toMatchObject({ rows: wide, scrollsAcross: false });
	await open(page, 959, 900);
	expect(await layout(page)).toMatchObject({ rows: paired, scrollsAcross: false });
	// The same window, with the template in a narrow place on the page.
	await open(page, 1748, 1014);
	await page.locator('main').evaluate((main) => (main.style.inlineSize = '390px'));
	expect((await layout(page)).rows).toEqual(paired);
	await open(page, 1748, 1014);
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	expect(await layout(page)).toMatchObject({ rows: paired, scrollsAcross: false });
});

test('height: a longer page takes the content, a number is the least height, and a host resize follows', async ({
	page
}) => {
	const tall = () => dashboard(page).evaluate((element) => element.getBoundingClientRect().height);
	await open(page, 1748, 1400, { height: 1400 });
	expect(await tall()).toBe(1400);
	await open(page, 1748, 1400, { height: 1400, fit: 'content' });
	expect(await tall()).toBeLessThan(1000);
	await open(page, 1748, 1400, { height: 1400, fit: 1200 });
	expect(await tall()).toBe(1200);
	// With no host around the page, the port measures the frame.
	await open(page, 1748, 1100, { host: 'none' });
	expect(await tall()).toBe(1100);
	await page.setViewportSize({ width: 1748, height: 1200 });
	await expect.poll(tall).toBe(1200);
});

test('new data keeps every tile and its place', async ({ page }) => {
	await open(page, 1748, 1014, { loading: 'on' });
	const before = await layout(page);
	await dashboard(page).evaluate((element) =>
		element.querySelectorAll('[data-tile]').forEach((tile, index) => (tile.id = `kept-${index}`))
	);
	await page.evaluate(() => window.kneadDashboard.loaded());
	const revenue = page.getByRole('group', { name: 'Revenue' });
	await expect(revenue).toContainText('$48,210');
	await page.evaluate(() => window.kneadDashboard.sell());
	await expect(revenue).toContainText('$49,200');
	expect((await layout(page)).rows).toEqual(before.rows);
	await expect(page.locator('[id^="kept-"]')).toHaveCount(ids.length);
});

test('the server sends the headings, numbers and rows', async ({ browser }) => {
	const context = await browser.newContext({
		javaScriptEnabled: false,
		viewport: { width: 1748, height: 1014 }
	});
	try {
		const page = await context.newPage();
		await page.goto('/consumer/dashboard?host=chatgpt');
		await expect(page.getByRole('heading', { level: 1, name: 'This week' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Best sellers' })).toBeVisible();
		await expect(page.getByRole('table')).toHaveCount(2);
		await expect(page.getByRole('rowheader', { name: 'Harbor Blend' })).toBeVisible();
		expect((await layout(page)).rows).toEqual(wide);
	} finally {
		await context.close();
	}
});

test('right to left, the first tile starts at the right', async ({ page }) => {
	await open(page, 1748, 1014, { dir: 'rtl' });
	const first = (await page.locator('[data-tile="revenue"]').boundingBox())!;
	const second = (await page.locator('[data-tile="orders"]').boundingBox())!;
	expect(first.x).toBeGreaterThanOrEqual(second.x + second.width);
	expect((await layout(page)).scrollsAcross).toBe(false);
});

test('axe finds nothing, light and dark, wide and on a phone', async ({ page }) => {
	for (const mode of ['light', 'dark'])
		for (const [width, height] of [
			[1748, 1014],
			[390, 844]
		]) {
			await open(page, width, height, { mode });
			await settled(page.locator('[data-tile="revenue"]'));
			await expectNoAxeViolations(page, `dashboard ${mode} ${width}`);
		}
});
