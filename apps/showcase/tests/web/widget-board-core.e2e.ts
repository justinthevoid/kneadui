import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, watchErrors } from './part-harness';

const board = (page: Page) => page.getByRole('region', { name: 'Canonical widget board' });
const tile = (page: Page, id: string) => board(page).locator('[data-board-tile="' + id + '"]');
const tiles = (page: Page) => board(page).locator('[data-board-tile]');
const ids = (page: Page) =>
	tiles(page).evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-board-tile')));
const sizes = (page: Page) =>
	tiles(page).evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-board-size')));
const status = (page: Page, expected: string) =>
	expect(board(page)).toHaveAttribute('data-board-status', expected);
async function open(page: Page, scenario = 'roomy', width = 1280, height = 900, query = '') {
	const errors = watchErrors(page);
	await page.setViewportSize({ width, height });
	await page.goto('/research/widget-board-core?case=' + scenario + query);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	return errors;
}
async function contained(page: Page) {
	const result = await board(page).evaluate((el) => {
		const region = el.getBoundingClientRect();
		const items = Array.from(el.querySelectorAll<HTMLElement>('[data-board-item]'));
		const rects = items.map((item) => item.getBoundingClientRect());
		return {
			outside: rects.some(
				(r) =>
					r.left < region.left - 1 ||
					r.right > region.right + 1 ||
					r.top < region.top - 1 ||
					r.bottom > region.bottom + 1
			),
			overlap: rects.some((a, i) =>
				rects
					.slice(i + 1)
					.some(
						(b) =>
							a.left < b.right - 0.1 &&
							b.left < a.right - 0.1 &&
							a.top < b.bottom - 0.1 &&
							b.top < a.bottom - 0.1
					)
			),
			clipped: items.some(
				(n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1
			)
		};
	});
	expect(result).toEqual({ outside: false, overlap: false, clipped: false });
}
const scenario = (page: Page) => page.getByLabel('Scenario');
const count = (page: Page) => page.getByTestId('intent-count');
async function detail(page: Page, kind: string, expected: string[]) {
	const dialog = page.getByRole('dialog', { name: 'Widget details' });
	await expect(dialog).toBeVisible();
	await expect(page.getByTestId('intent-kind')).toHaveText(kind);
	expect(
		await dialog
			.locator('[data-detail-id]')
			.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-detail-id')))
	).toEqual(expected);
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
}

test('built canonical component renders the lead and exact ordered tiles; native open intent once', async ({
	page
}) => {
	const errors = await open(page);
	await status(page, 'fit');
	expect(await ids(page)).toEqual(['a', 'b', 'c', 'd']);
	expect(await sizes(page)).toEqual(['M', 'S', 'S', 'S']);
	await expect(board(page).locator('[data-board-lead]')).toBeVisible();
	await contained(page);
	expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(
		true
	);
	await tile(page, 'b').focus();
	await page.keyboard.press('Enter');
	await detail(page, 'widget', ['b']);
	await expect(tile(page, 'b')).toBeFocused();
	await expect(count(page)).toHaveText('1');
	expect(errors).toEqual([]);
});

test('explicit header policy controls collapse; data-only updates keep placement and DOM identity', async ({
	page
}) => {
	const errors = await open(page, 'compact');
	await status(page, 'fit');
	expect(await sizes(page)).toEqual(['S', 'S', 'S', 'S']);
	await scenario(page).selectOption('priority');
	await status(page, 'fit');
	expect(await sizes(page)).toEqual(['M', 'S', 'H', 'H']);
	await contained(page);
	const before = await tiles(page).evaluateAll((nodes) =>
		nodes.map((n) => ({
			id: n.getAttribute('data-board-tile'),
			rect: n.getBoundingClientRect().toJSON()
		}))
	);
	const handle = await tile(page, 'a').elementHandle();
	await tile(page, 'a').focus();
	await page
		.getByRole('button', { name: 'Update content' })
		.evaluate((el: HTMLElement) => el.click());
	await expect(tile(page, 'a')).toContainText('Cloudy · 1');
	await expect(tile(page, 'a')).toBeFocused();
	expect(await tile(page, 'a').evaluate((el, old) => el === old, handle)).toBe(true);
	expect(
		await tiles(page).evaluateAll((nodes) =>
			nodes.map((n) => ({
				id: n.getAttribute('data-board-tile'),
				rect: n.getBoundingClientRect().toJSON()
			}))
		)
	).toEqual(before);
	await expect(count(page)).toHaveText('0');
	expect(errors).toEqual([]);
});

test('overflow opens exactly omitted visible IDs and fallback preserves the full visible inventory', async ({
	page
}) => {
	const errors = await open(page, 'overflow');
	await status(page, 'fit');
	expect(await ids(page)).toEqual(['a', 'c', 'd']);
	await contained(page);
	const overflow = board(page).getByRole('button', { name: '+2 more', exact: true });
	await overflow.focus();
	await page.keyboard.press('Space');
	await detail(page, 'overflow', ['e', 'f']);
	await expect(overflow).toBeFocused();
	await page
		.getByRole('button', { name: 'Shrink container' })
		.evaluate((el: HTMLElement) => el.click());
	await status(page, 'allocation-too-small');
	const fallback = board(page).getByRole('button', { name: 'Open all visible widgets' });
	await expect(fallback).toBeFocused();
	await page.keyboard.press('Enter');
	await detail(page, 'all', ['a', 'c', 'd', 'e', 'f']);
	await expect(fallback).toBeFocused();
	await page.getByRole('button', { name: 'Restore allocation' }).click();
	await status(page, 'fit');
	await expect(count(page)).toHaveText('2');
	expect(errors).toEqual([]);
});

test('unavailable and undetermined fit use accessible fallback, not false partial fit', async ({
	page
}) => {
	const errors = await open(page, 'tiny');
	await status(page, 'unavailable');
	await expect(tiles(page)).toHaveCount(0);
	await board(page).getByRole('button', { name: 'Open all visible widgets' }).click();
	await detail(page, 'all', ['a', 'b', 'c', 'd']);
	await scenario(page).selectOption('unknown');
	await status(page, 'undetermined');
	await expect(tiles(page)).toHaveCount(0);
	await board(page).getByRole('button', { name: 'Open all visible widgets' }).click();
	await detail(page, 'all', ['a', 'b', 'c', 'd']);
	await scenario(page).selectOption('future');
	await status(page, 'fit');
	expect(await sizes(page)).toEqual(['S', 'S', 'S', 'S']);
	expect(errors).toEqual([]);
});

test('adverse summary content falls back without stealing outside focus; explicit refit recovers', async ({
	page
}) => {
	const errors = await open(page, 'compact');
	await status(page, 'fit');
	await tile(page, 'a').focus();
	await page
		.getByRole('button', { name: 'Oversize content' })
		.evaluate((el: HTMLElement) => el.click());
	await status(page, 'content-too-large');
	await expect(tiles(page)).toHaveCount(0);
	const fallback = board(page).getByRole('button', { name: 'Open all visible widgets' });
	await expect(fallback).toBeFocused();
	await page.getByRole('button', { name: 'Restore short content' }).click();
	await status(page, 'content-too-large');
	await page.getByRole('button', { name: 'New fit event' }).click();
	await status(page, 'fit');
	await expect(page.getByRole('button', { name: 'New fit event' })).toBeFocused();
	await contained(page);
	await expect(count(page)).toHaveText('0');
	expect(errors).toEqual([]);
});

for (const direction of ['ltr', 'rtl']) {
	test(
		direction +
			': narrow lead, singleton and paired rows remain ordered at 320px with enlarged text',
		async ({ page }) => {
			const errors = await open(
				page,
				'narrow',
				320,
				844,
				'&dir=' + direction + '&mode=' + (direction === 'rtl' ? 'dark' : 'light')
			);
			await status(page, 'fit');
			expect(await ids(page)).toEqual(['a', 'b', 'c', 'd', 'e']);
			await contained(page);
			const lead = (await board(page).locator('[data-board-lead]').boundingBox())!;
			const a = (await tile(page, 'a').boundingBox())!,
				b = (await tile(page, 'b').boundingBox())!,
				c = (await tile(page, 'c').boundingBox())!,
				d = (await tile(page, 'd').boundingBox())!;
			expect(lead.y + lead.height).toBeLessThanOrEqual(a.y);
			expect(a.width).toBeLessThan(b.width);
			expect(a.y).toBeLessThan(b.y);
			expect(c.y).toBeCloseTo(d.y, 0);
			expect(direction === 'rtl' ? c.x > d.x : c.x < d.x).toBe(true);
			await page.addStyleTag({ content: 'html{font-size:200%}' });
			await status(page, 'fit');
			await contained(page);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
			).toBe(true);
			await expectNoAxeViolations(page, 'internal board ' + direction);
			expect(errors).toEqual([]);
		}
	);
}

test('forced colors and reduced system motion preserve immediate, keyboard-operable controls', async ({
	page
}) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	const errors = await open(page, 'priority', 1280, 900, '&motion=system');
	await status(page, 'fit');
	await tile(page, 'c').focus();
	await expect(tile(page, 'c')).toBeFocused();
	const visual = await tile(page, 'c').evaluate((el) => ({
		outline: getComputedStyle(el).outlineStyle,
		animations: el.getAnimations().length
	}));
	expect(visual.outline).not.toBe('none');
	expect(visual.animations).toBe(0);
	await page.keyboard.press('Enter');
	await detail(page, 'widget', ['c']);
	expect(errors).toEqual([]);
});

test('SSR renders the same native tile inventory and hydration does not create extra open intents', async ({
	page,
	request
}) => {
	const response = await request.get('/research/widget-board-core?case=narrow');
	expect(response.ok()).toBe(true);
	const html = await response.text();
	expect(html.match(/data-board-tile="/g)?.length).toBeGreaterThanOrEqual(5);
	const errors = await open(page, 'narrow', 390, 844);
	await status(page, 'fit');
	expect(await ids(page)).toEqual(['a', 'b', 'c', 'd', 'e']);
	await expect(count(page)).toHaveText('0');
	expect(errors).toEqual([]);
});
