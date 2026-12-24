// The ReviewDesk template's options for a desk that owns its window: each one by
// itself on /consumer/review-desk, then all of them together on /consumer/review-desk-window, which
// recreates the real desk's frame from public API only. review-desk-template.e2e.ts covers the
// template with none of them set.
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAxeViolations, hydrated, settled, watchErrors } from './part-harness';

declare global {
	interface Window {
		kneadReview: {
			settle(state: 'saved' | 'failed' | 'offline'): void;
			heard(): string[];
		};
		kneadReviewHide(pieces: string[]): void;
	}
}

const desk = (page: Page) => page.locator('[data-knead="review-desk"]');
const part = (page: Page, name: string) => desk(page).locator(`[data-part="${name}"]`);
const heard = (page: Page) => page.evaluate(() => window.kneadReview.heard());
const splitter = (page: Page) => page.getByRole('separator', { name: 'Resize the panel' });
const box = async (locator: Locator) => (await locator.boundingBox())!;
const thumbnail = (page: Page, index: number) => page.locator(`[data-item="picture-${index}"]`);

async function open(
	page: Page,
	width: number,
	height: number,
	query: Record<string, string | number> = {}
) {
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams(
		Object.entries({ motion: 'none', fit: 'fill', ...query }).map(([key, value]) => [
			key,
			String(value)
		])
	);
	await page.goto(`/consumer/review-desk?${params}`);
	await hydrated(page);
}
async function openWindow(page: Page, width: number, height: number, query = '') {
	await page.setViewportSize({ width, height });
	await page.goto(`/consumer/review-desk-window?${query}`);
	await page.locator('[data-ready="true"]').waitFor({ state: 'attached' });
}
/** Whether the page can scroll either way. */
const scrolls = (page: Page) =>
	page.evaluate(() => {
		const html = document.documentElement;
		return html.scrollHeight > html.clientHeight || html.scrollWidth > html.clientWidth;
	});

test('the panel resizes by pointer between its limits, and only as the app agrees', async ({
	page
}) => {
	await open(page, 1440, 900, { panel: 340 });
	const panel = part(page, 'panel');
	expect((await box(panel)).width).toBe(340);
	const grip = await box(splitter(page));
	const [x, y] = [grip.x + grip.width / 2, grip.y + 200];
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 30, y);
	await page.mouse.move(x - 60, y);
	await expect.poll(async () => (await box(panel)).width).toBe(400);
	expect((await heard(page)).every((said) => said.endsWith('moving'))).toBe(true);
	// Past a limit it stops there.
	await page.mouse.move(x - 700, y);
	await expect.poll(async () => (await box(panel)).width).toBe(480);
	await page.mouse.move(1430, y);
	await expect.poll(async () => (await box(panel)).width).toBe(292);
	await page.mouse.up();
	expect((await heard(page)).at(-1)).toBe('panel:292:settled');
	await page.mouse.move(x, y);
	expect((await heard(page)).filter((said) => said.endsWith('settled'))).toHaveLength(1);
	// A press that moves nothing asks for nothing.
	const asked = (await heard(page)).length;
	await splitter(page).click();
	expect(await heard(page)).toHaveLength(asked);

	await open(page, 1440, 900, { panel: 340, refuse: 1 });
	await splitter(page).press('ArrowLeft');
	expect(await heard(page)).toEqual(['panel:356:settled']);
	expect((await box(panel)).width).toBe(340);
	await expect(splitter(page)).toHaveAttribute('aria-valuenow', '340');
});

test('the splitter works by keyboard, says its limits and leaves the app’s arrows alone', async ({
	page
}) => {
	await open(page, 1440, 900, { panel: 340 });
	const grip = splitter(page);
	await grip.focus();
	await expect(grip).toHaveAttribute('aria-valuemin', '292');
	await expect(grip).toHaveAttribute('aria-valuemax', '480');
	await page.keyboard.press('ArrowLeft');
	await expect(grip).toHaveAttribute('aria-valuenow', '356');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('ArrowRight');
	await expect(grip).toHaveAttribute('aria-valuenow', '324');
	await page.keyboard.press('Home');
	expect((await box(part(page, 'panel'))).width).toBe(292);
	await page.keyboard.press('End');
	expect((await box(part(page, 'panel'))).width).toBe(480);
	expect((await heard(page)).filter((said) => !said.startsWith('panel'))).toEqual([]);
	await expectNoAxeViolations(page, 'splitter');

	await open(page, 1440, 900, { panel: 340, dir: 'rtl' });
	await grip.press('ArrowRight');
	await expect(grip).toHaveAttribute('aria-valuenow', '356');

	// A width alone is fixed, one column has nothing to resize, and the picture keeps its share.
	await open(page, 1440, 900, { panel: 420, fixed: 1 });
	expect((await box(part(page, 'panel'))).width).toBe(420);
	await expect(grip).toHaveCount(0);
	await open(page, 390, 844, { panel: 340 });
	await expect(grip).toHaveCount(0);
	await open(page, 700, 800, { panel: 480, below: 600 });
	expect((await box(part(page, 'stage'))).width).toBeGreaterThan(240);
	expect(await scrolls(page)).toBe(false);
});

test('resizing and hiding run no animation, whatever the motion policy', async ({ page }) => {
	for (const motion of ['system', 'reduced', 'none']) {
		await open(page, 1440, 900, { panel: 340, motion });
		await settled(part(page, 'stage-media'));
		const moving = await page.evaluate(async () => {
			const root = document.querySelector('[data-knead="review-desk"]')!;
			const seen = () =>
				root
					.getAnimations({ subtree: true })
					.filter((run) =>
						(run.effect as KeyframeEffect).target?.matches(
							'[data-part], [data-knead="review-desk"]'
						)
					).length;
			const grip = document.querySelector<HTMLElement>('[role="separator"]')!;
			grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
			await new Promise(requestAnimationFrame);
			const resized = seen();
			window.kneadReviewHide(['panel', 'strip']);
			await new Promise(requestAnimationFrame);
			return resized + seen();
		});
		expect(moving, motion).toBe(0);
	}
});

test('hiding the panel keeps what was typed and moves the keyboard to the picture', async ({
	page
}) => {
	await open(page, 1440, 900, { panel: 340, saves: 'held' });
	const note = page.getByRole('textbox', { name: 'Note' });
	await note.fill('Look at the sky');
	const before = await box(part(page, 'stage'));
	await page.evaluate(() => window.kneadReviewHide(['panel']));
	await expect(part(page, 'panel')).toBeHidden();
	await expect(splitter(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Skip to answers' })).toHaveCount(0);
	await expect(part(page, 'stage')).toBeFocused();
	expect((await box(part(page, 'stage'))).width).toBeGreaterThan(before.width + 300);
	// A failed save is never hidden with it.
	await page.keyboard.press('3');
	await page.evaluate(() => window.kneadReview.settle('failed'));
	await expect(page.getByRole('alert')).toContainText('Not saved');
	await expect(page.getByRole('alert')).toBeVisible();
	await page.evaluate(() => window.kneadReviewHide([]));
	await expect(note).toHaveValue('Look at the sky');
	await expect(page.getByRole('alert')).toHaveCount(1);

	await splitter(page).focus();
	await page.evaluate(() => window.kneadReviewHide(['panel', 'strip']));
	await expect(part(page, 'stage')).toBeFocused();
	const alone = await box(part(page, 'stage'));
	expect(alone.y + alone.height).toBeGreaterThan(860);
	await page.evaluate(() => window.kneadReviewHide(['strip']));
	const beside = await box(part(page, 'stage'));
	const panel = await box(part(page, 'panel'));
	expect(beside.y + beside.height).toBeCloseTo(panel.y + panel.height, 0);
});

test('a pinned heading stays put while the answers scroll under it', async ({ page }) => {
	for (const [width, height] of [
		[1440, 520],
		[390, 460]
	]) {
		await open(page, width, height, { with: 'top' });
		const heading = page.getByRole('heading', { name: 'Your ratings' });
		const at = await box(heading);
		const view = page.getByRole('region', { name: 'Your review' });
		await view.evaluate((element) => (element.scrollTop = element.scrollHeight));
		expect(await view.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
		expect(await box(heading)).toEqual(at);
		// It stands in for the template's own.
		await expect(page.getByRole('heading', { name: 'Your review' })).toHaveCount(0);
	}
});

test('answers that scroll themselves can open past the panel, unclipped', async ({ page }) => {
	for (const [width, height, edges] of [
		[1440, 900, 'cards'],
		[1440, 900, 'flush'],
		[390, 844, 'cards'],
		[390, 844, 'flush']
	] as const) {
		await open(page, width, height, { with: 'own', edges });
		await page.getByRole('button', { name: 'Reasons' }).click();
		const list = page.getByTestId('reasons');
		// Every corner is really on top, which a clip or another layer would prevent.
		const covered = await list.evaluate((element) => {
			const { left, right, top, bottom } = element.getBoundingClientRect();
			return [
				[left + 14, top + 14],
				[right - 14, top + 14],
				[left + 14, bottom - 14],
				[right - 14, bottom - 14]
			].filter(([x, y]) => !element.contains(document.elementFromPoint(x, y))).length;
		});
		expect(covered, `${width} ${edges}`).toBe(0);
		const [opened, panel] = [await box(list), await box(part(page, 'panel'))];
		if (width > 1000) expect(opened.x).toBeLessThan(panel.x);
		else expect(opened.y).toBeLessThan(panel.y);
		expect(await scrolls(page)).toBe(false);
	}
	await page.getByRole('button', { name: 'Skip to answers' }).press('Enter');
	await expect(page.getByRole('region', { name: 'Your review' })).toBeFocused();
});

test('the app picks the width where the panel goes below', async ({ page }) => {
	const layout = (name: string) => expect(desk(page)).toHaveAttribute('data-layout', name);
	await open(page, 959, 800);
	await layout('column');
	await open(page, 960, 800);
	await layout('wide');
	await open(page, 800, 800, { below: 800 });
	await layout('wide');
	await open(page, 799, 800, { below: 800 });
	await layout('column');
	await open(page, 390, 800, { below: 0 });
	await layout('wide');
	await open(page, 1748, 1000, { below: 'Infinity' });
	await layout('column');
});

test('`fill` takes its parent’s height and never scrolls the page, however short', async ({
	page
}) => {
	// Thirty page loads.
	test.slow();
	for (const edges of ['cards', 'flush'])
		for (const [width, height] of [
			[1440, 900],
			[1200, 300],
			[844, 390],
			[390, 844],
			[390, 300]
		])
			for (const view of ['list', 'item', 'gallery']) {
				const at = `${edges} ${width}x${height} ${view}`;
				await open(page, width, height, { view, edges });
				expect((await box(desk(page))).height, at).toBe(height);
				expect(await scrolls(page), at).toBe(false);
				if (view !== 'item') continue;
				// What doesn't fit is still reached, inside the frame.
				const next = page.getByRole('button', { name: 'Next' });
				await next.scrollIntoViewIfNeeded();
				const shown = await box(next);
				expect(shown.y + shown.height, at).toBeLessThanOrEqual(height);
				expect(await scrolls(page), at).toBe(false);
			}
});

test('flush edges meet, without cards, and cards stay the default', async ({ page }) => {
	const look = (name: string) =>
		part(page, name).evaluate((element) => {
			const style = getComputedStyle(element);
			return [style.borderTopLeftRadius, style.boxShadow, style.marginTop];
		});
	await open(page, 1440, 900, { edges: 'flush', hide: 'header' });
	const [stage, strip, panel] = await Promise.all(
		['stage', 'strip', 'panel'].map((name) => box(part(page, name)))
	);
	expect([stage.x, stage.y]).toEqual([0, 0]);
	expect(stage.x + stage.width).toBe(panel.x);
	expect(stage.y + stage.height).toBe(strip.y);
	expect([panel.x + panel.width, panel.y + panel.height]).toEqual([1440, 900]);
	for (const name of ['stage', 'strip', 'panel', 'answers'])
		expect(await look(name), name).toEqual(['0px', 'none', '0px']);
	// The list is a page of its own, so it keeps its margins.
	await open(page, 1440, 900, { edges: 'flush', view: 'list' });
	expect((await box(page.getByRole('heading', { level: 1 }))).x).toBeGreaterThan(100);
	await open(page, 1440, 900);
	expect((await look('stage'))[0]).not.toBe('0px');
});

test('pieces the app shows itself can be left out', async ({ page }) => {
	await open(page, 1440, 900, { hide: 'header,galleryButton,actions,doneMarks' });
	await expect(part(page, 'header')).toHaveCount(0);
	await expect(part(page, 'actions')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Open gallery' })).toHaveCount(0);
	await expect(thumbnail(page, 1)).toHaveAttribute('aria-label', 'Picture 1, done');
	await expect(thumbnail(page, 1).locator('.tick')).toHaveCount(0);
	await expect(part(page, 'stage')).toHaveAttribute('aria-label', 'Picture 4 of 8');

	// Without the save state, Next fills the row and Undo comes last, on screen and by Tab.
	await open(page, 1440, 900, { hide: 'save' });
	await expect(part(page, 'save')).toHaveCount(0);
	const [previous, next, undo] = await Promise.all(
		['Previous', 'Next', 'Undo'].map((name) =>
			box(part(page, 'actions').getByRole('button', { name }))
		)
	);
	expect(next.x).toBeGreaterThan(previous.x);
	expect(undo.x).toBeGreaterThan(next.x);
	expect(next.width).toBeGreaterThan(150);

	// The header holds a phone's Details button, so without one they follow the answers.
	await open(page, 390, 844, { hide: 'header' });
	await expect(part(page, 'answers').getByText('Drawn for this page')).toBeAttached();
	await open(page, 390, 844, { hide: 'header', view: 'list' });
	await page.getByRole('button', { name: /^Ridge at dawn/ }).click();
	await expect(part(page, 'stage')).toBeFocused();
});

test('Back can be a link, which the template leaves to the browser', async ({ page }) => {
	await open(page, 1440, 900, { with: 'back' });
	const back = page.getByRole('link', { name: 'Back to the list' });
	expect(await box(back)).toMatchObject({ width: 44, height: 44 });
	await back.press('Enter');
	await expect(page).toHaveURL(/#inbox$/);
	expect(await heard(page)).toEqual([]);
	await expect(desk(page)).toHaveAttribute('data-view', 'item');
	// Leaving the gallery is not leaving the item, so that stays a button.
	await open(page, 1440, 900, { with: 'back', view: 'gallery' });
	await expect(page.getByRole('button', { name: 'Close gallery' })).toBeVisible();
});

test('tools go on both sides, wrap before they are cut off, and can show in one column', async ({
	page
}) => {
	await open(page, 1440, 900, { with: 'after' });
	const film = await box(page.getByRole('region', { name: 'Items' }));
	expect((await box(part(page, 'tools'))).x).toBeLessThan(film.x);
	expect((await box(part(page, 'tools-after'))).x).toBeGreaterThanOrEqual(film.x + film.width);
	await page.getByRole('button', { name: 'Download' }).click();
	expect(await heard(page)).toEqual(['Download']);
	const inside = async (width: number) => {
		const strip = await box(part(page, 'strip'));
		expect(strip.x + strip.width).toBeLessThanOrEqual(width);
		for (const button of await part(page, 'strip').locator('[data-knead="button"]').all()) {
			const at = await box(button);
			expect(at.x).toBeGreaterThanOrEqual(strip.x);
			expect(at.x + at.width).toBeLessThanOrEqual(strip.x + strip.width);
			expect(at.y + at.height).toBeLessThanOrEqual(strip.y + strip.height);
		}
		expect((await box(page.getByRole('region', { name: 'Items' }))).width).toBeGreaterThan(100);
	};
	await open(page, 700, 700, { with: 'after', below: 0, panel: 360, fixed: 1 });
	await inside(700);
	const [before, after] = [await box(part(page, 'tools')), await box(part(page, 'tools-after'))];
	expect(after.y).toBeGreaterThanOrEqual(before.y + before.height);

	await open(page, 390, 844, { with: 'after' });
	await expect(part(page, 'tools')).toHaveCount(0);
	await expect(part(page, 'tools-after')).toHaveCount(0);
	await open(page, 390, 844, { with: 'tools,after' });
	await expect(part(page, 'tools')).toBeVisible();
	await inside(390);
	await open(page, 320, 700, { with: 'tools,after' });
	await inside(320);
	expect(await scrolls(page)).toBe(false);
});

test('the thumbnails are one Tab stop, with arrows, Home and End', async ({ page }) => {
	for (const width of [1440, 390]) {
		await open(page, width, 844);
		await thumbnail(page, 4).focus();
		await expect(part(page, 'strip').locator('.film [tabindex="0"]')).toHaveCount(1);
		await page.keyboard.press('ArrowRight');
		await expect(thumbnail(page, 5)).toBeFocused();
		await expect(thumbnail(page, 5)).toHaveAttribute('aria-current', 'true');
		await page.keyboard.press('End');
		await expect(thumbnail(page, 8)).toBeFocused();
		await expect(thumbnail(page, 8)).toBeInViewport();
		// The ends stay put, and the app's own arrows don't also move.
		await page.keyboard.press('ArrowRight');
		await expect(thumbnail(page, 8)).toBeFocused();
		await expect(desk(page)).toHaveAttribute('data-view', 'item');
		await page.keyboard.press('Home');
		await expect(thumbnail(page, 1)).toBeFocused();
		expect(await heard(page)).toEqual([]);
		await page.keyboard.press('Tab');
		await expect(part(page, 'strip').locator(':focus')).toHaveCount(0);
		await page.keyboard.press('Shift+Tab');
		await expect(thumbnail(page, 1)).toBeFocused();
	}
	await open(page, 1440, 900, { dir: 'rtl' });
	await thumbnail(page, 4).press('ArrowLeft');
	await expect(thumbnail(page, 5)).toBeFocused();
	// Moving another way leaves focus where it is.
	await part(page, 'stage').focus();
	await page.keyboard.press('ArrowRight');
	await expect(part(page, 'stage')).toBeFocused();
});

test('in `fill` a vertical wheel moves the thumbnails sideways, except with Ctrl', async ({
	page
}) => {
	await openWindow(page, 1000, 700);
	const film = page.getByRole('region', { name: 'Items' });
	await film.hover();
	const left = () => film.evaluate((element) => element.scrollLeft);
	const from = await left();
	await page.mouse.wheel(0, 240);
	await expect.poll(left).toBe(from + 240);
	const wheel = (init: { deltaX?: number; deltaY?: number; ctrlKey?: boolean }) =>
		film.evaluate(
			(element, options) =>
				element.dispatchEvent(
					new WheelEvent('wheel', { bubbles: true, cancelable: true, ...options })
				),
			init
		);
	expect(await wheel({ deltaY: 120, ctrlKey: true }), 'zoom is not prevented').toBe(true);
	expect(await left()).toBe(from + 240);
	await film.evaluate((element) => (element.scrollLeft = element.scrollWidth));
	expect(await wheel({ deltaY: 120 }), 'the end lets go').toBe(true);
	// Last, because Safari scrolls for a made-up sideways wheel too.
	expect(await wheel({ deltaX: 120, deltaY: 10 }), 'sideways is the browser’s').toBe(true);

	// Anywhere else the page may want the wheel.
	await open(page, 390, 844, { fit: 'host' });
	expect(await wheel({ deltaY: 120 })).toBe(true);
});

test('a word breaks only when it can’t fit on a line of its own', async ({ page }) => {
	const lines = (title: string) =>
		page.getByRole('heading', { level: 1 }).evaluate((element, words) => {
			const node = element.firstChild!;
			return words.split(' ').map((word) => {
				const range = document.createRange();
				const start = node.textContent!.indexOf(word);
				range.setStart(node, start);
				range.setEnd(node, start + word.length);
				return range.getClientRects().length;
			});
		}, title);
	const plain = 'Reviewing extraordinarily straightforward photographs';
	await open(page, 390, 844, { title: plain });
	expect(await lines(plain)).toEqual([1, 1, 1, 1]);
	const long = `Short ${'unbroken'.repeat(12)}`;
	await open(page, 390, 844, { title: long });
	expect((await lines(long))[1]).toBeGreaterThan(1);
	expect(await scrolls(page)).toBe(false);
});

test('list rows can be links, carry buttons and sit under a search field', async ({ page }) => {
	for (const width of [1440, 390]) {
		await open(page, width, 844, { view: 'list', with: 'links,rows,search' });
		const search = page.getByRole('textbox', { name: 'Search' });
		expect((await box(search)).y).toBeLessThan((await box(part(page, 'filters'))).y);
		const row = page.getByRole('link', { name: /^Harbor loop/ });
		await expect(row).toHaveAttribute('href', '#walk-harbor');
		// A button of the row's own is beside the link, never inside it.
		await expect(row.getByRole('button')).toHaveCount(0);
		await page.getByRole('button', { name: 'File' }).first().click();
		expect(await heard(page)).toEqual(['file:harbor']);
		await expect(page).not.toHaveURL(/#walk/);
		await row.press('Enter');
		await expect(page).toHaveURL(/#walk-harbor$/);
		await expect(desk(page)).toHaveAttribute('data-view', 'list');
		expect(await scrolls(page)).toBe(false);
		await expectNoAxeViolations(page, `list options ${width}`);
		// Choosing rows turns them back into checkboxes.
		await page.getByRole('button', { name: 'Select', exact: true }).click();
		await expect(page.getByRole('checkbox', { name: /^Harbor loop/ })).toBeVisible();
		await expect(page.getByRole('button', { name: 'File', exact: true })).toHaveCount(0);
	}
	// With `onopen` too, a plain click opens in place and Ctrl leaves the address to the browser.
	await open(page, 1440, 844, { view: 'list', with: 'opens' });
	const row = page.getByRole('link', { name: /^Ridge at dawn/ });
	expect(
		await row.evaluate((element) => {
			const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
			document.addEventListener('click', (event) => event.preventDefault(), { once: true });
			element.dispatchEvent(click);
			return window.kneadReview.heard();
		})
	).toEqual([]);
	await row.click();
	expect(await heard(page)).toEqual(['open:ridge']);
	await expect(desk(page)).toHaveAttribute('data-view', 'item');
	await page.getByRole('button', { name: 'Back to the list' }).click();
	await expect(row).toBeFocused();
});

test('the finished view has room above its title', async ({ page }) => {
	await open(page, 1440, 900, { view: 'finished', with: 'finished' });
	const above = await box(page.getByTestId('finished-top'));
	const title = await box(page.getByRole('heading', { level: 1 }));
	expect(above.y + above.height).toBeLessThanOrEqual(title.y);
});

test('the real desk’s frame needs no reach into the template’s parts', () => {
	const source = readFileSync(
		new URL('../../web/pages/consumer/review-desk-window/+page.svelte', import.meta.url),
		'utf8'
	);
	expect(source).not.toMatch(/data-(part|knead|item|action|layout)|scroll-viewport|!important/);
	expect(source.match(/<style>[\s\S]*/)![0].match(/:global\((?!html|body|svg)/)).toBeNull();
});

test('a whole desk in a window: side by side to 801px, one column under it', async ({ page }) => {
	const errors = watchErrors(page);
	for (const [width, height, layout] of [
		[1440, 900, 'wide'],
		[1000, 700, 'wide'],
		[801, 420, 'wide'],
		[800, 700, 'column'],
		[390, 844, 'column'],
		[390, 420, 'column']
	] as const) {
		await openWindow(page, width, height, 'motion=none');
		await expect(desk(page)).toHaveAttribute('data-layout', layout);
		expect(await scrolls(page), `${width}x${height}`).toBe(false);
		const frame = await box(desk(page));
		expect(frame.y + frame.height).toBeCloseTo(height, 0);
		expect(frame.x + frame.width).toBe(width);
		await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
		await expect(page.getByRole('button', { name: 'Dismiss' })).toBeVisible();
		await expect(splitter(page)).toHaveCount(layout === 'wide' ? 1 : 0);
		await expect(part(page, 'actions')).toHaveCount(layout === 'wide' ? 1 : 0);
		expect((await box(thumbnail(page, 4))).width).toBe(40);
		await page.getByRole('button', { name: 'Reasons' }).click();
		await expect(page.getByRole('group', { name: 'Reasons' })).toBeVisible();
	}
	expect(errors).toEqual([]);
});

test('a whole desk in a window: its keys, its splitter, the contact sheet and focus', async ({
	page
}) => {
	await openWindow(page, 1440, 900, 'motion=none');
	const counter = page.locator('header');
	// The app's own arrows ignore `defaultPrevented`; one press still moves one picture.
	await thumbnail(page, 4).press('ArrowRight');
	await expect(counter).toContainText('5 of 40');
	await splitter(page).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(counter).toContainText('5 of 40');
	await expect(page.locator('.window')).toHaveAttribute('data-kept', '356');
	await part(page, 'stage').focus();
	await page.keyboard.press('ArrowRight');
	await expect(counter).toContainText('6 of 40');

	const note = page.getByRole('textbox', { name: 'Note' });
	await note.fill('Keep this');
	await part(page, 'stage').focus();
	await page.keyboard.press('d');
	await expect(part(page, 'panel')).toBeHidden();
	await expect(thumbnail(page, 6)).toBeVisible();
	expect((await box(part(page, 'stage'))).width).toBe(1440);
	await page.keyboard.press('d');
	await expect(note).toHaveValue('Keep this');
	await page.keyboard.press('e');
	await expect(part(page, 'strip')).toBeHidden();
	await page.getByRole('button', { name: 'Inspect Picture 2', exact: true }).click();
	await expect(counter).toContainText('2 of 40');
	await expect(part(page, 'panel')).toBeVisible();
});

test('axe finds nothing on the desk in a window, light and dark', async ({ page }) => {
	for (const mode of ['light', 'dark'])
		for (const [width, height] of [
			[1440, 900],
			[390, 844]
		]) {
			await openWindow(page, width, height, `motion=none&mode=${mode}`);
			await expectNoAxeViolations(page, `window ${mode} ${width}`);
		}
});
