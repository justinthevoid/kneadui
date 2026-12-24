// What a real home had to patch, on /consumer/home-lead from the built packages: the
// running-work pill, the lead's second list and its one-column rules, a card's stacked header, and
// an item's actions on one row.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAxeViolations, hydrated, watchErrors } from './part-harness';

declare global {
	interface Window {
		kneadDesk: { edit(on: boolean): void; drop(...ids: string[]): void };
	}
}

let errors: string[] = [];
test.beforeEach(({ page }) => {
	errors = watchErrors(page);
});
test.afterEach(() => {
	expect(errors).toEqual([]);
});

const sidebar = [1748, 1014] as const;
const phone = [390, 844] as const;

async function visit(
	page: Page,
	[width, height]: readonly [number, number],
	query: Record<string, string> = {}
) {
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams({
		host: 'chatgpt',
		width: String(width),
		height: String(height),
		motion: 'none',
		...query
	});
	await page.goto(`/consumer/home-lead?${params}`);
	await hydrated(page);
	await expect(page.locator('[data-knead="widget-board"]')).toHaveAttribute('data-form', /./);
}

const pill = (page: Page) => page.locator('[data-part="activity-primary"]');
const what = (page: Page) => pill(page).locator('[data-part="activity-what"]');
const count = (page: Page) => pill(page).locator('[data-part="activity-count"]');
const lead = (page: Page) => page.locator('[data-knead="home-lead"]');
const card = (page: Page, id: string) => lead(page).locator(`[data-item="${id}"]`);
const more = (page: Page) => lead(page).getByRole('button', { name: /^\+ \d+ more$/ });
const box = async (locator: Locator) => (await locator.boundingBox())!;
const seen = (page: Page) =>
	lead(page)
		.locator('[data-item]')
		.evaluateAll((all) =>
			all
				.filter((one) => one.checkVisibility({ visibilityProperty: true }))
				.map((one) => (one as HTMLElement).dataset.item)
		);
const scrollsAcross = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test('the pill says who, what and a measured count in the wide home', async ({ page }) => {
	await visit(page, sidebar, { running: 'counted' });
	await expect(pill(page).getByText('Lantern', { exact: true })).toBeVisible();
	await expect(what(page)).toBeVisible();
	await expect(what(page)).toHaveText('Drawing the covers for issue 12');
	await expect(count(page)).toHaveText('14 of 40');
	await expect(count(page)).toBeVisible();
	await expect(pill(page).locator('[data-part="activity-state"]')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Running now\./ })).toHaveAccessibleName(
		/Lantern\. Drawing the covers for issue 12\. In progress\. 14 of 40/
	);
});

test('on a phone a count stands for what is running, and without one the name stays', async ({
	page
}) => {
	await visit(page, phone, { running: 'counted' });
	await expect(what(page)).toBeHidden();
	await expect(count(page)).toBeVisible();
	await visit(page, phone, { running: 'unmeasured' });
	await expect(what(page)).toBeVisible();
	await expect(what(page)).toHaveText('Looking into slow search');
	await expect(count(page)).toHaveCount(0);
});

test('an operation with no measured progress is named, with no number and no claim', async ({
	page
}) => {
	await visit(page, sidebar, { running: 'unmeasured' });
	await expect(what(page)).toBeVisible();
	await expect(count(page)).toHaveCount(0);
	await expect(pill(page)).not.toContainText(/\d|Done/);
	await expect(pill(page).locator('[data-part="activity-check"]')).toHaveCount(0);
	await visit(page, sidebar, { running: 'awaiting' });
	await expect(pill(page).locator('[data-part="activity-state"]')).toHaveText(
		'Awaiting confirmation'
	);
	await expect(pill(page)).not.toContainText('Done');
	await expect(what(page)).toBeVisible();
	await visit(page, sidebar, { running: 'failed' });
	await expect(pill(page).locator('[data-part="activity-state"]')).toHaveText(
		'Failed · Look into it'
	);
	await expect(what(page)).toBeVisible();
});

for (const size of [sidebar, [1100, 846], phone] as const)
	test(`long names shorten and keep the count and the header at ${size.join('x')}`, async ({
		page
	}) => {
		await visit(page, size, { running: 'long' });
		const whole = await box(pill(page));
		const number = await box(count(page));
		const circle = await box(page.locator('[data-part="activity-secondary"]'));
		expect(whole.height).toBeLessThanOrEqual(54);
		expect(number.x + number.width).toBeLessThanOrEqual(whole.x + whole.width);
		expect(whole.x + whole.width).toBeLessThanOrEqual(circle.x);
		expect(circle.x + circle.width).toBeLessThanOrEqual(size[0]);
		expect(await count(page).evaluate((one) => one.scrollWidth <= one.clientWidth + 1)).toBe(true);
		expect(await scrollsAcross(page)).toBe(false);
		const title = await page.getByRole('heading', { level: 1 }).evaluate((element) => {
			const range = document.createRange();
			range.selectNodeContents(element);
			const { right, bottom, top } = range.getBoundingClientRect();
			return { right, bottom, top };
		});
		const beside = title.right <= whole.x || whole.y + whole.height <= title.top;
		expect(beside, 'the pill covers no part of the title').toBe(true);
	});

test('the popover says each thing once', async ({ page }) => {
	await visit(page, sidebar, { running: 'two' });
	await page.getByRole('button', { name: /^Running now\./ }).click();
	const rows = page.locator('[data-part="activity-row"]');
	await expect(rows).toHaveCount(2);
	// The words drawn in a row, without the ones only a screen reader gets.
	const drawn = await rows.evaluateAll((all) =>
		all.map((row) => {
			const words: string[] = [];
			const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
			while (walk.nextNode()) {
				const text = walk.currentNode.textContent!.trim();
				let clipped = false;
				for (let up = walk.currentNode.parentElement; up && up !== row; up = up.parentElement)
					if (getComputedStyle(up).clipPath !== 'none') clipped = true;
				if (text && !clipped) words.push(text);
			}
			return words.join(' ');
		})
	);
	expect(drawn).toEqual([
		'Orchard · Looking into slow search In progress Progress unknown',
		'Lantern · Drawing the covers for issue 12 In progress 14 of 40'
	]);
	const bar = rows.last().getByRole('progressbar');
	await expect(bar).toHaveAccessibleName('Lantern · Drawing the covers for issue 12 progress');
	await expect(bar).toHaveAttribute('aria-valuetext', '14 of 40');
});

test('the second list sits on the heading line and costs the cards nothing', async ({ page }) => {
	for (const size of [sidebar, phone]) {
		await visit(page, size, { second: 'off' });
		const before = [await box(card(page, 'cover')), await seen(page)];
		await visit(page, size);
		expect([await box(card(page, 'cover')), await seen(page)]).toEqual(before);
		const second = lead(page).getByRole('button', { name: 'Handled and snoozed 2' });
		const place = await box(second);
		expect(place.height).toBeGreaterThanOrEqual(44);
		const heading = await box(lead(page).getByRole('heading', { level: 2 }));
		expect(
			Math.abs(place.y + place.height / 2 - heading.y - heading.height / 2)
		).toBeLessThanOrEqual(1);
		expect(place.y + place.height).toBeLessThanOrEqual((await box(card(page, 'cover'))).y);
		expect(await scrollsAcross(page)).toBe(false);
		await second.click();
		await expect(page.getByRole('dialog', { name: 'Handled and snoozed' })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(second).toBeFocused();
	}
});

test('edit mode covers neither the heading nor the second list', async ({ page }) => {
	await visit(page, sidebar);
	await page.evaluate(() => window.kneadDesk.edit(true));
	const tag = await box(page.locator('[data-board-pinned]'));
	const second = lead(page).getByRole('button', { name: 'Handled and snoozed 2' });
	const place = await box(second);
	expect(place.x + place.width).toBeLessThanOrEqual(tag.x);
	await visit(page, phone);
	await page.evaluate(() => window.kneadDesk.edit(true));
	await expect(lead(page)).toContainText('2 need you now');
	await expect(second).toHaveCount(0);
});

test('one column keeps the pinned cards, fills to the minimum and folds the rest', async ({
	page
}) => {
	await visit(page, phone);
	await expect(more(page)).toHaveText('+ 5 more');
	// Both "now" cards, the last one included, and the most pressing of the others.
	expect(await seen(page)).toEqual(['cover', 'payout', 'login']);
	const last = await box(card(page, 'login'));
	const button = await box(more(page));
	expect(button.y - last.y - last.height, 'the folded ones leave no gap').toBeLessThanOrEqual(13);
	await more(page).press('Enter');
	const all = page.getByRole('dialog', { name: 'Needs you' });
	await expect(all.getByRole('heading', { level: 3 })).toHaveCount(8);
	await page.keyboard.press('Escape');
	await expect(more(page)).toBeFocused();

	await visit(page, phone, { least: '1' });
	expect(await seen(page), 'pinned cards beat the minimum').toEqual(['payout', 'login']);
	await visit(page, phone, { least: '20' });
	expect(await seen(page)).toHaveLength(8);
	await expect(more(page)).toHaveCount(0);
	await visit(page, phone, { column: 'plain' });
	expect(await seen(page), 'without the props every card shows').toHaveLength(8);
	await expect(more(page)).toHaveCount(0);
});

test('a card that folds with the keyboard in it hands over to "+ N more"', async ({ page }) => {
	await visit(page, phone);
	await page.evaluate(() => window.kneadDesk.drop('cover', 'login'));
	await expect.poll(() => seen(page)).toEqual(['payout', 'pier', 'mill']);
	await card(page, 'mill').getByRole('button', { name: 'Snooze' }).focus();
	await page.evaluate(() => window.kneadDesk.drop('cover'));
	await expect.poll(() => seen(page)).toEqual(['payout', 'pier', 'login']);
	await expect(more(page)).toBeFocused();
});

test('the wide lead still folds by height, whatever is pinned', async ({ page }) => {
	await visit(page, sidebar);
	expect(await seen(page)).toEqual(['cover', 'payout']);
	await expect(more(page)).toHaveText('+ 6 more');
});

test('turning a phone moves between the two rules', async ({ page }) => {
	const turn = async ([width, height]: readonly [number, number]) => {
		await page.setViewportSize({ width, height });
		await page.evaluate(
			([width, height]) =>
				(
					window as unknown as { kneadHostStub: { update(report: unknown): void } }
				).kneadHostStub.update({
					width: { kind: 'max', px: width },
					height: { kind: 'max', px: height }
				}),
			[width, height] as const
		);
	};
	await visit(page, phone);
	await expect.poll(() => seen(page)).toEqual(['cover', 'payout', 'login']);
	await turn(sidebar);
	await expect.poll(() => seen(page)).toEqual(['cover', 'payout']);
	await expect(more(page)).toHaveText('+ 6 more');
	await turn(phone);
	await expect.poll(() => seen(page)).toEqual(['cover', 'payout', 'login']);
	await expect(more(page)).toHaveText('+ 5 more');
});

for (const [name, size] of [
	['wide', sidebar],
	['phone', phone]
] as const)
	test(`${name}: a stacked card has its project over the title and the level at that line's end`, async ({
		page
	}) => {
		await visit(page, size);
		const payout = card(page, 'payout');
		const heading = payout.getByRole('heading', { level: 3 });
		const project = await box(payout.getByRole('img', { name: 'Harbor' }));
		const level = await box(payout.getByText('Needs you now'));
		const title = await box(heading);
		const edge = await box(payout.locator('[data-part="header"]'));
		const middle = (one: { y: number; height: number }) => one.y + one.height / 2;
		expect(Math.abs(middle(project) - middle(level))).toBeLessThanOrEqual(2);
		expect(level.y + level.height).toBeLessThanOrEqual(title.y + 1);
		expect(Math.abs(project.x - title.x)).toBeLessThanOrEqual(1);
		expect(Math.abs(level.x + level.width - (edge.x + edge.width - 22))).toBeLessThanOrEqual(1);
		await expect(payout.getByRole('region')).toHaveAccessibleName(
			'A payout to Harbor was returned'
		);

		// With no project there is no empty line: the level stays by the title.
		// The wide lead folds that card, so it is read in the panel there.
		if (size === sidebar) await more(page).click();
		const alone =
			size === sidebar
				? page.getByRole('dialog').locator('[data-knead="card"]').last()
				: card(page, 'login');
		const words = await box(alone.getByRole('heading', { level: 3 }));
		const own = await box(alone.getByText('Needs you now'));
		expect(Math.abs(middle(words) - middle(own))).toBeLessThanOrEqual(2);
	});

test('a fix and four quiet actions keep one row in the wide lead, at full height', async ({
	page
}) => {
	await visit(page, sidebar);
	for (const [id, actions] of [
		['cover', 4],
		['payout', 5]
	] as const) {
		const boxes = await card(page, id)
			.locator('footer [data-knead="button"]')
			.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
		expect(boxes).toHaveLength(actions);
		expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1);
		for (const { width, height } of boxes) {
			expect(height).toBeGreaterThanOrEqual(44);
			expect(width).toBeGreaterThanOrEqual(44);
		}
	}
});

test('on a touch phone every target in the lead is at least 44px high', async ({
	browser,
	baseURL
}) => {
	test.skip(browser.browserType().name() === 'firefox', 'Playwright’s Firefox has no phone mode');
	const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true });
	try {
		const page = await context.newPage();
		await visit(page, phone);
		const heights = await lead(page)
			.locator('[data-knead="button"]')
			.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height));
		expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
		await card(page, 'payout').getByRole('button', { name: 'Snooze' }).tap();
		await expect(page.locator('[data-field="pressed"]')).toHaveText('payout: Snooze');
	} finally {
		await context.close();
	}
});

test('axe finds nothing, closed or with the popover open, in light and dark', async ({ page }) => {
	test.setTimeout(120_000);
	for (const mode of ['light', 'dark'])
		for (const size of [sidebar, phone]) {
			await visit(page, size, { mode, running: 'two' });
			await expectNoAxeViolations(page, `home-lead ${size} ${mode}`);
			await page.getByRole('button', { name: /^Running now\./ }).click();
			await expect(page.getByRole('dialog', { name: 'Running operations' })).toBeVisible();
			await expectNoAxeViolations(page, `home-lead ${size} ${mode} open`);
		}
});
