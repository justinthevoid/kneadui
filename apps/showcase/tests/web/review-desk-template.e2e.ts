// The ReviewDesk template on its consumer page, from the built packages, on drawn pictures.
// ChatGPT's sizes are the recorded ones, 112px covered at the bottom; the others
// are the design's sizes.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chatgptInset, expectNoAxeViolations, settled, watchErrors } from './part-harness';

declare global {
	interface Window {
		kneadReview: { settle(state: 'saved' | 'failed' | 'offline'): void; heard(): string[] };
	}
}

const desk = (page: Page) => page.locator('[data-knead="review-desk"]');
const part = (page: Page, name: string) => desk(page).locator(`[data-part="${name}"]`);
const heard = (page: Page) => page.evaluate(() => window.kneadReview.heard());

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
	await page.goto(`/consumer/review-desk?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

/** Whether the page scrolls either way, and the lowest edge of anything people press or read. */
const fit = (page: Page) =>
	desk(page).evaluate((element) => {
		const html = document.documentElement;
		return {
			down: html.scrollHeight > html.clientHeight,
			across: html.scrollWidth > html.clientWidth,
			lowest: Math.max(
				...[
					...element.querySelectorAll(
						'[data-part="list"], [data-part="stage"], [data-part="panel"], [data-part="strip"], [data-part="actions"]'
					)
				].map((node) => node.getBoundingClientRect().bottom)
			)
		};
	});
const box = async (locator: Locator) => (await locator.boundingBox())!;

const sizes: [string, number, number, Record<string, string | number>][] = [
	['ChatGPT on a PC', 1748, 1014, {}],
	['ChatGPT on a PC, wide', 1992, 996, {}],
	['ChatGPT on a PC, narrower', 1654, 940, {}],
	['a desktop browser', 1440, 900, { inset: 0 }],
	['a small desktop', 1000, 800, {}],
	['a phone', 390, 844, {}],
	['a small phone', 375, 812, {}],
	['Claude full screen', 640, 900, { host: 'claude-fullscreen' }],
	['Claude inline', 720, 600, { host: 'claude-inline' }]
];

for (const [name, width, height, query] of sizes) {
	test(`${name}, ${width}x${height}: the list, item and gallery fit with no page scroll`, async ({
		page
	}) => {
		const errors = watchErrors(page);
		for (const view of ['list', 'item', 'gallery']) {
			await open(page, width, height, { view, ...query });
			const covered = query.inset === 0 || query.host === 'claude-inline' ? 0 : chatgptInset;
			const shown = await fit(page);
			expect(shown, view).toMatchObject({ down: false, across: false });
			expect(shown.lowest, view).toBeLessThanOrEqual(height - covered);
			if (view === 'list') continue;
			// The whole picture shows, and is not a sliver.
			const stage = await box(part(page, 'stage'));
			const picture = await box(page.getByRole('img', { name: 'Drawn landscape 4' }));
			expect(picture.height, view).toBeGreaterThan(90);
			expect(picture.y + picture.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
			expect(picture.x + picture.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
		}
		expect(errors).toEqual([]);
	});
}

test('wide, the panel stands beside the picture and scrolls by itself; a phone puts the answers under it', async ({
	page
}) => {
	await open(page, 1748, 1014);
	const stage = await box(part(page, 'stage'));
	const panel = await box(part(page, 'panel'));
	expect(panel.x).toBeGreaterThan(stage.x + stage.width);
	expect(panel.width).toBe(360);
	await expect(part(page, 'tools')).toBeVisible();
	await expect(part(page, 'panel').getByText('Taken')).toBeVisible();
	const review = page.getByRole('region', { name: 'Your review' }).last();
	expect(await review.evaluate((view) => view.scrollHeight > view.clientHeight)).toBe(true);
	const next = await box(page.getByRole('button', { name: 'Next' }));
	await review.evaluate((view) => (view.scrollTop = view.scrollHeight));
	expect(await box(page.getByRole('button', { name: 'Next' }))).toEqual(next);
	await open(page, 1100, 1014);
	expect((await box(part(page, 'panel'))).width).toBe(330);

	await open(page, 390, 844);
	const [picture, strip, answers, actions] = await Promise.all(
		['stage', 'strip', 'answers', 'actions'].map((name) => box(part(page, name)))
	);
	expect(strip.y).toBeGreaterThanOrEqual(picture.y + picture.height);
	expect(answers.y).toBeGreaterThanOrEqual(strip.y + strip.height);
	expect(actions.y).toBeGreaterThanOrEqual(answers.y + answers.height);
	expect(answers.height).toBeLessThanOrEqual(Math.ceil((844 - chatgptInset) * 0.46));
	await expect(part(page, 'tools')).toHaveCount(0);
	await expect(part(page, 'details')).toHaveCount(0);
});

test('details open in a sheet on a phone, and in a tab where the host allows no panels', async ({
	page
}) => {
	await open(page, 390, 844);
	const button = page.getByRole('button', { name: 'Details' });
	await button.click();
	const sheet = page.getByRole('dialog', { name: 'Details' });
	await expect(sheet.getByText('Drawn for this page')).toBeVisible();
	const shown = await box(sheet);
	expect(shown.y + shown.height).toBeLessThanOrEqual(844 - chatgptInset + 1);
	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await expect(button).toBeFocused();

	await open(page, 640, 900, { host: 'claude-fullscreen' });
	await expect(button).toHaveCount(0);
	await page.getByRole('tab', { name: 'Details' }).click();
	await expect(page.getByText('Drawn for this page')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
	// The shortcut list opens in place, and nothing floats.
	const keys = page.getByRole('button', { name: 'Keyboard shortcuts' });
	await keys.click();
	await expect(page.getByRole('region', { name: 'Keyboard shortcuts' })).toBeVisible();
	expect(await fit(page)).toMatchObject({ down: false, across: false });
	await expect(page.locator('[data-placement="floating"]')).toHaveCount(0);
	await keys.press('Escape');
	await expect(page.getByRole('region', { name: 'Keyboard shortcuts' })).toHaveCount(0);
	await expect(keys).toBeFocused();
});

test('it says saved only when the app does, and a failed save keeps the answers', async ({
	page
}) => {
	await open(page, 1748, 1014, { saves: 'held' });
	const save = part(page, 'save');
	await expect(save).toHaveText('2 of 3 answered');
	await page.getByRole('radio', { name: 'Level' }).click();
	await expect(save).toHaveText('Saving');
	await page.waitForTimeout(700);
	await expect(save).toHaveText('Saving');
	await expect(desk(page).getByText('Saved', { exact: true })).toHaveCount(0);
	await page.evaluate(() => window.kneadReview.settle('failed'));
	await expect(page.getByRole('alert')).toContainText('Not saved. Your answers are still here.');
	await expect(page.getByRole('radio', { name: 'Level' })).toBeChecked();
	await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click();
	await expect(save).toHaveText('Saving');
	await page.evaluate(() => window.kneadReview.settle('offline'));
	await expect(save).toHaveText('On this device');
	await page.evaluate(() => window.kneadReview.settle('saved'));
	await expect(save.getByRole('status')).toHaveText('Saved');
	// The next picture has no save to speak of.
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(save).toHaveText('0 of 3 answered');
});

test('the app’s shortcuts fire its intents, and never from a field, a group’s arrows or an open list', async ({
	page
}) => {
	await open(page, 1748, 1014);
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Picture 5 of 8');
	await page.keyboard.press('3');
	await expect(page.getByRole('radio', { name: '3' })).toBeChecked();
	await page.keyboard.press('g');
	await expect(desk(page)).toHaveAttribute('data-view', 'gallery');
	await page.keyboard.press('g');
	await expect(desk(page)).toHaveAttribute('data-view', 'item');
	expect(await heard(page)).toEqual(['next', 'light:3', 'view:gallery', 'view:item']);

	const heardSoFar = (await heard(page)).length;
	await page.getByRole('textbox', { name: 'Note' }).fill('');
	await page.getByRole('textbox', { name: 'Note' }).pressSequentially('g3z');
	await page.getByRole('radio', { name: 'Yes' }).focus();
	await page.keyboard.press('ArrowRight');
	await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
	const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
	await expect(list).toContainText('Rate the light');
	await page.keyboard.press('g');
	expect(await heard(page)).toHaveLength(heardSoFar);
	// People can turn single keys off.
	await list.getByRole('switch', { name: 'Use shortcuts' }).click();
	await page.keyboard.press('Escape');
	await expect(list).toHaveCount(0);
	await page.keyboard.press('g');
	expect(await heard(page)).toHaveLength(heardSoFar);
});

test('icon buttons are named and their tooltips show the key', async ({ page }) => {
	await open(page, 1748, 1014);
	await page.getByRole('button', { name: 'Open gallery' }).focus();
	await expect(page.getByRole('tooltip')).toHaveText('Open gallery (G)');
	await open(page, 640, 900, { host: 'claude-fullscreen' });
	await expect(page.getByRole('button', { name: 'Open gallery' })).toHaveAttribute(
		'title',
		'Open gallery (G)'
	);
});

test('focus follows each view: row, picture, gallery and back to the same row', async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page, 1748, 1014, { view: 'list' });
	const list = page.getByRole('region', { name: 'List' });
	const row = page.getByRole('button', { name: /^Long meadow/ });
	await row.scrollIntoViewIfNeeded();
	const top = await list.evaluate((view) => view.scrollTop);
	expect(top).toBeGreaterThan(0);
	await row.focus();
	await page.keyboard.press('Enter');
	await expect(part(page, 'stage')).toBeFocused();
	expect(await heard(page)).toEqual(['open:meadow']);

	const picture = page.getByRole('img', { name: 'Drawn landscape 4' });
	await picture.evaluate((element) => (element.id = 'same-picture'));
	await page.getByRole('button', { name: 'Open gallery' }).click();
	await expect(part(page, 'stage')).toBeFocused();
	// The media keeps its element, so a video would keep playing.
	await expect(page.locator('#same-picture')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Open gallery' })).toBeFocused();
	await expect(page.locator('#same-picture')).toBeVisible();

	await page.getByRole('button', { name: 'Back to the list' }).click();
	await expect(row).toBeFocused();
	expect(await list.evaluate((view) => view.scrollTop)).toBeCloseTo(top, -1);
	expect(errors).toEqual([]);
});

test('the last Next finishes, and Skip reaches the answers', async ({ page }) => {
	await open(page, 1748, 1014);
	await page.getByRole('button', { name: 'Picture 8', exact: true }).click();
	await page.getByRole('button', { name: 'Next' }).click();
	const heading = page.getByRole('heading', { level: 1, name: 'Harbor loop is finished' });
	await expect(heading).toBeFocused();
	await page.getByRole('button', { name: 'Look again' }).click();
	await expect(part(page, 'stage')).toBeFocused();
	const skip = page.getByRole('button', { name: 'Skip to answers' });
	await skip.focus();
	expect((await box(skip)).height).toBeGreaterThanOrEqual(44);
	await page.keyboard.press('Enter');
	await expect(page.getByRole('region', { name: 'Your review' }).last()).toBeFocused();
});

test('the first item has no previous, thumbnails say which are done, and the current one shows', async ({
	page
}) => {
	await open(page, 390, 844);
	await page.getByRole('button', { name: 'Picture 1, done' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Picture 1 of 8');
	await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
	for (let index = 0; index < 7; index++) await page.keyboard.press('ArrowRight');
	const last = page.getByRole('button', { name: 'Picture 8', exact: true });
	await expect(last).toHaveAttribute('aria-current', 'true');
	const shown = await box(last);
	expect(shown.x + shown.width).toBeLessThanOrEqual(390);
});

test('the list: places, filters, a notice and choosing rows', async ({ page }) => {
	await open(page, 1748, 1014, { view: 'list' });
	await page.getByRole('button', { name: 'Just look 2' }).click();
	await expect(page.locator('[data-row]')).toHaveCount(2);
	await page.getByRole('button', { name: 'All 8' }).click();
	await page.getByRole('button', { name: 'Clear them' }).click();
	await expect(part(page, 'notice')).toHaveCount(0);

	await page.getByRole('button', { name: 'Select', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
	const row = page.getByRole('checkbox', { name: /^Harbor loop/ });
	await row.click();
	await expect(row).toBeChecked();
	await expect(part(page, 'bulk')).toContainText('1 selected');
	expect((await fit(page)).down).toBe(false);
	await page.getByRole('button', { name: 'File them' }).click();
	expect(await heard(page)).toEqual(['file']);
	await row.press('Escape');
	await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeFocused();

	await page.getByRole('tab', { name: 'Library' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library');
	await expect(page.getByRole('button', { name: /^Canal towpath/ })).toBeVisible();
});

test('loading, empty and failed views say so and keep the frame', async ({ page }) => {
	for (const view of ['list', 'item'] as const) {
		await open(page, 1748, 1014, { view, phase: 'loading' });
		await expect(desk(page).getByText('Loading')).toHaveCount(1);
		expect((await fit(page)).down).toBe(false);
		await open(page, 1748, 1014, { view, phase: 'empty' });
		await expect(page.getByRole('heading', { name: 'You’re all caught up' })).toBeVisible();
		await open(page, 1748, 1014, { view, phase: 'error' });
		await expect(desk(page)).toContainText('This didn’t load');
		if (view === 'list') await expect(page.locator('[data-row]')).toHaveCount(8);
		else await expect(page.getByRole('radio', { name: 'Yes' })).toBeEnabled();
		await page.getByRole('button', { name: 'Try again' }).click();
		expect(await heard(page)).toEqual(['retry']);
		await expect(desk(page)).not.toContainText('This didn’t load');
	}
	await open(page, 1748, 1014, { phase: 'loading' });
	await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
	await expect(page.getByRole('radio')).toHaveCount(0);
});

test('a collection that asks nothing has no answers, skip or saved state', async ({ page }) => {
	for (const [width, height] of [
		[1748, 1014],
		[390, 844]
	]) {
		await open(page, width, height, { ask: 'nothing' });
		await expect(page.getByRole('radio')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Skip to answers' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
		await expect(part(page, 'save')).toHaveText('');
		expect((await fit(page)).down).toBe(false);
	}
});

test('too short, or inside a longer page: one column and the page scrolls to the end', async ({
	page
}) => {
	const cases: [number, number, Record<string, string | number>][] = [
		[1200, 560, {}],
		[390, 620, {}],
		[720, 600, { host: 'claude-inline', inset: 112 }],
		[1748, 1014, { fit: 'content' }]
	];
	for (const [width, height, query] of cases)
		for (const view of ['list', 'item', 'gallery']) {
			await open(page, width, height, { view, ...query });
			await expect(desk(page)).toHaveAttribute('data-flows', 'true');
			await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
			const shown = await fit(page);
			expect(shown.across, `${width} ${view}`).toBe(false);
			expect(shown.lowest, `${width} ${view}`).toBeLessThanOrEqual(height - chatgptInset);
		}
	// A number is the height, for one under other content.
	await open(page, 1748, 1014, { fit: 700 });
	expect((await box(desk(page))).height).toBe(700);
	await expect(desk(page)).not.toHaveAttribute('data-flows', 'true');
});

test('larger text and long words never push anything sideways', async ({ page }) => {
	const title = 'Unmistakablyrecognisablewithoutanyhesitation and a very long title after it';
	for (const [width, height] of [
		[1748, 1014],
		[390, 844],
		[320, 700]
	])
		for (const view of ['list', 'item', 'gallery']) {
			await open(page, width, height, { view, title });
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expect(desk(page)).toHaveAttribute('data-layout', 'column');
			const wide = await desk(page).evaluate((element) =>
				[...element.querySelectorAll<HTMLElement>('*')]
					.filter((node) => node.getBoundingClientRect().right > innerWidth + 1)
					.filter((node) => !node.closest('[data-axis="horizontal"], .ten-rem'))
					.map((node) => node.className)
			);
			expect(wide, `${width} ${view}`).toEqual([]);
			expect((await fit(page)).across, `${width} ${view}`).toBe(false);
		}
});

test('the picture grows into its gallery, fades when reduced and holds still with none', async ({
	page
}) => {
	const seen = async (motion: string) => {
		await open(page, 1748, 1014, { motion });
		return page.evaluate(async () => {
			const media = document.querySelector('[data-part="stage-media"]')!;
			document.querySelector<HTMLElement>('[data-action="gallery"] button')!.click();
			for (let frame = 0; frame < 9; frame++) {
				// First before any frame: a slow browser can take longer over one than the fade lasts.
				await new Promise<unknown>((next) =>
					frame ? requestAnimationFrame(next) : setTimeout(next)
				);
				const [run] = media.getAnimations();
				if (!run) continue;
				const effect = run.effect as KeyframeEffect;
				const [from] = effect.getKeyframes();
				return {
					duration: effect.getTiming().duration,
					transform: from.transform,
					opacity: from.opacity
				};
			}
			return null;
		});
	};
	expect(await seen('system')).toEqual({
		duration: 420,
		transform: 'scale(0.86)',
		opacity: undefined
	});
	expect(await seen('reduced')).toEqual({ duration: 120, transform: undefined, opacity: '0' });
	expect(await seen('none')).toBeNull();
});

test('the server sends the title, the answers and the list', async ({ browser }) => {
	const context = await browser.newContext({
		javaScriptEnabled: false,
		viewport: { width: 1748, height: 1014 }
	});
	try {
		const page = await context.newPage();
		await page.goto('/consumer/review-desk?host=chatgpt&width=1748&height=1014');
		await expect(page.getByRole('heading', { level: 1, name: 'Picture 4 of 8' })).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Unsure' })).toBeVisible();
		await expect(desk(page)).toHaveAttribute('data-layout', 'wide');
		await page.goto('/consumer/review-desk?host=chatgpt&view=list');
		await expect(page.getByRole('button', { name: /^Harbor loop/ })).toBeVisible();
	} finally {
		await context.close();
	}
});

test('right to left, the panel is on the left and the arrows turn', async ({ page }) => {
	await open(page, 1748, 1014, { dir: 'rtl' });
	const stage = await box(part(page, 'stage'));
	const panel = await box(part(page, 'panel'));
	expect(panel.x + panel.width).toBeLessThan(stage.x);
	expect(
		await page
			.getByRole('button', { name: 'Next' })
			.locator('.flip')
			.evaluate((icon) => getComputedStyle(icon).transform)
	).toBe('matrix(-1, 0, 0, 1, 0, 0)');
	expect((await fit(page)).across).toBe(false);
});

test('an app can put its media on a dark stage in either theme', async ({ page }) => {
	const stage = () =>
		part(page, 'stage').evaluate((element) => {
			const style = getComputedStyle(element);
			return [style.backgroundColor, style.backgroundImage];
		});
	for (const view of ['item', 'gallery']) {
		await open(page, 1748, 1014, { view, stage: 'dark' });
		expect(await stage()).toEqual(['rgb(22, 22, 23)', 'none']);
	}
	await open(page, 1748, 1014);
	expect((await stage())[0]).not.toBe('rgb(22, 22, 23)');
});

test('axe finds nothing in any view, light and dark, wide, on a phone and in Claude', async ({
	page
}) => {
	test.setTimeout(180_000);
	for (const mode of ['light', 'dark'])
		for (const [width, height, host] of [
			[1748, 1014, 'chatgpt'],
			[390, 844, 'chatgpt'],
			[640, 900, 'claude-fullscreen']
		] as const)
			for (const view of ['list', 'item', 'gallery', 'finished']) {
				await open(page, width, height, { mode, view, host });
				await settled(desk(page));
				await expectNoAxeViolations(page, `review desk ${view} ${mode} ${width}`);
			}
	await open(page, 390, 844);
	await page.getByRole('button', { name: 'Details' }).click();
	await expectNoAxeViolations(page, 'details sheet');
	await open(page, 1748, 1014, { view: 'list' });
	await page.getByRole('button', { name: 'Select', exact: true }).click();
	await page.getByRole('checkbox', { name: /^Harbor loop/ }).click();
	await expectNoAxeViolations(page, 'choosing rows');
});
