// The public WidgetBoard on its consumer page. ChatGPT's PC and Mac sizes are the recorded ones;
// the others are design sizes run under the same 112px inset.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
	chatgptInset,
	expectClearOfInset,
	expectNoAxeViolations,
	settled,
	watchErrors
} from './part-harness';

declare global {
	interface Window {
		kneadBoard: { press(id: string): void; loaded(): void; shrinkWeather(): void };
	}
}

const evidence = path.resolve(import.meta.dirname, '../../test-results/widget-board');
const root = (page: Page) => page.locator('[data-knead="widget-board"]');
const tiles = (page: Page) => root(page).locator('[data-board-tile]');
const tile = (page: Page, id: string) => root(page).locator(`[data-board-tile="${id}"]`);
const shown = (page: Page) =>
	tiles(page).evaluateAll((nodes) =>
		nodes.map((node) => `${node.dataset.boardTile} ${node.dataset.boardSize}`)
	);

async function open(
	page: Page,
	width: number,
	height: number,
	query: Record<string, string | number> = {}
) {
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams(
		Object.entries({ motion: 'none', ...query }).map(([key, value]) => [key, String(value)])
	);
	await page.goto(`/consumer/widget-board?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(root(page).locator('[data-board-status]')).toHaveAttribute(
		'data-board-status',
		'fit'
	);
}
/** Opens in the ChatGPT stub at a size it reports, with a frame of exactly that size. */
const chatgpt = (page: Page, width: number, height: number, query = {}) =>
	open(page, width, height, { host: 'chatgpt', width, height, ...query });

/** Changes what the host reports, and the frame with it. */
async function resize(page: Page, width: number, height: number) {
	await page.setViewportSize({ width, height });
	await page.evaluate(
		([w, h]) =>
			(
				window as unknown as { kneadHostStub: { update(patch: object): void } }
			).kneadHostStub.update({
				width: { kind: 'max', px: w },
				height: { kind: 'max', px: h }
			}),
		[width, height]
	);
}

/** Page overflow, tiles outside the board, overlaps, and content a tile cuts off or scrolls. */
const faults = (page: Page) =>
	root(page).evaluate((element) => {
		const box = element.getBoundingClientRect();
		const items = [...element.querySelectorAll<HTMLElement>('[data-board-item]')];
		const boxes = items.map((item) => item.getBoundingClientRect());
		const html = document.documentElement;
		return {
			pageScrolls: html.scrollHeight > html.clientHeight,
			pageScrollsSideways: html.scrollWidth > html.clientWidth,
			outside: boxes.filter(
				(b) =>
					b.left < box.left - 1 ||
					b.right > box.right + 1 ||
					b.top < box.top - 1 ||
					b.bottom > box.bottom + 1
			).length,
			overlaps: boxes.filter((a, index) =>
				boxes
					.slice(index + 1)
					.some(
						(b) =>
							a.left < b.right - 1 &&
							b.left < a.right - 1 &&
							a.top < b.bottom - 1 &&
							b.top < a.bottom - 1
					)
			).length,
			cut: [...element.querySelectorAll<HTMLElement>('[data-board-tile] .tile-content')]
				.filter(
					(content) =>
						content.scrollHeight > content.clientHeight + 1 ||
						content.scrollWidth > content.clientWidth + 1
				)
				.map((content) => content.textContent?.trim().slice(0, 20))
		};
	});
const noFaults = {
	pageScrolls: false,
	pageScrollsSideways: false,
	outside: 0,
	overlaps: 0,
	cut: []
};

/** The share of the widget area (right of the lead) the tiles and their gaps cover. */
const holes = (page: Page) =>
	root(page).evaluate((element) => {
		const lead = element.querySelector('[data-board-lead]')?.getBoundingClientRect();
		const box = element.getBoundingClientRect();
		const left = lead ? lead.right + 24 : box.left;
		const area = (box.right - left + 24) * (box.height + 20);
		const covered = [...element.querySelectorAll('[data-board-tile]')]
			.map((node) => node.getBoundingClientRect())
			.reduce((sum, b) => sum + (b.width + 24) * (b.height + 20), 0);
		return Math.abs(1 - covered / area);
	});

/** Three rows of twelve columns. */
const threeRows = ['weather L', 'projects L', 'today M', 'machines S', 'earlier S'];
/** The space the page keeps free under the board. */
const bottomSpace = 20;

// The first three are recorded; the last two are design sizes.
const sizes = [
	{
		name: 'chatgpt',
		width: 1748,
		height: 1014,
		grid: ['12', '4'],
		shown: ['weather L', 'projects L', 'today L', 'machines M', 'earlier M']
	},
	{ name: 'chatgpt', width: 1992, height: 996, grid: ['12', '3'], shown: threeRows },
	{ name: 'mac', width: 1654, height: 940, grid: ['12', '3'], shown: threeRows },
	{ name: 'desktop', width: 1440, height: 900, grid: ['12', '3'], shown: threeRows },
	{
		name: 'narrower',
		width: 1088,
		height: 846,
		grid: ['8', '3'],
		shown: ['weather M', 'projects S', 'today S', 'machines S', 'earlier S']
	}
];

for (const size of sizes) {
	test(`${size.name} ${size.width}x${size.height}: fills the container with no page scroll and stays clear of the inset`, async ({
		page
	}) => {
		const errors = watchErrors(page);
		await chatgpt(page, size.width, size.height);
		await expect(root(page)).toHaveAttribute('data-columns', size.grid[0]);
		await expect(root(page)).toHaveAttribute('data-rows', size.grid[1]);
		mkdirSync(evidence, { recursive: true });
		await page.screenshot({
			path: path.join(evidence, `${size.name}-${size.width}x${size.height}.png`)
		});
		expect(await shown(page)).toEqual(size.shown);
		expect(await faults(page)).toEqual(noFaults);
		await expectClearOfInset(page, root(page));
		// It fills what it may: the board ends exactly at the inset, taken off once.
		const box = (await root(page).boundingBox())!;
		const bottom = page.viewportSize()!.height - box.y - box.height;
		expect(Math.abs(bottom - chatgptInset - bottomSpace)).toBeLessThan(2);
		const lead = (await root(page).locator('[data-board-lead]').boundingBox())!;
		expect(lead.height).toBeCloseTo(box.height, 0);
		expect(errors).toEqual([]);
	});
}

test("four rows pack EXPERIENCE.md's default with no holes, and three rows have none either", async ({
	page
}) => {
	await chatgpt(page, 1748, 1014);
	expect(await holes(page)).toBeLessThan(0.01);
	await resize(page, 2560, 1440);
	await expect(root(page)).toHaveAttribute('data-rows', '4');
	await expect.poll(() => holes(page)).toBeLessThan(0.01);
	expect(await faults(page)).toEqual(noFaults);
	await page.screenshot({ path: path.join(evidence, 'drawn-2560x1440.png') });
	await resize(page, 1992, 996);
	await expect(tile(page, 'today')).toHaveAttribute('data-board-size', 'M');
	expect(await holes(page)).toBeLessThan(0.01);
});

test('the columns change exactly at 1360 and 960, and one row is too few', async ({ page }) => {
	await chatgpt(page, 1360, 900);
	await expect(root(page)).toHaveAttribute('data-columns', '12');
	expect(await faults(page)).toEqual(noFaults);
	await resize(page, 1359, 900);
	await expect(root(page)).toHaveAttribute('data-columns', '8');
	expect(await faults(page)).toEqual(noFaults);
	await resize(page, 960, 900);
	await expect(root(page)).toHaveAttribute('data-columns', '8');
	expect(await faults(page)).toEqual(noFaults);
	await resize(page, 959, 900);
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
	const box = async (id: string) => (await tile(page, id).boundingBox())!;
	expect((await box('machines')).y).toBeCloseTo((await box('earlier')).y, 0);
	await resize(page, 1992, 900);
	await expect(root(page)).toHaveAttribute('data-form', 'wide');
	await resize(page, 1992, 600);
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
});

test('390x844: one column that scrolls clear of the inset, two small widgets side by side', async ({
	page
}) => {
	await chatgpt(page, 390, 844);
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
	expect(await shown(page)).toEqual([
		'weather L',
		'today L',
		'projects L',
		'machines S',
		'earlier S'
	]);
	await page.screenshot({ path: path.join(evidence, 'phone-390x844.png'), fullPage: true });
	const { pageScrolls, ...rest } = await faults(page);
	expect(pageScrolls).toBe(true);
	expect(rest).toEqual({ pageScrollsSideways: false, outside: 0, overlaps: 0, cut: [] });
	const machines = (await tile(page, 'machines').boundingBox())!;
	const earlier = (await tile(page, 'earlier').boundingBox())!;
	const weather = (await tile(page, 'weather').boundingBox())!;
	expect(machines.y).toBeCloseTo(earlier.y, 0);
	expect(machines.x + machines.width).toBeLessThan(earlier.x);
	expect(weather.width).toBeCloseTo(earlier.x + earlier.width - machines.x, 0);
	await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
	const last = (await tile(page, 'earlier').boundingBox())!;
	expect(last.y + last.height).toBeLessThanOrEqual(844 - chatgptInset);
});

test('the ladder steps down as the container shrinks, and back up as it grows', async ({
	page
}) => {
	const errors = watchErrors(page);
	await chatgpt(page, 1992, 1440);
	const steps = [];
	const heights = [1440, 996, 700, 996, 1440];
	const handle = await tile(page, 'projects').elementHandle();
	await tile(page, 'projects').focus();
	for (const height of heights) {
		await resize(page, 1992, height);
		await expect
			.poll(async () => {
				const box = (await root(page).boundingBox())!;
				return Math.abs(height - chatgptInset - bottomSpace - box.y - box.height);
			})
			.toBeLessThan(2);
		expect(await faults(page)).toMatchObject({ pageScrolls: false, outside: 0, overlaps: 0 });
		steps.push((await shown(page)).map((entry) => entry.at(-1)).join(''));
	}
	expect(steps).toEqual(['LLLMM', 'LLMSS', 'SLSSS', 'LLMSS', 'LLLMM']);
	// The same element throughout, so focus never moved.
	expect(await tile(page, 'projects').evaluate((node, old) => node === old, handle)).toBe(true);
	await expect(tile(page, 'projects')).toBeFocused();
	expect(errors).toEqual([]);
});

test('the smallest board shows header strips, then one that opens the rest', async ({ page }) => {
	await chatgpt(page, 1088, 700);
	expect((await shown(page)).map((entry) => entry.at(-1)).join('')).toBe('SSSHH');
	expect(await faults(page)).toEqual(noFaults);
	await chatgpt(page, 1088, 700, { more: 'on' });
	expect(await faults(page)).toEqual(noFaults);
	await page.screenshot({ path: path.join(evidence, 'strips-1088x700.png') });
	const hidden = 10 - (await tiles(page).count());
	expect(hidden).toBeGreaterThan(0);
	await root(page)
		.getByRole('button', { name: `+${hidden} more`, exact: true })
		.click();
	const opened = page.getByRole('dialog', { name: 'Opened' }).locator('[data-opened]');
	await expect(opened).toHaveCount(hidden);
	await expect(opened.last()).toHaveText('garden');
});

test('data that turns pressing never re-packs; the next container change uses it', async ({
	page
}) => {
	await chatgpt(page, 1992, 996);
	const boxes = () =>
		tiles(page).evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
	const before = await boxes();
	await page.evaluate(() => window.kneadBoard.press('today'));
	await expect(tile(page, 'today')).toContainText('Updated now');
	expect(await shown(page)).toEqual(threeRows);
	expect(await boxes()).toEqual(before);
	await resize(page, 1992, 700);
	await expect(tile(page, 'today')).toHaveAttribute('data-board-size', 'L');
	expect(await shown(page)).toEqual([
		'weather S',
		'projects S',
		'today L',
		'machines S',
		'earlier S'
	]);
});

test('a page header that grows, or a banner above the board, never pushes it under the inset', async ({
	page
}) => {
	await chatgpt(page, 1992, 996);
	const gap = async () => {
		const box = (await root(page).boundingBox())!;
		return Math.abs(996 - chatgptInset - bottomSpace - box.y - box.height);
	};
	expect(await gap()).toBeLessThan(2);
	const top = (await root(page).boundingBox())!.y;
	await page
		.locator('.headline')
		.evaluate((line) => (line.textContent = 'A much longer live headline. '.repeat(12)));
	await expect.poll(gap).toBeLessThan(2);
	expect((await root(page).boundingBox())!.y).toBeGreaterThan(top + 20);
	await page.locator('main').evaluate((main) => {
		const banner = document.createElement('p');
		banner.textContent = 'Offline';
		main.prepend(banner);
	});
	await expect.poll(gap).toBeLessThan(2);
	await page
		.locator('main > p')
		.first()
		.evaluate((banner) => banner.remove());
	await expect.poll(gap).toBeLessThan(2);
	expect(await faults(page)).toEqual(noFaults);
});

test('a live inset change is a container change, and a layout edit refits', async ({ page }) => {
	await chatgpt(page, 1992, 996);
	await page.evaluate(() =>
		(window as unknown as { kneadHostStub: { update(patch: object): void } }).kneadHostStub.update({
			bottomInset: 200
		})
	);
	await expect
		.poll(async () => {
			const box = (await root(page).boundingBox())!;
			return Math.abs(996 - 200 - bottomSpace - box.y - box.height);
		})
		.toBeLessThan(2);
	await page.evaluate(() => window.kneadBoard.shrinkWeather());
	await expect(tile(page, 'weather')).toHaveAttribute('data-board-size', 'S');
});

for (const saved of ['newer', 'broken']) {
	test(`a ${saved} saved layout shows the default`, async ({ page }) => {
		const errors = watchErrors(page);
		await chatgpt(page, 1992, 996, { saved });
		expect(await shown(page)).toEqual(threeRows);
		expect(errors).toEqual([]);
	});
}

test('with no lead the widgets take every column', async ({ page }) => {
	await open(page, 1440, 900, { lead: 'off' });
	await expect(root(page).locator('[data-board-lead]')).toHaveCount(0);
	expect(await faults(page)).toEqual(noFaults);
	const first = (await tile(page, 'weather').boundingBox())!;
	expect(first.x).toBeCloseTo((await root(page).boundingBox())!.x, 0);
});

test('a click, Enter or Space each emits one open intent, and focus returns', async ({ page }) => {
	await chatgpt(page, 1992, 996);
	const dialog = page.getByRole('dialog', { name: 'Opened' });
	const close = async () => {
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
	};
	await tile(page, 'weather').click();
	await expect(dialog.locator('[data-opened]')).toHaveText(['weather']);
	await close();
	for (const [key, id] of [
		['Enter', 'today'],
		['Space', 'machines']
	]) {
		await tile(page, id).focus();
		await page.keyboard.press(key);
		await expect(dialog.locator('[data-opened]')).toHaveText([id]);
		await close();
		await expect(tile(page, id)).toBeFocused();
	}
	await tile(page, 'weather').click();
	await expect(dialog.locator('[data-field="count"]')).toHaveText('4');
});

test('Tab follows the reading order', async ({ page }) => {
	await chatgpt(page, 1992, 996);
	await tile(page, 'weather').focus();
	for (const id of ['projects', 'today', 'machines', 'earlier']) {
		await page.keyboard.press('Tab');
		await expect(tile(page, id)).toBeFocused();
	}
});

test('the server sends the frame with labels over still placeholders, and no open control', async ({
	request
}) => {
	const html = await (await request.get('/consumer/widget-board?host=chatgpt')).text();
	expect(html).toMatch(/aria-busy="true"/);
	expect(html.match(/data-part="placeholder"/g)).toHaveLength(5);
	expect(html).toContain('Earlier today');
	expect(html).not.toContain('data-board-tile');
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`${motion}: placeholders hold still, then the widgets settle in once`, async ({ page }) => {
		await chatgpt(page, 1992, 996, { motion, loading: 'on' });
		await expect(root(page)).toHaveAttribute('aria-busy', 'true');
		await expect(root(page).locator('[data-part="placeholder"]')).toHaveCount(5);
		await expect(tile(page, 'weather')).toHaveText('Weather');
		// What animates in the first moments, looking before any frame too: a slow browser can take
		// longer over one than the runs last.
		const run = (load = false) =>
			page.evaluate(async (load) => {
				if (load) window.kneadBoard.loaded();
				for (let frame = 0; frame < 4; frame++) {
					await new Promise<unknown>((next) =>
						frame ? requestAnimationFrame(next) : setTimeout(next)
					);
					const runs = [...document.querySelectorAll('[data-board-tile]')].flatMap((node) =>
						node
							.getAnimations()
							.filter((animation) => !(animation instanceof CSSTransition))
							.map((animation) => {
								const effect = animation.effect as KeyframeEffect;
								const { delay, duration, iterations } = effect.getTiming();
								const moves = effect.getKeyframes().some((frame) => 'transform' in frame);
								return { delay, duration, iterations, moves };
							})
					);
					if (runs.length) return runs;
				}
				return [];
			}, load);
		expect(await run()).toEqual([]);
		const expected = {
			system: [0, 40, 80, 120, 160].map((delay) => ({
				delay,
				duration: 420,
				iterations: 1,
				moves: true
			})),
			reduced: Array(5).fill({ delay: 0, duration: 120, iterations: 1, moves: false }),
			none: []
		};
		expect(await run(true)).toEqual(expected[motion]);
		await expect(root(page)).toHaveAttribute('aria-busy', 'false');
		await settled(tile(page, 'earlier'));
		// Once: neither data nor a refit plays it again.
		await page.evaluate(() => window.kneadBoard.press('today'));
		await resize(page, 1992, 700);
		await expect(tile(page, 'today')).toHaveAttribute('data-board-size', 'L');
		expect(await run()).toEqual([]);
	});
}

test('axe finds nothing, in light and dark, wide and on the phone', async ({ page }) => {
	for (const mode of ['light', 'dark']) {
		await chatgpt(page, 1992, 996, { mode });
		await page.screenshot({ path: path.join(evidence, `chatgpt-1992x996-${mode}.png`) });
		await expectNoAxeViolations(page, `wide ${mode}`);
		await open(page, 390, 844, { mode });
		await expectNoAxeViolations(page, `phone ${mode}`);
	}
});

test('forced colours keep an edge on each tile and a visible focus', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await chatgpt(page, 1992, 996);
	await tile(page, 'weather').focus();
	const style = await tile(page, 'weather').evaluate((node) => {
		const { borderTopStyle, borderTopWidth, outlineStyle } = getComputedStyle(node);
		return { borderTopStyle, borderTopWidth, outlineStyle };
	});
	expect(style).toEqual({ borderTopStyle: 'solid', borderTopWidth: '1px', outlineStyle: 'solid' });
});

test('text at twice the size stacks the board instead of cutting it off', async ({ page }) => {
	await open(page, 1440, 900);
	await page.addStyleTag({ content: 'html { font-size: 200% }' });
	await page.setViewportSize({ width: 1439, height: 900 });
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
	expect((await faults(page)).cut).toEqual([]);
});

test('widgets show even when the page gets no frames to play their entrance', async ({
	page,
	browserName
}) => {
	test.skip(browserName !== 'chromium', 'Uses Chrome’s DevTools protocol');
	await page.setViewportSize({ width: 1992, height: 996 });
	await page.goto(
		'/consumer/widget-board?host=chatgpt&width=1992&height=996&motion=system&loading=on'
	);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	// The document's animation clock stops, as it does when a stalled browser draws no frames.
	const devtools = await page.context().newCDPSession(page);
	await devtools.send('Animation.enable');
	await devtools.send('Animation.setPlaybackRate', { playbackRate: 0 });
	const look = () =>
		tiles(page).evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).opacity));
	await page.evaluate(() => window.kneadBoard.loaded());
	// The entrance began, from nothing, and is stuck there.
	await expect
		.poll(() => tile(page, 'earlier').evaluate((node) => node.getAnimations().length))
		.toBe(1);
	expect((await look()).at(-1)).toBe('0');
	await expect.poll(look).toEqual(Array(5).fill('1'));
	await settled(tile(page, 'earlier'));
});
