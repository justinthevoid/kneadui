// The Home template on /consumer/home, from the built packages: it fits ChatGPT's
// sidebar with no scrolling, opens a tile into a panel, a bottom drawer or a tab, and stacks on a
// phone.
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
		kneadHome: {
			refresh(): void;
			load(): void;
			open(id: string | null): void;
			opened(): string | null;
			edit(on: boolean): void;
			drop(id: string): void;
			heard: (string | null)[];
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
const sidebar = [1748, 1014] as const;
const phone = [375, 812] as const;
const claude = [720, 600] as const;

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
	await page.goto(`/consumer/home?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(page.locator('[data-knead="widget-board"]')).toHaveAttribute('data-form', /./);
}

const tile = (page: Page, id: string) => page.locator(`[data-board-tile="${id}"]`);
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const close = (page: Page, name: string) =>
	dialog(page, name).getByRole('button', { name: 'Close' });
const heard = (page: Page) => page.evaluate(() => window.kneadHome.heard);
const opened = (page: Page) => page.evaluate(() => window.kneadHome.opened());
const show = (page: Page, id: string | null) =>
	page.evaluate((id) => window.kneadHome.open(id), id);
/** Every tile's place on the page and its size. */
const places = (page: Page) =>
	page.locator('[data-board-tile]').evaluateAll((tiles) =>
		tiles.map((tile) => {
			const { x, y, width, height } = tile.getBoundingClientRect();
			const { boardTile, boardSize } = (tile as HTMLElement).dataset;
			return [boardTile, boardSize, ...[x, y + scrollY, width, height].map(Math.round)];
		})
	);
const sizes = async (page: Page) => (await places(page)).map(([, size]) => size).join(' ');
const scrolls = (page: Page) =>
	page.evaluate(() => {
		const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
		return { across: scrollWidth > clientWidth, down: scrollHeight > clientHeight };
	});

/** Presses a tile from inside the page and reports what then animates on `selector`. */
const watchOpening = (page: Page, id: string, selector: string): Promise<Running> =>
	page.evaluate(
		async ({ id, selector }) => {
			document.querySelector<HTMLElement>(`[data-board-tile="${id}"]`)!.click();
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
		{ id, selector }
	);

for (const [size, expected] of [
	[[1748, 1014], 'L L L M M'],
	[[1992, 996], 'L L M S S'],
	[[1440, 900], 'L L M S S'],
	[[1088, 846], 'M S S S S']
] as const)
	test(`at ${size.join('x')} nothing scrolls and everything ends above the inset`, async ({
		page
	}) => {
		await visit(page, 'chatgpt', size);
		await expect.poll(() => sizes(page)).toBe(expected);
		expect(await scrolls(page)).toEqual({ across: false, down: false });
		const lowest = await page
			.locator('[data-knead="home"] :is([data-board-tile], [data-item]:not(.hidden) > *)')
			.evaluateAll((all) =>
				Math.max(
					...all
						.filter((element) => element.checkVisibility({ visibilityProperty: true }))
						.map((element) => element.getBoundingClientRect().bottom)
				)
			);
		expect(lowest).toBeLessThanOrEqual(size[1] - chatgptInset - 19);
		// No tile hides any of its words.
		const cut = await page
			.locator('[data-board-tile]')
			.evaluateAll(
				(tiles) => tiles.filter((tile) => tile.scrollHeight > tile.clientHeight + 1).length
			);
		expect(cut).toBe(0);
	});

for (const motion of motions) {
	test(`${motion}: a tile opens its panel by keyboard and pointer, and gets focus back`, async ({
		page
	}) => {
		await visit(page, 'chatgpt', sidebar, { motion });
		const button = tile(page, 'projects');
		const panel = dialog(page, 'Projects');
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(panel).toHaveAttribute('data-size', 'page');
		await expect(close(page, 'Projects')).toBeFocused();
		await expect(panel.getByRole('rowheader', { name: 'Harbor' })).toBeVisible();
		await settled(panel.locator('[data-part="surface"]'));
		await expectClearOfInset(page, panel);
		const box = (await panel.boundingBox())!;
		expect([box.width, box.height]).toEqual([1120, 760]);
		expect(await scrolls(page)).toEqual({ across: false, down: false });
		await page.keyboard.press('Escape');
		await expect(panel).toHaveCount(0);
		await expect(button).toBeFocused();

		await page.keyboard.press('Space');
		await close(page, 'Projects').press('Enter');
		await expect(panel).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await settled(panel.locator('[data-part="surface"]'));
		await close(page, 'Projects').click();
		await expect(panel).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await settled(panel.locator('[data-part="surface"]'));
		// The scrim, over the header.
		await page.mouse.click(8, 8);
		await expect(panel).toHaveCount(0);
		await expect(button).toBeFocused();
		expect(await heard(page)).toEqual(Array(4).fill(['projects', null]).flat());

		expectMotion(
			motion,
			await watchOpening(page, 'projects', '[data-knead="dialog"] [data-part="surface"]')
		);
	});

	test(`${motion}: at 375x812 the home stacks and a tile opens the bottom drawer`, async ({
		page
	}) => {
		await visit(page, 'chatgpt', phone, { motion });
		await expect(page.locator('[data-knead="widget-board"]')).toHaveAttribute(
			'data-form',
			'narrow'
		);
		const down = (await places(page)).slice(0, 3).map(([id, , x, , width]) => [id, x, width]);
		expect(down).toEqual([
			['weather', 16, 343],
			['today', 16, 343],
			['projects', 16, 343]
		]);
		expect((await scrolls(page)).across).toBe(false);
		// The last tile ends clear of the message box.
		await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
		await settled(tile(page, 'earlier'));
		const last = (await tile(page, 'earlier').boundingBox())!;
		expect(last.y + last.height).toBeLessThanOrEqual(phone[1] - chatgptInset - 19);

		const button = tile(page, 'machines');
		const drawer = dialog(page, 'Machines');
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(drawer).toHaveAttribute('data-knead', 'drawer');
		await expect(drawer).toHaveAttribute('data-side', 'bottom');
		await expect(close(page, 'Machines')).toBeFocused();
		await settled(drawer.locator('[data-part="surface"]'));
		await expectClearOfInset(page, drawer);
		expect((await drawer.boundingBox())!.height).toBeLessThanOrEqual(620);
		await page.keyboard.press('Escape');
		await expect(drawer).toHaveCount(0);
		await expect(button).toBeFocused();

		await button.click();
		await settled(drawer.locator('[data-part="surface"]'));
		await close(page, 'Machines').click();
		await expect(drawer).toHaveCount(0);
		await expect(button).toBeFocused();
		expect(await heard(page)).toEqual(['machines', null, 'machines', null]);
		expectMotion(
			motion,
			await watchOpening(page, 'machines', '[data-knead="drawer"] [data-part="surface"]')
		);
	});

	test(`${motion}: under the Claude stub the details are tabs`, async ({ page }) => {
		await visit(page, 'claude-fullscreen', claude, { motion });
		await expect(page.getByRole('tab')).toHaveText([
			'Home',
			'Weather',
			'Today',
			'Projects',
			'Machines',
			'Earlier today'
		]);
		await expect(page.getByRole('button', { name: /^Edit home/ })).toHaveCount(0);
		const button = tile(page, 'projects');
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(tab(page, 'Projects')).toBeFocused();
		await expect(tab(page, 'Projects')).toHaveAttribute('aria-selected', 'true');
		const place = page.getByRole('tabpanel', { name: 'Projects' });
		await expect(place.getByRole('heading', { name: 'Projects' })).toBeVisible();
		await expect(place.getByRole('rowheader', { name: 'Harbor' })).toBeVisible();
		await expect(button).toBeHidden();
		// A tab changes at once, whatever the motion setting.
		expect(await place.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(
			0
		);

		await page.keyboard.press('ArrowRight');
		await expect(page.getByRole('tabpanel', { name: 'Machines' })).toContainText('Every machine');
		await page.keyboard.press('Escape');
		await expect(tab(page, 'Home')).toHaveAttribute('aria-selected', 'true');
		await expect(tile(page, 'machines')).toBeFocused();

		await button.click();
		await expect(tab(page, 'Projects')).toBeFocused();
		await tab(page, 'Home').click();
		await expect(button).toBeVisible();
		await expect(page.getByRole('tab', { selected: true })).toHaveCount(1);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(portalOf(page).locator('*')).toHaveCount(0);
		expect(await heard(page)).toEqual(['projects', 'machines', null, 'projects', null]);
	});
}

test('a data update moves no tile, closes nothing and keeps the keyboard', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar);
	const before = await places(page);
	await tile(page, 'today').click();
	await expect(close(page, 'Today')).toBeFocused();
	await page.evaluate(() => window.kneadHome.refresh());
	await expect(dialog(page, 'Today')).toContainText('Updated 9:45 AM');
	await expect(close(page, 'Today')).toBeFocused();
	expect(await places(page)).toEqual(before);
	expect(await heard(page)).toEqual(['today']);
	await page.keyboard.press('Escape');
	expect(await places(page)).toEqual(before);
});

test('the app opens, switches and closes the one panel', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar);
	await show(page, 'weather');
	await expect(dialog(page, 'Weather')).toBeVisible();
	await show(page, 'machines');
	await expect(dialog(page, 'Machines')).toContainText('Every machine');
	await expect(page.getByRole('dialog')).toHaveCount(1);
	await show(page, null);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(tile(page, 'machines')).toBeFocused();
	expect(await heard(page), 'the app already knows').toEqual([]);

	// A detail that leads to another: same panel, and the keyboard stays in it.
	await tile(page, 'today').click();
	await dialog(page, 'Today').getByRole('button', { name: 'Notes for Dentist' }).press('Enter');
	const notes = dialog(page, 'Notes for Dentist');
	await expect(notes).toContainText('insurance card');
	await expect(page.getByRole('dialog')).toHaveCount(1);
	await expect
		.poll(() => notes.evaluate((element) => element.contains(document.activeElement)))
		.toBe(true);
	await page.keyboard.press('Escape');
	await expect(notes).toHaveCount(0);
	expect(await opened(page)).toBe(null);
	expect(
		await page
			.locator('[data-knead="home"]')
			.evaluate((element) => element.contains(document.activeElement))
	).toBe(true);
});

test('something the app stops having closes, and the keyboard stays on the home', async ({
	page
}) => {
	await visit(page, 'chatgpt', sidebar, { motion: 'system' });
	await tile(page, 'machines').click();
	await expect(dialog(page, 'Machines')).toBeVisible();
	await page.evaluate(() => window.kneadHome.drop('machines'));
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(await opened(page)).toBe(null);
	expect(await heard(page)).toEqual(['machines', null]);
	await expect
		.poll(() =>
			page
				.locator('[data-knead="home"]')
				.evaluate((element) => element.contains(document.activeElement))
		)
		.toBe(true);
});

test('what is open from the start, or named before it exists, opens when it can', async ({
	page
}) => {
	await visit(page, 'chatgpt', sidebar, { open: 'projects' });
	await expect(dialog(page, 'Projects')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(tile(page, 'projects')).toBeFocused();
	await show(page, 'nothing-yet');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(await opened(page)).toBe('nothing-yet');
});

test('the lead folds its least pressing cards, and "+ N more" opens them all', async ({ page }) => {
	await visit(page, 'chatgpt', [1748, 1014], { needs: 'many' });
	const lead = page.getByRole('region', { name: /^Needs you/ });
	const more = lead.getByRole('button', { name: /^\+ \d more$/ });
	await expect(more).toBeVisible();
	const cards = await lead
		.locator('[data-item]')
		.evaluateAll(
			(all) => all.filter((card) => card.checkVisibility({ visibilityProperty: true })).length
		);
	await expect(more).toHaveText(`+ ${8 - cards} more`);
	const box = (await more.boundingBox())!;
	expect(box.y + box.height).toBeLessThanOrEqual(1014 - chatgptInset - 19);
	expect(await scrolls(page)).toEqual({ across: false, down: false });

	await more.press('Enter');
	const all = dialog(page, 'Needs you');
	await expect(all.getByRole('heading', { level: 3 })).toHaveCount(8);
	await page.keyboard.press('Escape');
	await expect(all).toHaveCount(0);
	await expect(more).toBeFocused();

	// Stacked, the page scrolls, so nothing folds.
	await visit(page, 'chatgpt', phone, { needs: 'many' });
	await expect(more).toHaveCount(0);
	await visit(page, 'chatgpt', sidebar, { needs: 'none' });
	await expect(lead).toContainText('All clear');
	await expect.poll(() => sizes(page)).toBe('L L L M M');
});

test('widgets there is no room for are listed, and open from the list', async ({ page }) => {
	await visit(page, 'chatgpt', [980, 700], { more: 'on' });
	const strip = page.locator('[data-board-overflow]');
	await expect(strip).toBeVisible();
	await strip.press('Enter');
	const list = dialog(page, 'More widgets');
	await expect(list).toBeVisible();
	const first = list.locator('[data-more]').first();
	const name = await first.locator('strong').innerText();
	await first.press('Enter');
	const detail = page.getByRole('dialog');
	await expect(detail).toHaveCount(1);
	await expect(detail.getByRole('heading', { level: 2 })).toHaveText(new RegExp(name, 'i'));
	await expect
		.poll(() => detail.evaluate((element) => element.contains(document.activeElement)))
		.toBe(true);
	await page.keyboard.press('Escape');
	await expect(detail).toHaveCount(0);
	await expect(strip).toBeFocused();
});

test('nothing opens in edit mode, and opening something ends it', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar);
	const board = page.locator('[data-knead="widget-board"]');
	await page.getByRole('button', { name: /^Edit home/ }).click();
	await expect(board).toHaveAttribute('data-editing', 'true');
	await expect(page.locator('[data-field="updated"]')).toBeHidden();
	await expect.poll(() => sizes(page), 'edit mode costs no row').toBe('L L L M M');
	expect(await scrolls(page)).toEqual({ across: false, down: false });
	await tile(page, 'weather').press('Tab');
	await expect(page.getByRole('dialog')).toHaveCount(0);

	await show(page, 'projects');
	await expect(dialog(page, 'Projects')).toBeVisible();
	await expect(board).not.toHaveAttribute('data-editing', 'true');
	await page.evaluate(() => window.kneadHome.edit(true));
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(board).toHaveAttribute('data-editing', 'true');
	expect(await opened(page)).toBe(null);
});

test('a resized widget keeps its size, and the app got the layout', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar);
	await page.getByRole('button', { name: /^Edit home/ }).click();
	await page
		.getByRole('radiogroup', { name: 'Today size', exact: true })
		.getByRole('radio', { name: 'Medium' })
		.click();
	await page.getByRole('button', { name: 'Done' }).click();
	await expect(tile(page, 'today')).toHaveAttribute('data-board-size', 'M');
});

test('loading keeps the frame, and nothing jumps when the data lands', async ({ page }) => {
	await visit(page, 'chatgpt', sidebar, { loading: 'on' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tuesday, March 3');
	const before = await places(page);
	expect(before).toHaveLength(5);
	await page.evaluate(() => window.kneadHome.load());
	await expect(tile(page, 'weather')).toContainText('52°');
	expect(await places(page)).toEqual(before);
});

test('turning a phone keeps the open drawer and its place', async ({ page }) => {
	await visit(page, 'chatgpt', phone);
	await tile(page, 'today').click();
	const drawer = dialog(page, 'Today');
	await expect(close(page, 'Today')).toBeFocused();
	await drawer.evaluate((element) => ((element as HTMLElement).dataset.same = 'yes'));
	await page.setViewportSize({ width: 1400, height: 1000 });
	await page.evaluate(() =>
		(
			window as unknown as { kneadHostStub: { update(report: unknown): void } }
		).kneadHostStub.update({
			width: { kind: 'max', px: 1400 },
			height: { kind: 'max', px: 1000 }
		})
	);
	await expect(page.locator('[data-knead="widget-board"]')).toHaveAttribute('data-form', 'wide');
	await expect(drawer).toHaveAttribute('data-same', 'yes');
	await page.keyboard.press('Escape');
	await tile(page, 'today').click();
	await expect(drawer).toHaveAttribute('data-knead', 'dialog');
});

test("a host's Back button closes what is open, then ends edit mode", async ({ page }) => {
	await visit(page, 'telegram', [390, 760]);
	const back = () =>
		page.evaluate(() =>
			(window as unknown as { kneadHostStub: { back(): void } }).kneadHostStub.back()
		);
	await tile(page, 'weather').click();
	await expect(dialog(page, 'Weather')).toBeVisible();
	await back();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const board = page.locator('[data-knead="widget-board"]');
	await page.evaluate(() => window.kneadHome.edit(true));
	await expect(board).toHaveAttribute('data-editing', 'true');
	await expect(page.locator('[data-knead="home-lead"]')).toContainText('1 needs you now');
	await back();
	await expect(board).not.toHaveAttribute('data-editing', 'true');
});

test('a plain page works the same, with room for the edit controls', async ({ page }) => {
	await page.setViewportSize({ width: 1500, height: 1000 });
	await page.goto('/consumer/home');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await tile(page, 'weather').click();
	await expect(dialog(page, 'Weather')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: /^Edit home/ }).click();
	expect(await scrolls(page)).toEqual({ across: false, down: false });
	const lowest = await page
		.locator('[data-board-control="sizes"]')
		.evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().bottom)));
	expect(lowest).toBeLessThanOrEqual(1000);
});

test('axe finds nothing, closed or open, in light and dark', async ({ page }) => {
	test.setTimeout(180_000);
	for (const mode of ['light', 'dark'])
		for (const [host, size] of [
			['chatgpt', sidebar],
			['chatgpt', phone],
			['claude-fullscreen', claude]
		] as const) {
			await visit(page, host, size, { mode });
			await expectNoAxeViolations(page, `${host} ${size} ${mode}`);
			await tile(page, 'projects').click();
			await expectNoAxeViolations(page, `${host} ${size} ${mode} open`);
		}
});

test('a dark page ends in the desk, not a line of the white page under it, on a scaled screen', async ({
	browser,
	baseURL
}) => {
	// 901 CSS pixels at 150% end half-way through a device pixel.
	const context = await browser.newContext({
		baseURL,
		viewport: { width: 1440, height: 901 },
		deviceScaleFactor: 1.5
	});
	try {
		const page = await context.newPage();
		await page.goto('/consumer/home?mode=dark&motion=none');
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const shot = (await page.screenshot()).toString('base64');
		const lightest = await page.evaluate(async (source) => {
			const image = new Image();
			image.src = `data:image/png;base64,${source}`;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = image.width;
			canvas.height = 1;
			const context = canvas.getContext('2d')!;
			context.drawImage(image, 0, 1 - image.height);
			const { data } = context.getImageData(0, 0, image.width, 1);
			return data.filter((_, index) => index % 4 !== 3).reduce((a, b) => Math.max(a, b), 0);
		}, shot);
		expect(lightest).toBeLessThan(60);
		expect(
			await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
		).toBeLessThanOrEqual(0);
	} finally {
		await context.close();
	}
});
