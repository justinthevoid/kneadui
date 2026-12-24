// Dialog at page size, growing from the element that opened it and returning to it.
import { expect, test, type Page } from '@playwright/test';
import {
	expectClearOfInset,
	expectMotion,
	expectNoAxeViolations,
	openPart,
	runningOnOpen,
	settled,
	watchErrors
} from './part-harness';

const surfaceSelector = '[data-knead="dialog"][data-size="page"] > [data-part="surface"]';
const surface = (page: Page) => page.locator(surfaceSelector);
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Tile detail' });
const tile = (page: Page, name = 'Listening') =>
	page.getByRole('button', { name: `${name} tile`, exact: true });
/** Presses an owner control from inside the page, past any modal. */
const owner = (page: Page, name: string) =>
	page
		.getByRole('button', { name, exact: true, includeHidden: true })
		.evaluate((button: HTMLButtonElement) => button.click());

interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}
interface Held {
	count: number;
	duration: number;
	box: Box;
	opacity: number;
}

/**
 * Presses `button` (by its text) or Escape, then holds the surface's move `at` milliseconds in, all
 * before the next frame, so what it reads doesn't depend on the machine's speed. `ending` first
 * takes the move under way to its end, in the same frame.
 */
function hold(page: Page, press: string, at: number, ending = false): Promise<Held> {
	return page.evaluate(
		async ({ press, at, ending, surfaceSelector }) => {
			if (ending) {
				for (const move of document.querySelector(surfaceSelector)!.getAnimations()) move.finish();
			}
			if (press === 'Escape') {
				document.activeElement!.dispatchEvent(
					new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
				);
			} else {
				[...document.querySelectorAll('button')]
					.find((element) => element.textContent?.trim() === press)!
					.click();
			}
			// Svelte's own flush, before a frame has moved anything.
			for (let turn = 0; turn < 20; turn++) await Promise.resolve();
			const element = document.querySelector(surfaceSelector)!;
			const moves = element.getAnimations();
			for (const move of moves) {
				move.pause();
				move.currentTime = at;
			}
			const { x, y, width, height } = element.getBoundingClientRect();
			return {
				count: moves.length,
				duration: Number(moves[0]?.effect?.getComputedTiming().duration ?? 0),
				box: { x, y, width, height },
				opacity: Number(getComputedStyle(element).opacity)
			};
		},
		{ press, at, ending, surfaceSelector }
	);
}

/** Lets a held move carry on. */
const release = (page: Page) =>
	surface(page).evaluate((element) => element.getAnimations().forEach((move) => move.play()));

const boxOf = (page: Page, name = 'Listening') =>
	tile(page, name).evaluate((element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		return { x, y, width, height };
	});

function expectBox(actual: Box, expected: Box, within = 2) {
	for (const key of ['x', 'y', 'width', 'height'] as const) {
		expect(Math.abs(actual[key] - expected[key]), key).toBeLessThanOrEqual(within);
	}
}

/** Nothing of the dialog is left, and the page works again. */
async function expectGone(page: Page) {
	await expect(surface(page)).toHaveCount(0);
	await expect(page.locator('[data-part="scrim"]')).toHaveCount(0);
	await expect
		.poll(() =>
			page.evaluate(() => [
				document.documentElement.style.overflow,
				getComputedStyle(document.body).pointerEvents
			])
		)
		.toEqual(['', 'auto']);
}

test('page size is 1120 by 760, less in a small frame, and clear of the inset', async ({
	page
}) => {
	for (const [width, height, inset, expected] of [
		[1748, 1014, 112, [1120, 760]],
		[1280, 700, 112, [1120, 556]],
		[390, 844, 112, [358, 700]]
	] as const) {
		await page.setViewportSize({ width, height });
		await openPart(page, 'dialog', { host: 'chatgpt' });
		await tile(page).click();
		await settled(surface(page));
		const box = (await surface(page).boundingBox())!;
		expect([Math.round(box.width), Math.round(box.height)]).toEqual(expected);
		await expectClearOfInset(page, surface(page), inset);
		await expectNoAxeViolations(page, `page size at ${width}`);
	}
});

test('it grows from its tile on the spring and returns to it, with focus moved at once', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await tile(page).focus();
	const from = await boxOf(page);

	const start = await hold(page, 'Listening tile', 0);
	expect(start).toMatchObject({ count: 1, duration: 420, opacity: 0 });
	expectBox(start.box, from);
	// The move is still held at its first frame, and focus is already in the panel.
	await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused();
	await release(page);
	await settled(surface(page));
	expect((await surface(page).boundingBox())!.width).toBe(1120);

	const end = await hold(page, 'Escape', 239.9);
	expect(end).toMatchObject({ count: 1, duration: 240 });
	expectBox(end.box, await boxOf(page));
	expect(end.opacity).toBeLessThan(0.05);
	// Still returning: focus is back, the close is reported and the panel is out of reach.
	await expect(surface(page)).toHaveCount(1);
	await expect(tile(page)).toBeFocused();
	await expect(page.getByTestId('closes')).toHaveText('escape');
	const panel = page.locator('[data-knead="dialog"][data-size="page"]');
	await expect(panel).toHaveJSProperty('inert', true);
	await expect(panel).not.toHaveAttribute('aria-modal');
	await release(page);
	await expectGone(page);
	await expect(tile(page)).toBeFocused();
	expect(errors).toEqual([]);
});

test('closing midway returns from where the panel is, and reopening turns it back', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await tile(page).focus();
	const opening = await hold(page, 'Listening tile', 60);
	expect(opening.box.width).toBeLessThan(1100);
	await dialog(page).getByRole('button', { name: 'Close' }).focus();

	const closing = await hold(page, 'Escape', 0);
	expect(closing.count).toBe(1);
	expectBox(closing.box, opening.box);
	expect(Math.abs(closing.opacity - opening.opacity)).toBeLessThan(0.02);
	await expect(tile(page)).toBeFocused();

	const later = await hold(page, 'Listening tile', 0);
	expect(later.count).toBe(1);
	expectBox(later.box, closing.box);
	await expect(dialog(page)).toBeVisible();
	await release(page);
	await settled(surface(page));
	expect((await surface(page).boundingBox())!.width).toBe(1120);
	// Open again in full: modal, trapped, and closable.
	await expect(dialog(page)).toHaveAttribute('aria-modal', 'true');
	await expect.poll(() => dialog(page).evaluate((el) => el.matches(':focus-within'))).toBe(true);
	await page.keyboard.press('Escape');
	await expectGone(page);
	await expect(tile(page)).toBeFocused();
	await expect(page.getByTestId('closes')).toHaveText('escape,escape');
	expect(errors).toEqual([]);
});

test('closing in the frame an opening ends returns a solid panel', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await hold(page, 'Listening tile', 60);
	const closing = await hold(page, 'Owner closes tile', 0, true);
	expect(closing).toMatchObject({ count: 1, duration: 240, opacity: 1 });
	expect(closing.box.width).toBe(1120);
	await release(page);
	await expectGone(page);
});

test('opening another tile while the first is returning grows from the new one', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await tile(page).click();
	await settled(surface(page));
	await hold(page, 'Escape', 60);
	const next = await hold(page, 'Projects tile', 0);
	expect(next.count).toBe(1);
	expectBox(next.box, await boxOf(page, 'Projects'));
	await release(page);
	await settled(surface(page));
	await expect(page.getByTestId('tile-name')).toHaveText('Projects');
	await page.keyboard.press('Escape');
	await expectGone(page);
	await expect(tile(page, 'Projects')).toBeFocused();
});

for (const policy of ['reduced', 'none'] as const) {
	test(`a change to ${policy} mid-move lands on the final state both ways`, async ({ page }) => {
		await openPart(page, 'dialog', { host: 'chatgpt' });
		await hold(page, 'Listening tile', 60);
		await owner(page, `Motion ${policy}`);
		await settled(surface(page));
		const box = (await surface(page).boundingBox())!;
		expect(box.width).toBe(1120);
		await expect(surface(page)).toHaveCSS('opacity', '1');

		await openPart(page, 'dialog', { host: 'chatgpt' });
		await tile(page).click();
		await settled(surface(page));
		await hold(page, 'Escape', 60);
		await expect(surface(page)).toHaveCount(1);
		await owner(page, `Motion ${policy}`);
		await expectGone(page);
	});
}

test('an origin that is removed or hidden leaves the usual entrance and exit', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt' });
	const outside = page.getByRole('button', { name: 'Open listening from elsewhere' });

	// Removed while open: closing is immediate, and focus goes back to what had it.
	await outside.click();
	await settled(surface(page));
	await owner(page, 'Toggle tiles');
	await owner(page, 'Owner closes tile');
	expect(await surface(page).count()).toBe(0);
	await expectGone(page);
	await expect(outside).toBeFocused();

	// Removed or hidden before opening: the usual entrance, near its resting size from the start.
	for (const control of ['', 'Hide tiles']) {
		if (control) {
			await owner(page, 'Toggle tiles');
			await owner(page, control);
		}
		const start = await hold(page, 'Open listening from elsewhere', 0);
		expect(start).toMatchObject({ count: 1, duration: 240 });
		expect(Math.round(start.box.width)).toBe(Math.round(1120 * 0.98));
		await release(page);
		await settled(surface(page));
		await owner(page, 'Owner closes tile');
		expect(await surface(page).count()).toBe(0);
		await expect(outside).toBeFocused();
	}
});

test('closing under a modal that is still open inside is immediate, and focus gets out', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await tile(page).click();
	await settled(surface(page));
	await dialog(page).getByRole('button', { name: 'Open a dialog inside' }).click();
	await expect(page.getByRole('dialog', { name: 'Inside the tile' })).toBeVisible();
	await owner(page, 'Owner closes tile');
	expect(await surface(page).count()).toBe(0);
	await expectGone(page);
	await expect(tile(page)).toBeFocused();
});

test('an origin that did not hold focus still receives it on closing', async ({ page }) => {
	await openPart(page, 'dialog', { host: 'chatgpt' });
	await page.getByRole('button', { name: 'Open listening from elsewhere' }).click();
	await settled(surface(page));
	await page.keyboard.press('Escape');
	await expect(tile(page)).toBeFocused();
	await expectGone(page);
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`opening and closing follow the ${motion} policy`, async ({ page }) => {
		await openPart(page, 'dialog', { host: 'chatgpt', motion });
		expectMotion(motion, await runningOnOpen(page, 'Listening tile', surfaceSelector));
		await settled(surface(page));
		expectMotion(motion, await runningOnOpen(page, 'Owner closes tile', surfaceSelector));
		await expectGone(page);
		await expect(tile(page)).toBeFocused();
	});
}

test('it stays inline, without a move, where the host allows no floating panels', async ({
	page
}) => {
	await openPart(page, 'dialog', { host: 'claude-fullscreen' });
	await tile(page).click();
	const region = page.getByRole('region', { name: 'Tile detail' });
	await expect(region).toBeFocused();
	await expect(region).toHaveAttribute('data-placement', 'inline');
	expect(await surface(page).evaluate((el) => el.getAnimations().length)).toBe(0);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.keyboard.press('Escape');
	expect(await region.count()).toBe(0);
	await expect(tile(page)).toBeFocused();
});

test('losing floating panels or being removed mid-return leaves nothing behind', async ({
	page
}) => {
	const errors = watchErrors(page);
	for (const control of ['Toggle floating capability', 'Toggle tiles']) {
		await openPart(page, 'dialog', { host: 'chatgpt' });
		await tile(page).click();
		await settled(surface(page));
		await hold(page, 'Escape', 60);
		await owner(page, control);
		// Losing the origin does not stop a return already under way; losing the panel's place does.
		if (control === 'Toggle tiles') await release(page);
		await expectGone(page);
		await expect(page.getByRole('region', { name: 'Tile detail' })).toHaveCount(0);
	}
	expect(errors).toEqual([]);
});
