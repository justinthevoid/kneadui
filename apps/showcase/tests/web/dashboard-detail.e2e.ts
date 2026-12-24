// A Dashboard tile's detail on /consumer/dashboard, from the built packages: a
// side drawer or a popover where the host allows floating panels, the bottom drawer on a phone, and
// a region under the tile's row where the host forbids them (AD-6).
import { expect, test, type Page } from '@playwright/test';
import {
	chatgptInset,
	expectClearOfInset,
	expectMotion,
	expectNoAxeViolations,
	portalOf,
	settled,
	watchErrors,
	type Running
} from './part-harness';

declare global {
	interface Window {
		kneadDashboardDetail: {
			open(id: string | null): void;
			opened(): string | null;
			drop(id: string): void;
			changes: (string | null)[];
		};
	}
}

let errors: string[] = [];
test.beforeEach(({ page }) => {
	errors = watchErrors(page);
});
test.afterEach(() => {
	expect(errors).toEqual([]);
});

const motions = ['system', 'reduced', 'none'] as const;

async function visit(
	page: Page,
	host: string,
	[width, height]: readonly [number, number],
	query: Record<string, string> = {}
) {
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams({
		host,
		width: String(width),
		height: String(height),
		motion: 'none',
		...query
	});
	await page.goto(`/consumer/dashboard?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const sidebar = [1748, 1014] as const;
const phone = [375, 812] as const;
const claude = [900, 900] as const;

const opener = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const inline = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const opened = (page: Page) => page.evaluate(() => window.kneadDashboardDetail.opened());
const changes = (page: Page) => page.evaluate(() => window.kneadDashboardDetail.changes);
const show = (page: Page, id: string | null) =>
	page.evaluate((id) => window.kneadDashboardDetail.open(id), id);

/** Presses the button from inside the page and reports what then animates on `selector`. */
const watchOpening = (page: Page, name: string, selector: string): Promise<Running> =>
	page.evaluate(
		async ({ name, selector }) => {
			document.querySelector<HTMLElement>(`button[aria-label="${name}"]`)!.click();
			let most = 0;
			let longest = 0;
			const properties = new Set<string>();
			for (let frame = 0; frame < 9; frame++) {
				// First before any frame: a slow browser can take longer over one than the fade lasts.
				await new Promise<unknown>((next) =>
					frame ? requestAnimationFrame(next) : setTimeout(next)
				);
				const running = (document.querySelector(selector)?.getAnimations() ?? []).filter(
					(animation) => animation.playState === 'running'
				);
				most = Math.max(most, running.length);
				for (const { effect } of running) {
					longest = Math.max(longest, Number(effect!.getComputedTiming().duration));
					for (const keyframe of (effect as KeyframeEffect).getKeyframes())
						for (const key of Object.keys(keyframe))
							if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key))
								properties.add(key);
				}
			}
			return { most, longest, properties: [...properties].sort() };
		},
		{ name, selector }
	);

for (const motion of motions) {
	test(`${motion}: a tile opens its side drawer by keyboard and pointer, and gets focus back`, async ({
		page
	}) => {
		await visit(page, 'chatgpt', sidebar, { motion });
		const button = opener(page, 'Revenue by day');
		const drawer = dialog(page, 'Revenue by day');
		await expect(button).toHaveAttribute('aria-haspopup', 'dialog');
		await expect(button).toHaveAttribute('aria-expanded', 'false');

		await button.focus();
		await page.keyboard.press('Enter');
		await expect(drawer).toHaveAttribute('data-side', 'right');
		await expect(drawer.getByRole('rowheader', { name: 'Sunday' })).toBeVisible();
		await expect(drawer.getByRole('button', { name: 'Close' })).toBeFocused();
		await expectClearOfInset(page, drawer);
		await page.keyboard.press('Escape');
		await expect(drawer).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await expect(drawer).toBeVisible();
		await settled(drawer.locator('[data-part="surface"]'));
		await drawer.getByRole('button', { name: 'Close' }).click();
		await expect(drawer).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await expect(drawer).toBeVisible();
		// The scrim, over the header.
		await page.mouse.click(8, 8);
		await expect(drawer).toHaveCount(0);
		await expect(button).toBeFocused();
		expect(await changes(page)).toEqual(['revenue', null, 'revenue', null, 'revenue', null]);

		expectMotion(
			motion,
			await watchOpening(page, 'Revenue by day', '[data-knead="drawer"] [data-part="surface"]')
		);
	});

	test(`${motion}: a short detail opens in a popover beside its button`, async ({ page }) => {
		await visit(page, 'chatgpt', sidebar, { motion });
		const button = opener(page, 'How orders arrived');
		const popover = dialog(page, 'How orders arrived');
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(popover).toContainText('902 came from the web shop');
		await expect(popover.getByRole('button', { name: 'Close' })).toBeFocused();
		await expect(portalOf(page).locator('[data-part="scrim"]')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(popover).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await expect(popover).toBeVisible();
		await settled(popover);
		await popover.getByRole('button', { name: 'Close' }).click();
		await expect(popover).toHaveCount(0);
		await expect(button).toBeFocused();
		expect(await changes(page)).toEqual(['orders', null, 'orders', null]);
		expectMotion(
			motion,
			await watchOpening(page, 'How orders arrived', '[data-knead="portal"] [role="dialog"]')
		);
	});

	test(`${motion}: at 375x812 every detail is the bottom drawer`, async ({ page }) => {
		await visit(page, 'chatgpt', phone, { motion });
		for (const [name, key] of [
			['Revenue by day', 'Enter'],
			['How orders arrived', 'Space'],
			['About these roasts', 'Enter']
		]) {
			const button = opener(page, name);
			const drawer = dialog(page, name);
			await button.focus();
			await page.keyboard.press(key);
			await expect(drawer).toHaveAttribute('data-knead', 'drawer');
			await expect(drawer).toHaveAttribute('data-side', 'bottom');
			await expectClearOfInset(page, drawer, chatgptInset);
			const box = (await drawer.boundingBox())!;
			expect([box.x, box.width]).toEqual([0, 375]);
			await page.keyboard.press('Escape');
			await expect(drawer).toHaveCount(0);
			await expect(button).toBeFocused();

			await button.click();
			await expect(drawer).toBeVisible();
			await settled(drawer.locator('[data-part="surface"]'));
			await drawer.getByRole('button', { name: 'Close' }).click();
			await expect(drawer).toHaveCount(0);
			await expect(button).toBeFocused();
		}
	});

	test(`${motion}: under the Claude stub the detail opens in place, under the tile's row`, async ({
		page
	}) => {
		await visit(page, 'claude-fullscreen', claude, { motion });
		for (const name of ['Revenue by day', 'How orders arrived', 'About these roasts']) {
			const button = opener(page, name);
			const region = inline(page, name);
			await expect(button).not.toHaveAttribute('aria-haspopup');
			await button.focus();
			await page.keyboard.press('Enter');
			await expect(region).toBeFocused();
			await expect(region).toHaveAttribute('data-placement', 'inline');
			await expect(button).toHaveAttribute('aria-expanded', 'true');
			const controlled = await button.getAttribute('aria-controls');
			await expect(page.locator(`[id="${controlled}"]`)).toContainText(name);
			await page.keyboard.press('Escape');
			await expect(region).toHaveCount(0);
			await expect(button).toBeFocused();

			// By pointer the same button opens and closes it, and so does the close button.
			await button.click();
			await expect(region).toBeVisible();
			await button.click();
			await expect(region).toHaveCount(0);
			await button.click();
			await region.getByRole('button', { name: 'Close' }).click();
			await expect(region).toHaveCount(0);
			await expect(button).toBeFocused();
		}
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(portalOf(page).locator('*')).toHaveCount(0);
	});
}

test('in place, the detail takes the row below, the tiles keep their places and it scrolls into view', async ({
	page
}) => {
	await visit(page, 'claude-fullscreen', claude);
	const place = (id: string) =>
		page.locator(`[data-tile="${id}"]`).evaluate((tile: HTMLElement) => {
			const { x, width } = tile.getBoundingClientRect();
			return [x, width, tile.offsetTop];
		});
	const ids = ['revenue', 'orders', 'subscribers'];
	const before = await Promise.all(ids.map(place));
	await opener(page, 'Revenue by day').click();
	const region = inline(page, 'Revenue by day');
	await expect(region).toBeVisible();
	const after = await Promise.all(ids.map(place));
	// Orders stays beside Revenue; Subscribers keeps its column, further down.
	expect(after.map(([x, width]) => [x, width])).toEqual(before.map(([x, width]) => [x, width]));
	expect(after[1][2]).toBe(after[0][2]);
	const tiles = (await page.locator('[data-part="tiles"]').boundingBox())!;
	const box = (await region.boundingBox())!;
	expect(Math.abs(box.width - tiles.width)).toBeLessThanOrEqual(1);
	const orders = (await page.locator('[data-tile="orders"]').boundingBox())!;
	expect(box.y).toBeGreaterThanOrEqual(orders.y + orders.height);

	// The last tile's detail opens below the fold, so the page moves to it, clear of the inset.
	await page.evaluate(() => scrollTo(0, 0));
	await page.evaluate(() => window.kneadDashboardDetail.open('recent'));
	const last = inline(page, 'The order that needs an address');
	await expect(last).toBeFocused();
	await expect(region).toHaveCount(0);
	await expect
		.poll(async () => {
			const box = (await last.boundingBox())!;
			return box.y >= 0 && box.y + box.height <= claude[1] - chatgptInset;
		})
		.toBe(true);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		)
	).toBe(false);
});

for (const [host, size] of [
	['chatgpt', sidebar],
	['claude-fullscreen', claude]
] as const) {
	test(`${host}: new data leaves the open detail, its focus and its state alone`, async ({
		page
	}) => {
		await visit(page, host, size, { loading: 'on' });
		await opener(page, 'Revenue by day').click();
		const heading = page.getByRole('heading', { name: 'Revenue by day' });
		await expect(heading).toBeVisible();
		await heading.evaluate((element) => element.setAttribute('data-kept', ''));
		const close = page.getByRole('button', { name: 'Close' });
		await close.focus();
		await page.evaluate(() => window.kneadDashboard.loaded());
		await page.evaluate(() => window.kneadDashboard.sell());
		await expect(page.locator('[data-late]')).toHaveText('A late order added $990.');
		await expect(heading).toHaveAttribute('data-kept');
		await expect(close).toBeFocused();
		// Another tile going leaves it alone too.
		await page.evaluate(() => window.kneadDashboardDetail.drop('refunds'));
		await expect(page.locator('[data-tile]')).toHaveCount(5);
		await expect(heading).toHaveAttribute('data-kept');
		await expect(close).toBeFocused();
		expect(await opened(page)).toBe('revenue');
	});

	test(`${host}: the app opens, switches and closes the detail, one at a time`, async ({
		page
	}) => {
		await visit(page, host, size, { open: 'recent' });
		const panel = (name: string) => (host === 'chatgpt' ? dialog(page, name) : inline(page, name));
		await expect(panel('The order that needs an address')).toBeVisible();
		await show(page, 'revenue');
		await expect(panel('Revenue by day')).toBeVisible();
		await expect(panel('The order that needs an address')).toHaveCount(0);
		await expect
			.poll(() =>
				panel('Revenue by day').evaluate((element) => element.contains(document.activeElement))
			)
			.toBe(true);
		// Into and out of a popover, where there is one.
		await show(page, 'orders');
		await expect(panel('How orders arrived')).toBeVisible();
		await expect(panel('Revenue by day')).toHaveCount(0);
		await show(page, 'roasts');
		await expect(panel('About these roasts')).toBeVisible();
		await expect(panel('How orders arrived')).toHaveCount(0);
		await show(page, null);
		await expect(panel('About these roasts')).toHaveCount(0);
		// Focus returns to the tile, although the app opened it.
		await expect(opener(page, 'About these roasts')).toBeFocused();
		// The app's own changes aren't reported back to it.
		expect(await changes(page)).toEqual([]);
		// An unknown id shows nothing and is left for its data to arrive.
		await show(page, 'nothing');
		expect(await opened(page)).toBe('nothing');
		await expect(page.locator('[data-knead="drawer"]')).toHaveCount(0);
	});

	test(`${host}: a tile that goes while open closes cleanly`, async ({ page }) => {
		await visit(page, host, size);
		for (const [id, name] of [
			['orders', 'How orders arrived'],
			['revenue', 'Revenue by day']
		]) {
			await opener(page, name).click();
			await expect(page.getByRole('heading', { name })).toBeVisible();
			await page.evaluate((id) => window.kneadDashboardDetail.drop(id), id);
			await expect(page.getByRole('heading', { name })).toHaveCount(0);
			expect(await opened(page)).toBeNull();
			await expect(page.locator('[data-knead="dashboard"]')).toBeFocused();
			await expect(page.locator('[data-part="scrim"]')).toHaveCount(0);
		}
		expect(await changes(page)).toEqual(['orders', null, 'revenue', null]);
		// Nothing is left locked or covered: the rest still opens.
		await opener(page, 'About these roasts').click();
		await expect(page.getByRole('heading', { name: 'About these roasts' })).toBeVisible();
	});
}

test('a popover hands over to another tile in one press', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar);
	await opener(page, 'How orders arrived').click();
	await expect(dialog(page, 'How orders arrived')).toBeVisible();
	await opener(page, 'About these roasts').click();
	await expect(dialog(page, 'About these roasts')).toBeVisible();
	await expect(dialog(page, 'How orders arrived')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(opener(page, 'About these roasts')).toBeFocused();
	expect(await opened(page)).toBeNull();
});

test('turning a phone keeps an open detail as it is', async ({ page }) => {
	// No reported width, so the port measures the window as it turns.
	await visit(page, 'telegram', phone, { width: '', height: '' });
	await opener(page, 'How orders arrived').click();
	const drawer = dialog(page, 'How orders arrived');
	await expect(drawer).toHaveAttribute('data-side', 'bottom');
	await drawer.getByRole('heading').evaluate((element) => element.setAttribute('data-kept', ''));
	await page.setViewportSize({ width: 812, height: 375 });
	await expect(drawer).toHaveAttribute('data-side', 'right');
	await expect(drawer.getByRole('heading')).toHaveAttribute('data-kept');
	await page.keyboard.press('Escape');
	await expect(drawer).toHaveCount(0);
	await expect(opener(page, 'How orders arrived')).toBeFocused();
});

test('the buttons take 44px and never cover a tile’s words, down to 320px', async ({ page }) => {
	for (const size of [sidebar, claude, [390, 844], [360, 740], [320, 700]] as const) {
		await visit(page, 'chatgpt', size);
		const found = await page.locator('[data-part="opener"]').evaluateAll((all) =>
			all.map((element) => {
				const button = element.querySelector('button')!.getBoundingClientRect();
				const icon = element.querySelector('svg')!.getBoundingClientRect();
				const tile = element.closest('[data-tile]')!;
				const covered = [...tile.querySelectorAll('*')].filter((other) => {
					if (element.contains(other) || !other.childNodes.length) return false;
					return [...other.childNodes].some((node) => {
						if (node.nodeType !== Node.TEXT_NODE || !node.textContent!.trim()) return false;
						const range = document.createRange();
						range.selectNodeContents(node);
						return [...range.getClientRects()].some(
							(box) =>
								box.right > icon.left &&
								box.left < icon.right &&
								box.bottom > icon.top &&
								box.top < icon.bottom
						);
					});
				}).length;
				return { target: Math.min(button.width, button.height) >= 44, covered };
			})
		);
		expect(found, String(size)).toEqual(Array(4).fill({ target: true, covered: 0 }));
	}
});

test('axe finds nothing in an open detail, light and dark', async ({ page }) => {
	for (const mode of ['light', 'dark'])
		for (const [host, size, id] of [
			['chatgpt', sidebar, 'revenue'],
			['chatgpt', sidebar, 'orders'],
			['chatgpt', phone, 'recent'],
			['claude-fullscreen', claude, 'revenue']
		] as const) {
			await visit(page, host, size, { mode, open: id });
			await expect(page.locator('[data-part="title"]')).toBeVisible();
			await expectNoAxeViolations(page, `detail ${mode} ${host} ${id}`);
		}
});
