// WidgetBoard's edit mode beyond the drag: sizes, hiding and adding, reset and undo,
// the cached copy, and which hosts offer edit mode at all. Real mouse, touch and keyboard input.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, settled, watchErrors } from './part-harness';

type Motion = 'system' | 'reduced' | 'none';
interface Layout {
	version: 1;
	formFactor: 'wide' | 'narrow';
	order: string[];
	preferredSizes: Record<string, 'S' | 'M' | 'L'>;
	hidden: string[];
}
interface EditPage {
	kneadBoard: {
		edit(on: boolean): void;
		move(to: Motion): void;
		receive(layout: Layout): void;
		intents: { kind: string; id?: string; layout: Layout }[];
	};
	kneadHostStub: {
		calls: { action: string; args: unknown[] }[];
		update(patch: object): void;
		setCapabilities(patch: object): void;
		respond(action: string, answer: unknown): void;
	};
}

const evidence = path.resolve(import.meta.dirname, '../../test-results/widget-board');
const root = (page: Page) => page.locator('[data-knead="widget-board"]');
const slot = (page: Page, id: string) => root(page).locator(`[data-board-slot="${id}"]`);
const tile = (page: Page, id: string) => root(page).locator(`[data-board-tile="${id}"]`);
const shrunk = (page: Page) => root(page).locator('[data-board-shrunk]');
const refused = (page: Page) => root(page).locator('[data-board-refused]');
const editButton = (page: Page) =>
	page.getByRole('button', { name: 'Edit home: move and resize widgets' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const letter = (page: Page, widget: string, size: 'Small' | 'Medium' | 'Large') =>
	page
		.getByRole('radiogroup', { name: `${widget} size`, exact: true })
		.getByRole('radio', { name: size });
const toast = (page: Page) => page.locator('[data-toast-id]');

const wide = [1748, 1014] as const;
const phone = [390, 844] as const;
/** Three rows of two small widgets: the five fit only mostly at S. */
const tight = [1088, 846] as const;

async function open(
	page: Page,
	query: Record<string, string> = {},
	[width, height]: readonly [number, number] = wide
) {
	const errors = watchErrors(page);
	await page.setViewportSize({ width, height });
	const params = new URLSearchParams({
		host: 'chatgpt',
		width: String(width),
		height: String(height),
		edit: 'on',
		motion: 'none',
		...query
	});
	await page.goto(`/consumer/widget-board?${params}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	return errors;
}
async function edit(
	page: Page,
	query: Record<string, string> = {},
	size: readonly [number, number] = wide
) {
	const errors = await open(page, query, size);
	await editButton(page).click();
	await expect(root(page)).toHaveAttribute('data-editing', 'true');
	return errors;
}
/** Every widget shown and its size, in reading order. */
const shown = (page: Page) =>
	root(page)
		.locator('[data-board-slot]')
		.evaluateAll((nodes) =>
			(nodes as HTMLElement[])
				.sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)
				.map((node) => {
					const { boardTile, boardSize } =
						node.querySelector<HTMLElement>('[data-board-tile]')!.dataset;
					return `${boardTile} ${boardSize}`;
				})
		);
const intents = (page: Page) =>
	page.evaluate(() => (window as unknown as EditPage).kneadBoard.intents);
const calls = (page: Page, action: string) =>
	page.evaluate(
		(name) =>
			(window as unknown as EditPage).kneadHostStub.calls
				.filter((call) => call.action === name)
				.map((call) => call.args[0]),
		action
	);
const patches = (page: Page) => calls(page, 'saveViewState');
async function refit(page: Page, [width, height]: readonly [number, number]) {
	await page.setViewportSize({ width, height });
	await page.evaluate(
		([w, h]) =>
			(window as unknown as EditPage).kneadHostStub.update({
				width: { kind: 'max', px: w },
				height: { kind: 'max', px: h }
			}),
		[width, height]
	);
}

test.beforeAll(() => {
	mkdirSync(evidence, { recursive: true });
});

const defaults = ['weather L', 'projects L', 'today L', 'machines M', 'earlier M'];

test('picking L shrinks a neighbour, which says so in edit mode only, and sends one intent', async ({
	page
}) => {
	const errors = await edit(page, { cache: 'on' });
	await expect.poll(() => shown(page)).toEqual(defaults);
	await expect(shrunk(page)).toHaveCount(0);
	await expect(letter(page, 'Machines', 'Medium')).toBeChecked();
	await letter(page, 'Machines', 'Large').click();
	await expect
		.poll(() => shown(page))
		.toEqual(['weather L', 'projects L', 'today M', 'machines L', 'earlier M']);
	await expect(slot(page, 'today').locator('[data-board-shrunk]')).toHaveText('Shrunk to fit');
	await expect(shrunk(page)).toHaveCount(1);
	// The letter says the size on screen, not the one it would like.
	await expect(letter(page, 'Today', 'Medium')).toBeChecked();
	await expect(letter(page, 'Machines', 'Large')).toBeChecked();
	await page.screenshot({ path: path.join(evidence, 'edit-resized.png') });

	const sent = await intents(page);
	expect(sent).toHaveLength(1);
	expect(sent[0]).toMatchObject({ kind: 'resize', id: 'machines' });
	expect(sent[0].layout.preferredSizes).toMatchObject({ machines: 'L', today: 'L' });
	expect(await patches(page)).toEqual([
		{ 'knead.home': { wide: { layout: sent[0].layout, editedAt: expect.any(String) } } }
	]);

	// Its own size again changes nothing; the size it would like asks for the room back.
	await letter(page, 'Machines', 'Large').click();
	expect(await intents(page)).toHaveLength(1);
	await letter(page, 'Today', 'Large').click();
	await expect(tile(page, 'today')).toHaveAttribute('data-board-size', 'L');
	expect(await intents(page)).toHaveLength(2);
	expect(await patches(page)).toHaveLength(2);

	expect(await shrunk(page).count()).toBeGreaterThan(0);
	await button(page, 'Done').click();
	await expect(shrunk(page)).toHaveCount(0);
	await expect(page.getByRole('radiogroup')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Hide / })).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('a size nothing can make room for is refused, with the reason and no intent', async ({
	page
}) => {
	const errors = await edit(page, { cache: 'on' }, tight);
	const before = await shown(page);
	expect(before).toEqual(['weather M', 'projects S', 'today S', 'machines S', 'earlier S']);
	await letter(page, 'Weather', 'Large').click();
	// Medium is what it has already, so that isn't offered as a way out.
	await expect(refused(page)).toHaveText('No room for Large. Hide a widget.');
	await expect(letter(page, 'Weather', 'Large')).toHaveAccessibleDescription(
		'No room for Large. Hide a widget.'
	);
	expect(await intents(page)).toEqual([]);
	expect(await shown(page)).toEqual(before);
	await letter(page, 'Weather', 'Small').click();
	await expect(refused(page)).toHaveCount(0);
	expect(await intents(page)).toHaveLength(1);
	await letter(page, 'Weather', 'Large').click();
	await expect(refused(page)).toHaveText('No room for Large. Hide a widget or pick Medium.');
	await page.screenshot({ path: path.join(evidence, 'edit-refused.png') });
	expect(await intents(page)).toHaveLength(1);
	expect(await patches(page)).toHaveLength(1);
	await page.keyboard.press('Escape');
	await expect(refused(page)).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('hiding keeps the widget, and Add widget brings it back at the end at its size', async ({
	page
}) => {
	const errors = await edit(page, { cache: 'on' }, tight);
	const top = (await root(page).locator('[data-board]').boundingBox())!;
	await expect(button(page, 'Add widget')).toHaveCount(0);
	await button(page, 'Hide Weather').click();
	await expect(tile(page, 'weather')).toHaveCount(0);
	// The header keeps its height with one more button in it, so the board keeps its rows.
	expect(await root(page).locator('[data-board]').boundingBox()).toEqual(top);
	const add = button(page, 'Add widget');
	await expect(add).toBeFocused();
	expect((await intents(page))[0]).toMatchObject({
		kind: 'hide',
		id: 'weather',
		layout: { hidden: ['weather'], preferredSizes: { weather: 'L' } }
	});
	await button(page, 'Hide Projects').click();
	await add.click();
	await expect(page.getByRole('menuitem')).toHaveText(['Weather', 'Projects']);
	await page.screenshot({ path: path.join(evidence, 'edit-adding.png') });
	// Escape and a press on the desk close the menu first, and edit mode goes on.
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menuitem')).toHaveCount(0);
	await add.click();
	await expect(page.getByRole('menuitem')).toHaveCount(2);
	await page.mouse.click(1070, 830);
	await expect(page.getByRole('menuitem')).toHaveCount(0);
	await expect(root(page)).toHaveAttribute('data-editing', 'true');

	await add.click();
	await page.getByRole('menuitem', { name: 'Weather' }).click();
	await expect.poll(async () => (await shown(page)).at(-1)).toMatch(/^weather /);
	await expect(add).toBeFocused();
	const last = (await intents(page)).at(-1)!;
	expect(last).toMatchObject({ kind: 'add', id: 'weather', layout: { hidden: ['projects'] } });
	expect(last.layout.order.at(-1)).toBe('weather');
	expect(last.layout.preferredSizes.weather).toBe('L');

	// The last one takes the button with it, so focus goes to the widget.
	await add.press('Enter');
	await page.getByRole('menuitem', { name: 'Projects' }).press('Enter');
	await expect(tile(page, 'projects')).toBeFocused();
	await expect(add).toHaveCount(0);
	expect(await intents(page)).toHaveLength(4);
	expect(await patches(page)).toHaveLength(4);
	expect(errors).toEqual([]);
});

test('every widget can be hidden and come back', async ({ page }) => {
	await edit(page);
	for (const name of ['Weather', 'Projects', 'Today', 'Machines', 'Earlier today'])
		await button(page, `Hide ${name}`).click();
	await expect(root(page).locator('[data-board-tile]')).toHaveCount(0);
	await button(page, 'Add widget').click();
	await page.getByRole('menuitem', { name: 'Today', exact: true }).click();
	await expect.poll(() => shown(page)).toEqual(['today L']);
});

test('reset restores this form factor only, and Undo brings the edit back', async ({ page }) => {
	const errors = await edit(page, { cache: 'on' }, phone);
	await letter(page, 'Machines', 'Large').click();
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
	const narrow = (await intents(page))[0].layout;
	await refit(page, wide);
	await expect(root(page)).toHaveAttribute('data-form', 'wide');
	await letter(page, 'Machines', 'Large').click();
	await button(page, 'Hide Weather').click();
	await expect(tile(page, 'weather')).toHaveCount(0);
	const edited = await shown(page);
	const mine = (await intents(page)).at(-1)!.layout;

	await button(page, 'Reset').click();
	await expect.poll(() => shown(page)).toEqual(defaults);
	await expect(toast(page)).toContainText('Home reset');
	// The board's own live region says it, so the toast doesn't say it again (4.19).
	await expect(page.locator('[data-part="announcements"]')).toHaveText(
		'Home reset to the default layout.'
	);
	expect((await intents(page)).at(-1)).toMatchObject({ kind: 'reset' });
	expect((await patches(page)).at(-1)).toEqual({
		'knead.home': {
			narrow: { layout: narrow, editedAt: expect.any(String) },
			wide: { resetAt: expect.any(String) }
		}
	});

	await toast(page).getByRole('button', { name: 'Undo' }).click();
	await expect.poll(() => shown(page)).toEqual(edited);
	await expect(toast(page)).toHaveCount(0);
	await expect(button(page, 'Reset')).toBeFocused();
	const last = (await intents(page)).at(-1)!;
	expect(last).toMatchObject({ kind: 'undo', id: 'weather', layout: mine });
	expect((await patches(page)).at(-1)).toEqual({
		'knead.home': {
			narrow: { layout: narrow, editedAt: expect.any(String) },
			wide: { layout: mine, editedAt: expect.any(String) }
		}
	});
	await refit(page, phone);
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
	expect(errors).toEqual([]);
});

test('Undo lasts 8 seconds, past Done, and goes with the next edit', async ({ page }) => {
	await edit(page);
	await letter(page, 'Machines', 'Large').click();
	const start = Date.now();
	await button(page, 'Reset').click();
	await expect(toast(page)).toHaveCount(1);
	await button(page, 'Done').click();
	await page.waitForTimeout(6500);
	await expect(toast(page)).toHaveCount(1);
	await expect(toast(page)).toHaveCount(0, { timeout: 5000 });
	expect(Date.now() - start).toBeGreaterThan(7900);

	await editButton(page).click();
	await button(page, 'Reset').click();
	await expect(toast(page)).toHaveCount(1);
	await letter(page, 'Machines', 'Large').click();
	await expect(toast(page)).toHaveCount(0);
});

test('an app that refuses every edit keeps its layout, and no reset is claimed', async ({
	page
}) => {
	await edit(page, { save: 'never' });
	await letter(page, 'Machines', 'Large').click();
	await button(page, 'Hide Weather').click();
	await expect(button(page, 'Hide Weather')).toBeFocused();
	expect(await shown(page)).toEqual(defaults);
	expect(await intents(page)).toHaveLength(2);
});

test('an app that saves later is told once, and the toast waits for it', async ({ page }) => {
	await edit(page, { save: 'later' });
	await letter(page, 'Machines', 'Large').click();
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
	await button(page, 'Hide Weather').click();
	await expect(tile(page, 'weather')).toHaveCount(0);
	await expect(button(page, 'Add widget')).toBeFocused();
	// Read in the page, before the app's answer is due.
	const early = await page.evaluate(async () => {
		[...document.querySelectorAll('button')]
			.find((node) => node.textContent?.trim() === 'Reset')!
			.click();
		await new Promise((resolve) => setTimeout(resolve));
		await new Promise((resolve) => setTimeout(resolve));
		return document.querySelectorAll('[data-toast-id]').length;
	});
	expect(early).toBe(0);
	await expect(toast(page)).toHaveCount(1);
	expect(await shown(page)).toEqual(defaults);
	expect(await intents(page)).toHaveLength(3);
});

for (const cached of ['newer', 'broken']) {
	test(`a ${cached} cached layout is left as it is until an edit, and the other one after it`, async ({
		page
	}) => {
		const errors = await open(page, { cache: 'on', cached });
		await expect.poll(() => shown(page)).toEqual(defaults);
		await editButton(page).click();
		await button(page, 'Done').click();
		await refit(page, tight);
		await expect(root(page)).toHaveAttribute('data-columns', '8');
		await refit(page, wide);
		await expect.poll(() => shown(page)).toEqual(defaults);
		expect(await patches(page)).toEqual([]);
		await editButton(page).click();
		await letter(page, 'Machines', 'Large').click();
		await expect.poll(async () => (await patches(page)).length).toBe(1);
		const [{ layout }] = await intents(page);
		expect((await patches(page))[0]).toEqual({
			tab: 'home',
			'knead.home': {
				narrow: { layout: 'not one either' },
				wide: { layout, editedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/) }
			}
		});
		expect(errors).toEqual([]);
	});
}

test('on the plain web the copy is in the browser, and survives a reload', async ({ page }) => {
	const errors = await edit(page, { host: 'none', cache: 'on' });
	await letter(page, 'Weather', 'Small').click();
	await expect(letter(page, 'Weather', 'Small')).toBeChecked();
	await page.reload();
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await editButton(page).click();
	await expect(letter(page, 'Weather', 'Small')).toBeChecked();
	const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('knead.home')!));
	const kept = await stored();
	expect(Object.keys(kept)).toHaveLength(1);
	await button(page, 'Reset').click();
	await expect.poll(stored).toEqual({ wide: { resetAt: expect.any(String) } });
	expect(errors).toEqual([]);
});

for (const host of ['claude-inline', 'claude-fullscreen', 'codex']) {
	test(`${host} keeps no view state, so there is no edit mode`, async ({ page }) => {
		await open(page, { host, editing: 'on' });
		await expect(tile(page, 'weather')).toBeVisible();
		await expect(editButton(page)).toHaveCount(0);
		await expect(root(page)).not.toHaveAttribute('data-editing');
		const box = (await slot(page, 'weather').boundingBox())!;
		await page.mouse.move(box.x + 60, box.y + 60);
		await page.mouse.down();
		await page.waitForTimeout(700);
		await expect(root(page)).not.toHaveAttribute('data-editing');
		await page.mouse.up();
	});
}

test('in an inline ChatGPT card Edit asks for fullscreen and edits there', async ({ page }) => {
	const errors = await open(page, { display: 'inline' });
	// Holding a widget in the card stays a press on it.
	const box = (await slot(page, 'weather').boundingBox())!;
	await page.mouse.move(box.x + 60, box.y + 60);
	await page.mouse.down();
	await page.waitForTimeout(700);
	await expect(root(page)).not.toHaveAttribute('data-editing');
	await page.mouse.up();
	// In a card what it opens is a region in the card, not a dialog over it.
	const opened = page.getByRole('region', { name: 'Opened' });
	await expect(opened).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(opened).toHaveCount(0);

	expect(await calls(page, 'requestDisplayMode')).toEqual([]);
	await editButton(page).focus();
	// Firefox counts it as keyboard focus only when the keyboard got there.
	await page.keyboard.press('Tab');
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Enter');
	await expect(root(page)).toHaveAttribute('data-editing', 'true');
	expect(await calls(page, 'requestDisplayMode')).toEqual(['fullscreen']);
	await expect(tile(page, 'weather')).toBeFocused();

	// The host taking the room back ends it, and coming back doesn't start it again.
	const display = (displayMode: string) =>
		page.evaluate(
			(mode) => (window as unknown as EditPage).kneadHostStub.update({ displayMode: mode }),
			displayMode
		);
	await display('inline');
	await expect(root(page)).not.toHaveAttribute('data-editing');
	await display('fullscreen');
	await expect(editButton(page)).toBeVisible();
	await expect(root(page)).not.toHaveAttribute('data-editing');
	expect(errors).toEqual([]);
});

test('a card the host keeps small says so and stays out of edit mode', async ({ page }) => {
	await open(page, { display: 'inline' });
	await page.evaluate(() =>
		(window as unknown as EditPage).kneadHostStub.respond('requestDisplayMode', 'inline')
	);
	await editButton(page).click();
	await expect(page.getByText('Couldn’t open full screen to edit.')).toBeVisible();
	await expect(root(page)).not.toHaveAttribute('data-editing');
	await page.evaluate(() =>
		(window as unknown as EditPage).kneadHostStub.setCapabilities({ requestDisplayMode: false })
	);
	await expect(editButton(page)).toHaveCount(0);
});

/** Presses a size and reports what animated in the next frames: slots, contents and copies. */
const morph = (page: Page, widget: string, size: string) =>
	page.evaluate(
		async ([label, name]) => {
			const seen: Record<string, { duration: number; properties: string[] }> = {};
			document
				.querySelector<HTMLElement>(`[aria-label="${label} size"] [aria-label="${name}"]`)!
				.click();
			let copies = 0;
			for (let frame = 0; frame < 7; frame++) {
				// First before any frame: a slow browser can take longer over one than the runs last.
				await new Promise<unknown>((next) =>
					frame ? requestAnimationFrame(next) : setTimeout(next)
				);
				copies = Math.max(
					copies,
					document.querySelectorAll('.tile-content:not([data-board-content])').length
				);
				for (const node of document.querySelectorAll(
					'[data-board-slot], [data-board-slot] .tile-content, [data-board-control="sizes"]'
				)) {
					const id = node.closest<HTMLElement>('[data-board-slot]')!.dataset.boardSlot!;
					const part = node.matches('[data-board-slot]')
						? 'slot'
						: node.matches('[data-board-control]')
							? 'sizes'
							: node.matches('[data-board-content]')
								? 'content'
								: 'copy';
					for (const run of node.getAnimations()) {
						if (run instanceof CSSTransition) continue;
						const effect = run.effect as KeyframeEffect;
						const properties = new Set(effect.getKeyframes().flatMap((each) => Object.keys(each)));
						for (const key of ['offset', 'computedOffset', 'easing', 'composite'])
							properties.delete(key);
						seen[`${id} ${part}`] = {
							duration: Number(effect.getTiming().duration),
							properties: [...properties].sort()
						};
					}
				}
			}
			return { copies, seen };
		},
		[widget, size]
	);
/** Copies of old content left in the board, and runs on its slots and contents. */
const leftovers = (page: Page) =>
	root(page).evaluate((element) => ({
		copies: element.querySelectorAll('.tile-content:not([data-board-content])').length,
		runs: [...element.querySelectorAll('[data-board-slot], .tile-content')].flatMap((node) =>
			node.getAnimations()
		).length
	}));
const atRest = { copies: 0, runs: 0 };

test('system: the widget and its neighbour morph with the spring, and their content cross-fades', async ({
	page
}) => {
	const errors = await edit(page, { motion: 'system' });
	await page.waitForTimeout(500);
	const { copies, seen } = await morph(page, 'Machines', 'Large');
	expect(copies).toBe(2);
	for (const id of ['machines', 'today']) {
		expect(seen[`${id} slot`].duration).toBe(420);
		expect(seen[`${id} slot`].properties).toEqual(
			expect.arrayContaining(['height', 'transform', 'width'])
		);
		expect(seen[`${id} content`]).toEqual({ duration: 420, properties: ['opacity'] });
		expect(seen[`${id} copy`]).toEqual({ duration: 420, properties: ['opacity'] });
	}
	// What only moves only slides, and what stays is left alone.
	expect(seen['earlier slot'].properties).toEqual(['transform']);
	expect(seen['weather slot']).toBeUndefined();
	await expect.poll(() => leftovers(page)).toEqual(atRest);

	// Another size before the first is over starts from what shows, and leaves nothing behind.
	const jump = await page.evaluate(async () => {
		const press = (name: string) =>
			document
				.querySelector<HTMLElement>(`[aria-label="Machines size"] [aria-label="${name}"]`)!
				.click();
		const node = document.querySelector('[data-board-slot="machines"]')!;
		const height = () => node.getBoundingClientRect().height;
		press('Medium');
		for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
		press('Large');
		const before = height();
		// The runs start with the change, in a microtask, so nothing has moved yet.
		await new Promise((resolve) => setTimeout(resolve));
		const run = node.getAnimations().find((each) => !(each instanceof CSSTransition))!;
		const [first] = (run.effect as KeyframeEffect).getKeyframes();
		return Math.abs(parseFloat(String(first.height)) - before);
	});
	expect(jump).toBeLessThan(2);
	await expect.poll(() => leftovers(page)).toEqual(atRest);
	const place = (await slot(page, 'machines').boundingBox())!;
	expect(place.height).toBeGreaterThan((await slot(page, 'earlier').boundingBox())!.height * 1.5);
	expect(errors).toEqual([]);
});

test('system: on the phone a widget that grows leaves its neighbours to their own slides', async ({
	page
}) => {
	const errors = await edit(page, { motion: 'system' }, phone);
	await page.waitForTimeout(500);
	const { seen } = await morph(page, 'Machines', 'Large');
	expect(seen['machines slot'].properties).toEqual(
		expect.arrayContaining(['height', 'marginBottom', 'marginRight', 'width'])
	);
	expect(seen['earlier slot'].properties).toEqual(['transform']);
	await expect.poll(() => leftovers(page)).toEqual(atRest);
	expect(errors).toEqual([]);
});

test('reduced fades a size change in 120ms, and none changes at once', async ({ page }) => {
	await edit(page, { motion: 'reduced' });
	await page.waitForTimeout(300);
	const faded = await morph(page, 'Machines', 'Large');
	expect(faded.copies).toBe(0);
	expect(faded.seen['machines slot']).toEqual({ duration: 120, properties: ['opacity'] });
	expect(faded.seen['today slot']).toEqual({ duration: 120, properties: ['opacity'] });
	expect(faded.seen['machines content']).toBeUndefined();
	await expect.poll(() => leftovers(page)).toEqual(atRest);
	await edit(page, { motion: 'none' });
	expect(await morph(page, 'Machines', 'Large')).toEqual({ copies: 0, seen: {} });
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`${motion}: a refused size ${motion === 'system' ? 'shakes its control once' : 'holds still'}`, async ({
		page
	}) => {
		await edit(page, { motion }, tight);
		await page.waitForTimeout(500);
		// Entering edit mode fades the size controls in, for longer than that in a slow browser.
		await expect
			.poll(() =>
				root(page).evaluate(
					(board) =>
						[...board.querySelectorAll('[data-board-control]')].flatMap((control) =>
							control.getAnimations()
						).length
				)
			)
			.toBe(0);
		const { seen } = await morph(page, 'Weather', 'Large');
		await expect(refused(page)).toBeVisible();
		if (motion === 'system')
			expect(seen).toEqual({ 'weather sizes': { duration: 240, properties: ['transform'] } });
		else expect(seen).toEqual({});
	});
}

test('a policy change in the middle of a morph ends it at its end', async ({ page }) => {
	await edit(page, { motion: 'system' });
	await page.waitForTimeout(500);
	await page.evaluate(async () => {
		document
			.querySelector<HTMLElement>('[aria-label="Machines size"] [aria-label="Large"]')!
			.click();
		for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
		(window as unknown as EditPage).kneadBoard.move('none');
	});
	await expect.poll(() => leftovers(page)).toEqual(atRest);
	expect(await slot(page, 'machines').evaluate((node) => getComputedStyle(node).transform)).toBe(
		'none'
	);
	await expect(tile(page, 'machines')).toHaveAttribute('data-board-size', 'L');
});

test('the keyboard reaches each control: one stop for the sizes, arrows between them', async ({
	page
}) => {
	const errors = await open(page, { motion: 'reduced' });
	await editButton(page).focus();
	await page.keyboard.press('Enter');
	await expect(tile(page, 'weather')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(letter(page, 'Weather', 'Large')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(letter(page, 'Weather', 'Medium')).toBeFocused();
	expect(await intents(page)).toEqual([]);
	await page.keyboard.press('Space');
	await expect(tile(page, 'weather')).toHaveAttribute('data-board-size', 'M');
	await expect(letter(page, 'Weather', 'Medium')).toBeFocused();
	expect(
		await letter(page, 'Weather', 'Medium')
			.locator('span')
			.evaluate((node) => getComputedStyle(node).outlineStyle)
	).toBe('solid');
	await page.keyboard.press('Tab');
	await expect(button(page, 'Hide Weather')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(button(page, 'Add widget')).toBeFocused();
	expect((await intents(page)).map((intent) => intent.kind)).toEqual(['resize', 'hide']);
	await page.keyboard.press('Escape');
	await expect(root(page)).not.toHaveAttribute('data-editing');
	expect(errors).toEqual([]);
});

/** Holds Weather over Projects, so the board shows them swapped. */
async function holdWeatherOverProjects(page: Page) {
	const box = (await slot(page, 'weather').boundingBox())!;
	await page.mouse.move(box.x + 200, box.y + 200);
	await page.mouse.down();
	await page.mouse.move(box.x + 230, box.y + 210, { steps: 3 });
	await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
	const over = (await slot(page, 'projects').boundingBox())!;
	await page.mouse.move(over.x + 200, over.y + 200, { steps: 4 });
	await expect.poll(async () => (await shown(page))[0]).toBe('projects L');
}

test('hiding the page ends edit mode and puts a held widget back', async ({ page }) => {
	await edit(page);
	await holdWeatherOverProjects(page);
	await page.evaluate(() => {
		Object.defineProperty(document, 'hidden', { configurable: true, value: true });
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect(root(page)).not.toHaveAttribute('data-editing');
	await expect(root(page).locator('[data-lifted]')).toHaveCount(0);
	await expect.poll(() => shown(page)).toEqual(defaults);
	await page.mouse.up();
	expect(await intents(page)).toEqual([]);
});

test('a new layout from the app in the middle of a drag wins, and the drop sends nothing', async ({
	page
}) => {
	const errors = await edit(page);
	await holdWeatherOverProjects(page);
	await page.evaluate(() =>
		(window as unknown as EditPage).kneadBoard.receive({
			version: 1,
			formFactor: 'wide',
			order: ['earlier', 'machines', 'today', 'projects', 'weather'],
			preferredSizes: { weather: 'M', projects: 'L', today: 'L', machines: 'M', earlier: 'M' },
			hidden: ['today']
		})
	);
	await expect(root(page).locator('[data-lifted]')).toHaveCount(0);
	await expect
		.poll(() => shown(page))
		.toEqual(['earlier M', 'machines M', 'projects L', 'weather M']);
	await page.mouse.up();
	await expect(root(page)).toHaveAttribute('data-editing', 'true');
	expect(await intents(page)).toEqual([]);
	expect(errors).toEqual([]);
});

for (const [name, query, size] of [
	['light', { mode: 'light' }, tight],
	['dark', { mode: 'dark' }, tight],
	['phone', {}, phone]
] as const) {
	test(`axe finds nothing with a size refused, a widget hidden and the toast up: ${name}`, async ({
		page
	}) => {
		await edit(page, query, size);
		await button(page, 'Hide Earlier today').click();
		if (size === tight) await letter(page, 'Weather', 'Large').click();
		await expectNoAxeViolations(page, `edit ${name}`);
		await button(page, 'Reset').click();
		await settled(toast(page));
		await page.screenshot({ path: path.join(evidence, `edit-reset-${name}.png`) });
		await expectNoAxeViolations(page, `reset ${name}`);
	});
}

test('forced colours keep an edge on the controls and mark the size', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await edit(page);
	expect(
		await page
			.getByRole('radiogroup', { name: 'Weather size' })
			.evaluate((node) => getComputedStyle(node, '::before').borderTopStyle)
	).toBe('solid');
	const fill = (size: 'Large' | 'Small') =>
		letter(page, 'Weather', size)
			.locator('span')
			.evaluate((node) => getComputedStyle(node).backgroundColor);
	expect(await fill('Large')).not.toBe(await fill('Small'));
});

test.describe('touch', () => {
	test.use({ hasTouch: true, isMobile: true });
	test.skip(
		({ browserName }) => browserName === 'firefox',
		'Playwright’s Firefox has no phone mode'
	);

	test('taps resize and hide on the phone, on 44px targets that no neighbour covers', async ({
		page
	}) => {
		const errors = await open(page, { host: 'telegram' }, phone);
		await editButton(page).tap();
		await expect(root(page)).toHaveAttribute('data-editing', 'true');
		const targets = root(page).locator('[data-board-control="sizes"] button, .hide');
		expect(await targets.count()).toBe(20);
		for (const target of await targets.all()) {
			await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
			const reached = await target.evaluate((element) => {
				const node = element as HTMLElement;
				const box = node.getBoundingClientRect();
				const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
				return { size: [node.offsetWidth, node.offsetHeight], own: node.contains(hit) };
			});
			expect(reached).toEqual({ size: [44, 44], own: true });
		}
		await letter(page, 'Weather', 'Small').tap();
		await expect(tile(page, 'weather')).toHaveAttribute('data-board-size', 'S');
		await button(page, 'Hide Weather').tap();
		await expect(tile(page, 'weather')).toHaveCount(0);
		await expect(shrunk(page)).toHaveCount(0);
		expect((await intents(page)).map((intent) => intent.kind)).toEqual(['resize', 'hide']);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			)
		).toBe(0);
		expect(errors).toEqual([]);
	});
});
