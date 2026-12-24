// WidgetBoard's edit mode on its consumer page, with real mouse, touch and keyboard
// input: entering, moving a widget, leaving, motion policy and haptics.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { expectNoAxeViolations, watchErrors } from './part-harness';

type Motion = 'system' | 'reduced' | 'none';
interface EditPage {
	kneadBoard: {
		edit(on: boolean): void;
		move(to: Motion): void;
		intents: { kind: string; id: string; layout: { formFactor: string; order: string[] } }[];
	};
	kneadHostStub: { calls: { action: string; args: unknown[] }[]; port: { bottomInset: number } };
}

const evidence = path.resolve(import.meta.dirname, '../../test-results/widget-board');
const root = (page: Page) => page.locator('[data-knead="widget-board"]');
const board = (page: Page) => root(page).locator('[data-board]');
const slot = (page: Page, id: string) => root(page).locator(`[data-board-slot="${id}"]`);
const body = (page: Page, id: string) => slot(page, id).locator('[data-board-body]');
const tile = (page: Page, id: string) => root(page).locator(`[data-board-tile="${id}"]`);
const editButton = (page: Page) =>
	page.getByRole('button', { name: 'Edit home: move and resize widgets' });
const done = (page: Page) => page.getByRole('button', { name: 'Done', exact: true });

const wideOrder = ['weather', 'projects', 'today', 'machines', 'earlier'];

async function open(page: Page, query: Record<string, string> = {}, size = [1748, 1014]) {
	const errors = watchErrors(page);
	await page.setViewportSize({ width: size[0], height: size[1] });
	const params = new URLSearchParams({
		host: 'chatgpt',
		width: String(size[0]),
		height: String(size[1]),
		edit: 'on',
		motion: 'none',
		...query
	});
	await page.goto(`/consumer/widget-board?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(editButton(page).or(done(page))).toBeEnabled();
	return errors;
}

/** The widgets in reading order, by where they rest rather than by the document. */
const order = (page: Page) =>
	root(page)
		.locator('[data-board-slot]')
		.evaluateAll((nodes) =>
			(nodes as HTMLElement[])
				.sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)
				.map((node) => node.dataset.boardSlot)
		);
const intents = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as EditPage).kneadBoard.intents.map(({ kind, id, layout }) => ({
			kind,
			id,
			order: [...layout.order]
		}))
	);
const haptics = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as EditPage).kneadHostStub.calls
			.filter((call) => call.action === 'haptic')
			.map((call) => call.args[0])
	);
const setEditing = (page: Page, on: boolean) =>
	page.evaluate((value) => (window as unknown as EditPage).kneadBoard.edit(value), on);
const setMotion = (page: Page, to: Motion) =>
	page.evaluate((value) => (window as unknown as EditPage).kneadBoard.move(value), to);
const editing = (page: Page, on: boolean) =>
	on
		? expect(root(page)).toHaveAttribute('data-editing', 'true')
		: expect(root(page)).not.toHaveAttribute('data-editing');

/** The middle of a widget's place. */
async function middle(page: Page, id: string) {
	const box = (await slot(page, id).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
/** Presses a widget and moves the mouse far enough to lift it. */
async function lift(page: Page, id: string) {
	const from = await middle(page, id);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 5, from.y);
	await expect(slot(page, id)).not.toHaveAttribute('data-lifted');
	await page.mouse.move(from.x + 12, from.y + 4, { steps: 2 });
	await expect(slot(page, id)).toHaveAttribute('data-lifted', 'true');
	return from;
}
async function over(page: Page, id: string) {
	const to = await middle(page, id);
	await page.mouse.move(to.x, to.y, { steps: 4 });
	return to;
}
/** How far the held widget's middle is from the pointer that picked it up by the middle. */
async function offPointer(page: Page, id: string, at: { x: number; y: number }) {
	const box = (await body(page, id).boundingBox())!;
	return Math.hypot(box.x + box.width / 2 - at.x, box.y + box.height / 2 - at.y);
}
/** Script animations running on the slots and bodies, by widget. */
const running = (page: Page) =>
	board(page).evaluate((element) => {
		const list = (selector: string) =>
			[...element.querySelectorAll<HTMLElement>(selector)].flatMap((node) =>
				node
					.getAnimations()
					.filter((run) => !(run instanceof CSSTransition) && run.playState === 'running')
					.map((run) => {
						const effect = run.effect as KeyframeEffect;
						const { duration, iterations } = effect.getTiming();
						return {
							id: node.closest<HTMLElement>('[data-board-slot]')!.dataset.boardSlot!,
							duration,
							endless: iterations === Infinity,
							moves: effect
								.getKeyframes()
								.some((frame) => 'transform' in frame || 'rotate' in frame || 'translate' in frame)
						};
					})
			);
		return { slots: list('[data-board-slot]'), bodies: list('[data-board-body]') };
	});
const pageOverflow = (page: Page) =>
	page.evaluate(() => {
		const html = document.documentElement;
		return [html.scrollWidth - html.clientWidth, html.scrollHeight - html.clientHeight];
	});

test.beforeAll(() => {
	mkdirSync(evidence, { recursive: true });
});

test('a board without onlayout offers no edit mode, by button or by long-press', async ({
	page
}) => {
	await page.setViewportSize({ width: 1748, height: 1014 });
	await page.goto('/consumer/widget-board?motion=none&editing=on');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(tile(page, 'weather')).toBeVisible();
	await expect(editButton(page)).toHaveCount(0);
	await editing(page, false);
	const at = await middle(page, 'weather');
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await editing(page, false);
	await page.mouse.up();
	await expect(page.getByRole('dialog', { name: 'Opened' })).toBeVisible();
});

test('the Edit button and the app both enter edit mode; the lead is marked and nothing opens', async ({
	page
}) => {
	const errors = await open(page);
	const button = await editButton(page).boundingBox();
	const top = (await board(page).boundingBox())!;
	await editButton(page).click();
	await editing(page, true);
	await expect(root(page).locator('[data-part="edit-hint"]')).toHaveText(
		'Drag to move · pick S, M or L · Needs you stays first'
	);
	await expect(root(page).locator('[data-board-pinned]')).toHaveText('Stays first');
	// The board doesn't move when the header's controls change.
	expect(await board(page).boundingBox()).toEqual(top);
	expect((await done(page).boundingBox())!.height).toBe(button!.height);
	const guides = root(page).locator('[data-board-guide]');
	expect(await guides.count()).toBeGreaterThan(8);
	expect(await guides.first().evaluate((node) => getComputedStyle(node).borderTopStyle)).toBe(
		'dashed'
	);
	// The content is inert, and neither a click nor a key opens the widget.
	await expect(tile(page, 'weather').locator('[data-board-content]')).toHaveAttribute('inert', '');
	await expect(tile(page, 'weather')).toHaveAccessibleName('Weather');
	await tile(page, 'weather').click();
	await tile(page, 'weather').press('Enter');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	// The lead stays usable.
	await page.getByRole('button', { name: 'Look into it' }).click();
	await expect(page.locator('[data-field="looked"]')).toHaveText('1');
	await editing(page, true);
	await setEditing(page, false);
	await editing(page, false);
	await expect(guides).toHaveCount(0);
	await setEditing(page, true);
	await editing(page, true);
	expect(await intents(page)).toEqual([]);
	expect(errors).toEqual([]);
});

test('from the keyboard focus goes to the first widget, and Escape gives it back to Edit', async ({
	page
}) => {
	await open(page);
	await editButton(page).focus();
	await page.keyboard.press('Enter');
	await expect(tile(page, 'weather')).toBeFocused();
	await page.keyboard.press('Escape');
	await editing(page, false);
	await expect(editButton(page)).toBeFocused();
});

test('Done and a tap on empty desk leave, with focus back on Edit', async ({ page }) => {
	await open(page);
	await editButton(page).click();
	await expect(done(page)).toBeFocused();
	await done(page).click();
	await editing(page, false);
	await expect(editButton(page)).toBeFocused();

	const lead = (await root(page).locator('[data-board-lead]').boundingBox())!;
	const desks = [
		// Between the lead and the widgets, then the page's own margin.
		{ x: lead.x + lead.width + 8, y: lead.y + 200 },
		{ x: 10, y: lead.y + 200 }
	];
	for (const desk of desks) {
		await editButton(page).click();
		await editing(page, true);
		await page.mouse.click(desk.x, desk.y);
		await editing(page, false);
		await expect(editButton(page)).toBeFocused();
	}
	// The page's header is not desk.
	await editButton(page).click();
	await page.getByRole('heading', { level: 1 }).click();
	await editing(page, true);
});

test('a drag past two widgets emits one order intent, on release', async ({ page }) => {
	const errors = await open(page);
	await editButton(page).click();
	await lift(page, 'weather');
	await over(page, 'projects');
	await expect
		.poll(() => order(page))
		.toEqual(['projects', 'weather', 'today', 'machines', 'earlier']);
	const at = await over(page, 'today');
	const moved = ['projects', 'today', 'weather', 'machines', 'earlier'];
	await expect.poll(() => order(page)).toEqual(moved);
	expect(await intents(page)).toEqual([]);
	// The copy follows the pointer, held where it was picked up.
	expect(await offPointer(page, 'weather', at)).toBeLessThan(2);
	await page.screenshot({ path: path.join(evidence, 'edit-dragging.png') });
	await page.mouse.up();
	expect(await intents(page)).toEqual([{ kind: 'move', id: 'weather', order: moved }]);
	await expect(slot(page, 'weather')).not.toHaveAttribute('data-lifted');
	expect(await order(page)).toEqual(moved);
	// The document follows the reading order again.
	expect(
		await root(page)
			.locator('[data-board-tile]')
			.evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.boardTile))
	).toEqual(moved);
	await editing(page, true);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(errors).toEqual([]);
});

for (const how of ['Escape', 'a lost pointer', 'the app ending edit mode']) {
	test(`${how} puts a held widget back, and the order is unchanged`, async ({ page }) => {
		await open(page);
		await editButton(page).click();
		await page.evaluate(() =>
			window.addEventListener('pointerdown', (event) => {
				(window as unknown as { held: number }).held = event.pointerId;
			})
		);
		await lift(page, 'weather');
		await over(page, 'projects');
		await expect.poll(async () => (await order(page))[0]).toBe('projects');
		if (how === 'Escape') await page.keyboard.press('Escape');
		else if (how === 'a lost pointer')
			await page.evaluate(() =>
				window.dispatchEvent(
					new PointerEvent('pointercancel', {
						pointerId: (window as unknown as { held: number }).held
					})
				)
			);
		else await setEditing(page, false);
		await expect(root(page).locator('[data-lifted]')).toHaveCount(0);
		expect(await order(page)).toEqual(wideOrder);
		await page.mouse.up();
		expect(await intents(page)).toEqual([]);
		// The release is no press on the widget under it.
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await editing(page, how !== 'the app ending edit mode');
	});
}

test('the lead region refuses a drop', async ({ page }) => {
	await open(page);
	const lead = (await root(page).locator('[data-board-lead]').boundingBox())!;
	await editButton(page).click();
	await lift(page, 'weather');
	await over(page, 'today');
	await expect.poll(async () => (await order(page))[0]).toBe('projects');
	await page.mouse.move(lead.x + 100, lead.y + 100, { steps: 4 });
	await expect.poll(() => order(page)).toEqual(wideOrder);
	await page.mouse.up();
	expect(await intents(page)).toEqual([]);
	expect(await order(page)).toEqual(wideOrder);
	expect((await root(page).locator('[data-board-lead]').boundingBox())!).toEqual(lead);
});

test('a small widget held over a larger one swaps once, not back and forth', async ({ page }) => {
	await open(page);
	await editButton(page).click();
	await lift(page, 'machines');
	const at = await over(page, 'projects');
	await expect.poll(async () => (await order(page)).join()).not.toBe(wideOrder.join());
	const seen = new Set<string>();
	for (let step = 0; step < 20; step++) {
		await page.mouse.move(at.x + (step % 2) * 6, at.y);
		await page.waitForTimeout(25);
		seen.add((await order(page)).join());
	}
	expect(seen.size).toBe(1);
	await page.mouse.up();
	expect(await intents(page)).toHaveLength(1);
});

test('holding a widget past the page edges gives the page nothing to scroll', async ({ page }) => {
	await open(page);
	await editButton(page).click();
	await lift(page, 'today');
	for (const [x, y] of [
		[1740, 500],
		[1740, 1005],
		[900, 1005]
	]) {
		await page.mouse.move(x, y);
		expect(await pageOverflow(page)).toEqual([0, 0]);
	}
	await page.mouse.up();
});

for (const save of ['later', 'never']) {
	test(`an app that saves ${save} still decides the order`, async ({ page }) => {
		await open(page, { save, motion: 'system' });
		await editButton(page).click();
		await lift(page, 'weather');
		await over(page, 'projects');
		await expect.poll(async () => (await order(page))[0]).toBe('projects');
		await page.mouse.up();
		await expect.poll(() => intents(page)).toHaveLength(1);
		if (save === 'never') await page.waitForTimeout(500);
		await expect
			.poll(async () => (await order(page))[0])
			.toBe(save === 'later' ? 'projects' : 'weather');
		await expect.poll(async () => (await running(page)).slots).toEqual([]);
		expect(await intents(page)).toHaveLength(1);
	});
}

test('a long-press picks the widget up; a short move cancels it', async ({ page }) => {
	await open(page);
	const at = await middle(page, 'weather');
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + 9, at.y, { steps: 3 });
	await page.waitForTimeout(700);
	await editing(page, false);
	await page.mouse.up();
	// It was still a click on the widget, as before.
	await expect(page.getByRole('dialog', { name: 'Opened' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog', { name: 'Opened' })).toHaveCount(0);

	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + 5, at.y);
	await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
	await editing(page, true);
	await over(page, 'projects');
	await expect.poll(async () => (await order(page))[0]).toBe('projects');
	await page.mouse.up();
	expect(await intents(page)).toHaveLength(1);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await editing(page, false);
	await expect(editButton(page)).toBeFocused();
});

test('system: the widgets jiggle out of step, lift, slide and settle', async ({ page }) => {
	await open(page, { motion: 'system' });
	await editButton(page).click();
	await expect.poll(async () => (await running(page)).bodies.length).toBe(5);
	for (const run of (await running(page)).bodies)
		expect(run).toMatchObject({ endless: true, moves: true });
	const starts = await root(page)
		.locator('[data-board-body]')
		.evaluateAll((nodes) =>
			nodes.map((node) => {
				const run = node.getAnimations().find((each) => !(each instanceof CSSTransition))!;
				const { delay, duration } = run.effect!.getTiming();
				return `${delay}/${String(duration)}`;
			})
		);
	expect(new Set(starts).size).toBeGreaterThan(1);
	await lift(page, 'weather');
	await expect
		.poll(() => body(page, 'weather').evaluate((node) => getComputedStyle(node).scale))
		.toBe('1.04');
	expect((await running(page)).bodies.map((run) => run.id)).not.toContain('weather');
	// Watched from inside the page: the slide can be over before a round trip sees it.
	const slides = page.evaluate(
		() =>
			new Promise<{ duration: unknown; from: string }>((resolve) => {
				const look = () => {
					const run = document.querySelector('[data-board-slot="projects"]')!.getAnimations()[0];
					if (!run) return void requestAnimationFrame(look);
					const effect = run.effect as KeyframeEffect;
					resolve({
						duration: effect.getTiming().duration,
						from: String(effect.getKeyframes()[0].transform)
					});
				};
				look();
			})
	);
	await over(page, 'projects');
	const slide = await slides;
	expect(slide.duration).toBe(420);
	expect(slide.from).toMatch(/^translate\([1-9]/);
	await page.mouse.up();
	await expect.poll(async () => (await running(page)).slots.length).toBe(0);
	await expect(slot(page, 'weather')).not.toHaveClass(/landing/);
	await expect.poll(async () => (await running(page)).bodies.length).toBe(5);
	await done(page).click();
	await expect.poll(async () => (await running(page)).bodies.length).toBe(0);
});

for (const motion of ['reduced', 'none'] as const) {
	test(`${motion}: a still dashed edge, and a held widget that still follows the pointer`, async ({
		page
	}) => {
		await open(page, { motion });
		await editButton(page).click();
		await expect
			.poll(() => body(page, 'projects').evaluate((node) => getComputedStyle(node).outlineStyle))
			.toBe('dashed');
		expect((await running(page)).bodies).toEqual([]);
		await page.screenshot({ path: path.join(evidence, `edit-${motion}.png`) });
		const from = await lift(page, 'weather');
		const style = await body(page, 'weather').evaluate((node) => {
			const { scale, outlineStyle } = getComputedStyle(node);
			return { scale: scale === 'none' ? '1' : scale, outlineStyle };
		});
		expect(style).toEqual({ scale: '1', outlineStyle: 'solid' });
		for (const [dx, dy] of [
			[60, 30],
			[-200, 90]
		]) {
			const at = { x: from.x + dx, y: from.y + dy };
			await page.mouse.move(at.x, at.y);
			expect(await offPointer(page, 'weather', at)).toBeLessThan(2);
		}
		await over(page, 'projects');
		await expect.poll(async () => (await order(page))[0]).toBe('projects');
		const { slots } = await running(page);
		for (const run of slots) expect(run).toMatchObject({ duration: 120, moves: false });
		if (motion === 'none') expect(slots).toEqual([]);
		await page.mouse.up();
		expect(await intents(page)).toHaveLength(1);
	});
}

test('a policy change ends the jiggle and the slides at their end, and the drag goes on', async ({
	page
}) => {
	const errors = await open(page, { motion: 'system' });
	await editButton(page).click();
	await expect.poll(async () => (await running(page)).bodies.length).toBe(5);
	await setMotion(page, 'reduced');
	await expect.poll(async () => (await running(page)).bodies.length).toBe(0);
	await expect(board(page)).toHaveClass(/still/);
	await setMotion(page, 'system');
	await expect.poll(async () => (await running(page)).bodies.length).toBe(5);

	await lift(page, 'weather');
	const at = await over(page, 'projects');
	// The change lands in the frame after the slide starts, so it is always mid-slide.
	const mid = await page.evaluate(
		() =>
			new Promise<number>((resolve) => {
				const look = () => {
					const node = document.querySelector('[data-board-slot="projects"]')!;
					const count = node.getAnimations().length;
					if (!count) return void requestAnimationFrame(look);
					(window as unknown as EditPage).kneadBoard.move('none');
					resolve(count);
				};
				look();
			})
	);
	expect(mid).toBe(1);
	await expect.poll(async () => (await running(page)).slots.length).toBe(0);
	expect(await order(page)).toEqual(['projects', 'weather', 'today', 'machines', 'earlier']);
	expect(await slot(page, 'projects').evaluate((node) => getComputedStyle(node).transform)).toBe(
		'none'
	);
	await expect.poll(() => offPointer(page, 'weather', at)).toBeLessThan(2);
	await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
	await page.mouse.up();
	expect(await intents(page)).toHaveLength(1);
	expect((await running(page)).slots).toEqual([]);
	expect(errors).toEqual([]);
});

for (const host of ['telegram', 'chatgpt']) {
	test(`${host}: haptics only where the host offers them`, async ({ page }) => {
		await open(page, { host });
		const at = await middle(page, 'weather');
		await page.mouse.move(at.x, at.y);
		await page.mouse.down();
		await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
		await over(page, 'projects');
		await expect.poll(async () => (await order(page))[0]).toBe('projects');
		await over(page, 'today');
		await expect.poll(async () => (await order(page))[1]).toBe('today');
		await page.mouse.up();
		expect(await haptics(page)).toEqual(
			host === 'telegram' ? ['medium', 'selection', 'selection', 'light'] : []
		);
	});
}

for (const [name, query, size] of [
	['light', { mode: 'light' }, [1748, 1014]],
	['dark', { mode: 'dark' }, [1748, 1014]],
	['phone', {}, [390, 844]]
] as const) {
	test(`axe finds nothing in edit mode: ${name}`, async ({ page }) => {
		await open(page, { ...query, editing: 'on' }, [...size]);
		await editing(page, true);
		await page.screenshot({ path: path.join(evidence, `edit-${name}.png`) });
		await expectNoAxeViolations(page, `edit ${name}`);
	});
}

test.describe('touch', () => {
	test.use({ hasTouch: true, isMobile: true });

	const touch = (
		session: CDPSession,
		type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
		point?: { x: number; y: number }
	) =>
		session.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: point ? [{ ...point, id: 1 }] : []
		});
	const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
	test.skip(({ browserName }) => browserName !== 'chromium', 'Uses Chrome’s DevTools protocol');

	const openPhone = async (page: Page) => {
		const errors = await open(page, { host: 'telegram' }, [390, 844]);
		return { errors, session: await page.context().newCDPSession(page) };
	};

	test('a swipe still scrolls the page and never enters edit mode', async ({ page }) => {
		const { session } = await openPhone(page);
		const from = await middle(page, 'weather');
		await touch(session, 'touchStart', from);
		for (let step = 1; step <= 6; step++)
			await touch(session, 'touchMove', { x: from.x, y: from.y - step * 25 });
		await touch(session, 'touchEnd');
		await expect.poll(() => scrollY(page)).toBeGreaterThan(40);
		await page.waitForTimeout(600);
		await editing(page, false);
		await expect(page.getByRole('dialog')).toHaveCount(0);
	});

	test('a hold lifts the widget under the finger, the lead folds, and one drag reorders', async ({
		page
	}) => {
		const { errors, session } = await openPhone(page);
		const from = await middle(page, 'weather');
		await touch(session, 'touchStart', from);
		await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
		await editing(page, true);
		await expect(
			page.getByRole('region', { name: 'Needs you' }).getByText('1 needs you now')
		).toBeVisible();
		// The lead's fold moved the board, not the widget under the finger.
		await expect.poll(() => offPointer(page, 'weather', from)).toBeLessThan(2);
		const before = await scrollY(page);
		const at = await middle(page, 'today');
		for (let step = 1; step <= 5; step++)
			await touch(session, 'touchMove', {
				x: from.x,
				y: from.y + ((Math.min(at.y, 640) - from.y) * step) / 5
			});
		await expect.poll(async () => (await order(page))[0]).toBe('today');
		expect(await scrollY(page)).toBe(before);
		expect((await pageOverflow(page))[0]).toBe(0);
		await page.screenshot({ path: path.join(evidence, 'edit-phone-dragging.png') });
		await touch(session, 'touchEnd');
		const sent = await intents(page);
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ kind: 'move', id: 'weather' });
		expect(sent[0].order.slice(0, 2)).toEqual(['today', 'weather']);
		expect(await haptics(page)).toEqual(['medium', 'selection', 'light']);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(errors).toEqual([]);
	});

	test('a cancelled touch puts everything back', async ({ page }) => {
		const { session } = await openPhone(page);
		await setEditing(page, true);
		await editing(page, true);
		const from = await middle(page, 'weather');
		await touch(session, 'touchStart', from);
		await touch(session, 'touchMove', { x: from.x, y: from.y + 20 });
		await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
		const at = await middle(page, 'today');
		await touch(session, 'touchMove', { x: at.x, y: Math.min(at.y, 640) });
		await expect.poll(async () => (await order(page))[0]).toBe('today');
		await touch(session, 'touchCancel');
		await expect(root(page).locator('[data-lifted]')).toHaveCount(0);
		await expect.poll(async () => (await order(page))[0]).toBe('weather');
		expect(await intents(page)).toEqual([]);
		await editing(page, true);
	});

	test('holding a widget near an edge scrolls the page, faster nearer the edge', async ({
		page
	}) => {
		const { session } = await openPhone(page);
		await setEditing(page, true);
		await editing(page, true);
		const from = await middle(page, 'weather');
		await touch(session, 'touchStart', from);
		await touch(session, 'touchMove', { x: from.x, y: from.y + 20 });
		await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
		const bottom = await page.evaluate(
			() =>
				document.documentElement.clientHeight -
				(window as unknown as EditPage).kneadHostStub.port.bottomInset
		);
		/** Pixels a second over a few of the page's own frames. */
		const speed = () =>
			page.evaluate(
				() =>
					new Promise<number>((resolve) => {
						let start: { time: number; top: number } | undefined;
						let frames = 0;
						const step = (time: number) => {
							start ??= { time, top: window.scrollY };
							if (frames++ < 8) return void requestAnimationFrame(step);
							resolve(((window.scrollY - start.top) / (time - start.time)) * 1000);
						};
						requestAnimationFrame(step);
					})
			);
		await touch(session, 'touchMove', { x: from.x, y: bottom - 70 });
		expect(await speed()).toBe(0);
		await touch(session, 'touchMove', { x: from.x, y: bottom - 54 });
		const slow = await speed();
		expect(slow).toBeGreaterThan(0);
		await touch(session, 'touchMove', { x: from.x, y: bottom - 20 });
		expect(await speed()).toBeGreaterThan(slow);
		await touch(session, 'touchMove', { x: from.x, y: 2 });
		await expect.poll(() => scrollY(page)).toBe(0);
		await touch(session, 'touchEnd');
	});
});
