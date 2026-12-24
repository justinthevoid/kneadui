// WidgetBoard's edit mode without a drag: the keyboard, the widget's context menu, what
// the live region says, and where focus is after each step. Real keys and real mouse buttons.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { expectAriaSnapshot, expectNoAxeViolations, settled, watchErrors } from './part-harness';

interface Layout {
	version: 1;
	formFactor: 'wide' | 'narrow';
	order: string[];
	preferredSizes: Record<string, 'S' | 'M' | 'L'>;
	hidden: string[];
}
interface EditPage {
	said: string[];
	kneadBoard: {
		receive(layout: Layout): void;
		intents: { kind: string; id?: string; layout: Layout }[];
	};
	kneadHostStub: { update(patch: object): void; setCapabilities(patch: object): void };
}

const evidence = path.resolve(import.meta.dirname, '../../test-results/widget-board');
const root = (page: Page) => page.locator('[data-knead="widget-board"]');
const slot = (page: Page, id: string) => root(page).locator(`[data-board-slot="${id}"]`);
const tile = (page: Page, id: string) => root(page).locator(`[data-board-tile="${id}"]`);
const group = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole('menu', { name, exact: true });
const editButton = (page: Page) => button(page, 'Edit home: move and resize widgets');
const editing = (page: Page, on: boolean) =>
	on
		? expect(root(page)).toHaveAttribute('data-editing', 'true')
		: expect(root(page)).not.toHaveAttribute('data-editing');

const wide = [1748, 1014] as const;
const phone = [390, 844] as const;
const tight = [1088, 846] as const;
const intro =
	'Editing home. Drag a widget, or focus one and press Space to pick it up. Needs you stays first.';
const pickedUp = (name: string, place: string) =>
	`${name} picked up, ${place}. Arrow keys move it, Space drops it, Escape cancels.`;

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
	await page.evaluate(() => {
		const view = window as unknown as EditPage;
		view.said = [];
		const region = document.querySelector('[data-part="announcements"]');
		if (region)
			new MutationObserver(() => view.said.push(region.textContent!.trim())).observe(region, {
				childList: true,
				characterData: true,
				subtree: true
			});
	});
	return errors;
}
const forget = (page: Page) =>
	page.evaluate(() => void ((window as unknown as EditPage).said = []));
/** Everything said since the last time, in order. */
async function heard(page: Page, expected: string[]) {
	await expect
		.poll(() => page.evaluate(() => (window as unknown as EditPage).said))
		.toEqual(expected);
	await forget(page);
}
/** Into edit mode from the keyboard, with the introduction heard. */
async function edit(
	page: Page,
	query: Record<string, string> = {},
	size: readonly [number, number] = wide
) {
	const errors = await open(page, query, size);
	await editButton(page).focus();
	await page.keyboard.press('Enter');
	await editing(page, true);
	await expect(page.locator('[data-board-tile]').first()).toBeFocused();
	await heard(page, [intro]);
	return errors;
}
const intents = (page: Page) =>
	page.evaluate(() => (window as unknown as EditPage).kneadBoard.intents);
const kinds = async (page: Page) => (await intents(page)).map(({ kind }) => kind);
const order = (page: Page) =>
	root(page)
		.locator('[data-board-slot]')
		.evaluateAll((nodes) =>
			(nodes as HTMLElement[])
				.sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft)
				.map((node) => node.dataset.boardSlot)
		);
/** The order in the document, which is what a screen reader and Tab follow. */
const reading = (page: Page) =>
	root(page)
		.locator('[data-board-tile]')
		.evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.boardTile));
const receive = (page: Page, layout: Layout) =>
	page.evaluate((next) => (window as unknown as EditPage).kneadBoard.receive(next), layout);
const focusLost = (page: Page) => page.evaluate(() => document.activeElement === document.body);

test.beforeAll(() => {
	mkdirSync(evidence, { recursive: true });
});

test('by keyboard alone: move, refuse at the lead, drop, resize, hide, add, reset and leave', async ({
	page
}) => {
	const errors = await edit(page);
	const weather = tile(page, 'weather');
	await expect(group(page, 'Weather, Large, 1 of 5')).toHaveAttribute(
		'aria-roledescription',
		'movable widget'
	);

	await page.keyboard.press('Space');
	await expect(slot(page, 'weather')).toHaveAttribute('data-held', 'true');
	await expect(weather).toHaveAccessibleDescription('Picked up');
	await heard(page, [pickedUp('Weather', '1 of 5')]);

	await page.keyboard.press('ArrowLeft');
	await heard(page, ["Weather can't go further left. Needs you stays first."]);
	expect((await order(page))[0]).toBe('weather');

	await page.keyboard.press('ArrowRight');
	await heard(page, ['Weather moved right. Now 2 of 5, after Projects, before Today.']);
	await expect(group(page, 'Weather, Large, 2 of 5')).toBeVisible();
	await expect(group(page, 'Projects, Large, 1 of 5')).toBeVisible();
	await expect(weather).toBeFocused();
	expect(await intents(page)).toEqual([]);

	await page.keyboard.press('ArrowRight');
	await heard(page, ["Weather can't go further right."]);
	await page.keyboard.press('Space');
	await heard(page, ['Weather dropped. Now 2 of 5.']);
	await expect(weather).toBeFocused();
	const moved = ['projects', 'weather', 'today', 'machines', 'earlier'];
	expect(await order(page)).toEqual(moved);
	expect(await reading(page)).toEqual(moved);
	expect(await kinds(page)).toEqual(['move']);

	// Enter does the same, and Escape puts it back without leaving edit mode.
	await page.keyboard.press('Enter');
	await heard(page, [pickedUp('Weather', '2 of 5')]);
	await page.keyboard.press('ArrowDown');
	await heard(page, ['Weather moved down. Now 4 of 5, after Machines, before Earlier today.']);
	await page.keyboard.press('Escape');
	await heard(page, ['Move cancelled. Weather is back.']);
	await editing(page, true);
	expect(await order(page)).toEqual(moved);
	await expect(weather).toBeFocused();
	expect(await kinds(page)).toEqual(['move']);

	await page.keyboard.press('s');
	await heard(page, ['Weather is now Small. Today shrank to Small to fit.']);
	await expect(group(page, 'Weather, Small, 2 of 5')).toBeVisible();
	await page.keyboard.press('Shift+L');
	await expect(group(page, 'Weather, Large, 2 of 5')).toBeVisible();
	await forget(page);
	await page.keyboard.press('l');
	await heard(page, ['Weather is already Large.']);

	await tile(page, 'machines').focus();
	await page.keyboard.press('l');
	await heard(page, ['Machines is now Large. Today shrank to Medium to make room.']);
	await expect(tile(page, 'machines')).toBeFocused();
	await expect(tile(page, 'today')).toHaveAccessibleDescription('Shrunk to fit');

	await tile(page, 'earlier').focus();
	await page.keyboard.press('Delete');
	await heard(page, ['Earlier today hidden. Add it back with Add widget.']);
	await expect(button(page, 'Add widget')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('menuitem', { name: 'Earlier today' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(tile(page, 'earlier')).toBeFocused();
	// Whatever gave up room for it is named in the same breath.
	const [added] = await page.evaluate(() => (window as unknown as EditPage).said);
	expect(added).toMatch(/^Earlier today added at the end\.( .+ shrank .*to make room\.)?$/);
	await forget(page);

	await button(page, 'Reset').focus();
	await page.keyboard.press('Enter');
	await heard(page, ['Home reset to the default layout.']);
	// The toast shows it and doesn't say it a second time.
	await expect(page.locator('[data-toast-id]')).toContainText('Home reset');
	await expect(page.locator('[data-part="toast-status"]')).toHaveText('');
	await page.locator('[data-toast-id]').getByRole('button', { name: 'Undo' }).press('Enter');
	await heard(page, ['Reset undone.']);

	await page.keyboard.press('Escape');
	await editing(page, false);
	await heard(page, ['Done editing.']);
	await expect(editButton(page)).toBeFocused();
	expect(errors).toEqual([]);
});

test('a size with no room is refused aloud, and a second press says it again', async ({ page }) => {
	await edit(page, {}, tight);
	await page.keyboard.press('s');
	await heard(page, ['Weather is now Small.']);
	const refusal = 'No room for Large. Hide a widget or pick Medium.';
	await page.keyboard.press('l');
	await heard(page, [refusal]);
	await expect(tile(page, 'weather')).toHaveAccessibleDescription(refusal);
	await expect(tile(page, 'weather')).toBeFocused();
	await page.keyboard.press('l');
	await heard(page, [refusal]);
	expect(await kinds(page)).toEqual(['resize']);
});

test('right to left, the arrows still go the way they point', async ({ page }) => {
	const errors = await open(page);
	await page.evaluate(() => (document.documentElement.dir = 'rtl'));
	await editButton(page).focus();
	await page.keyboard.press('Enter');
	await editing(page, true);
	await expect(tile(page, 'weather')).toBeFocused();
	await forget(page);
	const x = async (id: string) => (await slot(page, id).boundingBox())!.x;
	expect(await x('projects')).toBeLessThan(await x('weather'));
	await page.keyboard.press('Space');
	await heard(page, [pickedUp('Weather', '1 of 5')]);
	await page.keyboard.press('ArrowRight');
	await heard(page, ["Weather can't go further right. Needs you stays first."]);
	await page.keyboard.press('ArrowLeft');
	await heard(page, ['Weather moved left. Now 2 of 5, after Projects, before Today.']);
	expect(await x('weather')).toBeLessThan(await x('projects'));
	await page.keyboard.press('Space');
	expect(await kinds(page)).toEqual(['move']);
	expect(errors).toEqual([]);
});

test('stacked: up and down move it, sideways only swaps a pair, and the page follows', async ({
	page
}) => {
	const errors = await edit(page, {}, phone);
	await tile(page, 'machines').focus();
	await page.keyboard.press('Space');
	await heard(page, [pickedUp('Machines', '4 of 5')]);
	await page.keyboard.press('ArrowRight');
	await heard(page, ['Machines moved right. Now 5 of 5, after Earlier today.']);
	await page.keyboard.press('ArrowRight');
	await heard(page, ["Machines can't go further right."]);
	await page.keyboard.press('ArrowLeft');
	await heard(page, ['Machines moved left. Now 4 of 5, after Projects, before Earlier today.']);
	const inView = () =>
		slot(page, 'machines').evaluate((node) => {
			const box = node.getBoundingClientRect();
			return box.top >= 0 && box.bottom <= document.documentElement.clientHeight - 112;
		});
	for (const place of ['3 of 5', '2 of 5', '1 of 5']) {
		await page.keyboard.press('ArrowUp');
		await expect(group(page, `Machines, Small, ${place}`)).toBeVisible();
		await expect.poll(inView).toBe(true);
	}
	await forget(page);
	await page.keyboard.press('ArrowUp');
	await heard(page, ["Machines can't go further up. Needs you stays first."]);
	for (let press = 0; press < 3; press++) await page.keyboard.press('ArrowDown');
	await expect(group(page, 'Machines, Small, 4 of 5')).toBeVisible();
	await expect.poll(inView).toBe(true);
	await expect(tile(page, 'machines')).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('Enter');
	expect(await kinds(page)).toEqual(['move']);
	await expect(tile(page, 'machines')).toBeFocused();
	expect(errors).toEqual([]);
});

test('by context menu alone: edit, move, resize and hide, from a right-click', async ({ page }) => {
	const errors = await open(page);
	await tile(page, 'weather').click({ button: 'right' });
	await expectAriaSnapshot(
		menu(page, 'Weather'),
		`
- menu "Weather":
  - menuitem "Edit home"
  - separator
  - group "Size":
    - text: Size
    - menuitemradio "Small"
    - menuitemradio "Medium"
    - menuitemradio "Large" [checked]
  - separator
  - menuitem "Move earlier" [disabled]
  - menuitem "Move later"
  - separator
  - menuitem "Hide"
`
	);
	await page.getByRole('menuitem', { name: 'Edit home' }).click();
	await editing(page, true);
	await heard(page, [intro]);
	await expect(tile(page, 'weather')).toBeFocused();
	await expect(page.getByRole('menu')).toHaveCount(0);

	const choose = async (id: string, item: string) => {
		await tile(page, id).click({ button: 'right' });
		await page.getByRole('menu').getByText(item, { exact: true }).click();
		await expect(page.getByRole('menu')).toHaveCount(0);
	};
	await choose('weather', 'Move later');
	await heard(page, ['Weather moved later. Now 2 of 5, after Projects, before Today.']);
	await expect(tile(page, 'weather')).toBeFocused();
	await choose('weather', 'Move earlier');
	await heard(page, ['Weather moved earlier. Now 1 of 5, before Projects.']);
	await choose('machines', 'Large');
	await heard(page, ['Machines is now Large. Today shrank to Medium to make room.']);
	await expect(tile(page, 'machines')).toBeFocused();
	await choose('today', 'Hide');
	await heard(page, ['Today hidden. Add it back with Add widget.']);
	await expect(button(page, 'Add widget')).toBeFocused();
	expect(await kinds(page)).toEqual(['move', 'move', 'resize', 'hide']);

	// Nothing to enter once editing, and a press outside only closes the menu.
	await tile(page, 'weather').click({ button: 'right' });
	await expect(menu(page, 'Weather')).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Edit home' })).toHaveCount(0);
	await page.mouse.click(10, 500);
	await expect(page.getByRole('menu')).toHaveCount(0);
	await editing(page, true);
	expect(errors).toEqual([]);
});

for (const key of ['ContextMenu', 'Shift+F10']) {
	test(`${key} opens the menu at the widget, and Escape and Tab give focus back`, async ({
		page
	}) => {
		const errors = await open(page);
		await tile(page, 'projects').focus();
		await page.keyboard.press(key);
		await expect(page.getByRole('menuitem', { name: 'Edit home' })).toBeFocused();
		const box = (await menu(page, 'Projects').boundingBox())!;
		const at = (await slot(page, 'projects').boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(at.x);
		expect(box.x).toBeLessThan(at.x + 60);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('menu')).toHaveCount(0);
		await expect(tile(page, 'projects')).toBeFocused();
		await editing(page, false);
		await page.keyboard.press(key);
		await expect(page.getByRole('menuitem', { name: 'Edit home' })).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('menu')).toHaveCount(0);
		await expect(tile(page, 'projects')).toBeFocused();

		// A choice outside edit mode lands in it, said as one thing.
		await page.keyboard.press(key);
		await expect(page.getByRole('menuitem', { name: 'Edit home' })).toBeFocused();
		await page.keyboard.press('h');
		await expect(page.getByRole('menuitem', { name: 'Hide' })).toBeFocused();
		await page.keyboard.press('Enter');
		await editing(page, true);
		await heard(page, ['Editing home. Projects hidden. Add it back with Add widget.']);
		await expect(button(page, 'Add widget')).toBeFocused();
		await page.keyboard.press('Escape');
		await editing(page, false);
		await expect(editButton(page)).toBeFocused();

		// From one of the widget's own controls, focus goes back to that control.
		await editButton(page).press('Enter');
		await button(page, 'Hide Weather').focus();
		await page.keyboard.press(key);
		await expect(menu(page, 'Weather')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(button(page, 'Hide Weather')).toBeFocused();
		await editing(page, true);
		expect(errors).toEqual([]);
	});
}

test('a mouse held still opens the menu when it is let go', async ({ page }) => {
	const errors = await open(page);
	const box = (await slot(page, 'weather').boundingBox())!;
	await page.mouse.move(box.x + 200, box.y + 200);
	await page.mouse.down();
	await expect(slot(page, 'weather')).toHaveAttribute('data-lifted', 'true');
	await expect(page.getByRole('menu')).toHaveCount(0);
	await page.mouse.up();
	await expect(menu(page, 'Weather')).toBeVisible();
	await editing(page, true);
	const at = (await menu(page, 'Weather').boundingBox())!;
	expect(Math.abs(at.x - box.x - 200)).toBeLessThan(12);
	await page.getByRole('menuitem', { name: 'Move later' }).click();
	expect(await kinds(page)).toEqual(['move']);
	await expect(tile(page, 'weather')).toBeFocused();
	expect(errors).toEqual([]);
});

for (const host of ['claude-fullscreen', 'codex']) {
	test(`${host} has no edit mode, so no widget menu and nothing to say`, async ({ page }) => {
		await open(page, { host });
		await tile(page, 'weather').click({ button: 'right' });
		await tile(page, 'weather').focus();
		await page.keyboard.press('Shift+F10');
		await page.waitForTimeout(200);
		await expect(page.getByRole('menu')).toHaveCount(0);
		await expect(page.locator('[data-part="announcements"]')).toHaveCount(0);
		await expect(root(page).getByRole('group')).toHaveCount(0);
	});
}

test('an inline card has no widget menu; Edit asks for fullscreen there', async ({ page }) => {
	await open(page, { display: 'inline' });
	await tile(page, 'weather').click({ button: 'right' });
	await page.waitForTimeout(200);
	await expect(page.getByRole('menu')).toHaveCount(0);
});

test('a layout from the app in the middle of a keyboard move ends it cleanly', async ({ page }) => {
	const errors = await edit(page);
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowRight');
	await forget(page);
	const next: Layout = {
		version: 1,
		formFactor: 'wide',
		order: ['earlier', 'machines', 'today', 'projects', 'weather'],
		preferredSizes: { weather: 'M', projects: 'L', today: 'L', machines: 'M', earlier: 'M' },
		hidden: []
	};
	await receive(page, next);
	await heard(page, ['Move cancelled. The layout changed.']);
	await expect(root(page).locator('[data-held]')).toHaveCount(0);
	expect(await reading(page)).toEqual(next.order);
	await expect(tile(page, 'weather')).toBeFocused();
	// The next Space picks it up again rather than dropping the old move.
	await page.keyboard.press('Space');
	await heard(page, [pickedUp('Weather', '5 of 5')]);
	await receive(page, { ...next, hidden: ['weather'] });
	await expect(tile(page, 'weather')).toHaveCount(0);
	await expect.poll(() => focusLost(page)).toBe(false);
	// The widget whose menu is open can go too.
	await tile(page, 'today').click({ button: 'right' });
	await expect(menu(page, 'Today')).toBeVisible();
	await receive(page, { ...next, hidden: ['weather', 'today'] });
	await expect(page.getByRole('menu')).toHaveCount(0);
	await expect.poll(() => focusLost(page)).toBe(false);
	expect(await intents(page)).toEqual([]);
	expect(errors).toEqual([]);
});

test('another form of the board ends a move, and focus stays on the widget', async ({ page }) => {
	const errors = await edit(page);
	await tile(page, 'projects').focus();
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowLeft');
	await forget(page);
	await page.setViewportSize({ width: phone[0], height: phone[1] });
	await page.evaluate(
		([w, h]) =>
			(window as unknown as EditPage).kneadHostStub.update({
				width: { kind: 'max', px: w },
				height: { kind: 'max', px: h }
			}),
		phone
	);
	await expect(root(page)).toHaveAttribute('data-form', 'narrow');
	await expect(root(page).locator('[data-held]')).toHaveCount(0);
	await heard(page, ['Move cancelled. The layout changed.']);
	await expect(tile(page, 'projects')).toBeFocused();
	expect(await reading(page)).toEqual(['weather', 'today', 'projects', 'machines', 'earlier']);
	expect(await intents(page)).toEqual([]);
	expect(errors).toEqual([]);
});

for (const how of ['Tab', 'a press elsewhere']) {
	test(`${how} puts a held widget back, and edit mode goes on`, async ({ page }) => {
		await edit(page);
		await page.keyboard.press('Space');
		await page.keyboard.press('ArrowRight');
		await forget(page);
		if (how === 'Tab') await page.keyboard.press('Tab');
		else await page.mouse.click(10, 500);
		await heard(page, ['Move cancelled. Weather is back.']);
		await editing(page, true);
		expect((await order(page))[0]).toBe('weather');
		expect(await intents(page)).toEqual([]);
	});
}

test('a result is only said once the app shows it', async ({ page }) => {
	await edit(page, { save: 'never' });
	await page.keyboard.press('s');
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Space');
	await expect.poll(() => kinds(page)).toEqual(['resize', 'move']);
	await page.waitForTimeout(400);
	await heard(page, [
		pickedUp('Weather', '1 of 5'),
		'Weather moved right. Now 2 of 5, after Projects, before Today.'
	]);
	await page.keyboard.press('Escape');
	// Nothing was saved, so it isn't claimed.
	await heard(page, ['Done editing.']);

	await edit(page, { save: 'later' });
	await page.keyboard.press('Space');
	await page.keyboard.press('ArrowRight');
	await forget(page);
	// The app answers 300ms after the drop, and that is when it is said.
	await page.evaluate(() => {
		const view = window as unknown as EditPage & { early: number };
		const { intents } = view.kneadBoard;
		const look = () => {
			if (!intents.length) return void requestAnimationFrame(look);
			view.early = view.said.length;
		};
		look();
	});
	await page.keyboard.press('Space');
	await heard(page, ['Weather dropped. Now 2 of 5.']);
	expect(await page.evaluate(() => (window as unknown as { early: number }).early)).toBe(0);
	await expect(tile(page, 'weather')).toBeFocused();
});

test('keys held down act once, and modified keys are left to the browser', async ({ page }) => {
	await edit(page);
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.down('Enter');
	await page.keyboard.up('Enter');
	await expect(slot(page, 'weather')).toHaveAttribute('data-held', 'true');
	await heard(page, [pickedUp('Weather', '1 of 5')]);
	await page.keyboard.down('ArrowLeft');
	await page.keyboard.down('ArrowLeft');
	await page.keyboard.up('ArrowLeft');
	await heard(page, ["Weather can't go further left. Needs you stays first."]);
	await page.keyboard.press('Escape');
	await page.keyboard.press('Control+s');
	await page.keyboard.press('Alt+l');
	expect(await intents(page)).toEqual([]);
	// A mouse press on a widget picks nothing up.
	await tile(page, 'weather').click();
	await expect(root(page).locator('[data-held]')).toHaveCount(0);
});

test('a dragged widget is announced where it lands, without the keyboard words', async ({
	page
}) => {
	await edit(page);
	const from = (await slot(page, 'weather').boundingBox())!;
	const to = (await slot(page, 'projects').boundingBox())!;
	await page.mouse.move(from.x + 200, from.y + 200);
	await page.mouse.down();
	await page.mouse.move(to.x + 200, to.y + 200, { steps: 6 });
	await expect.poll(async () => (await order(page))[0]).toBe('projects');
	await page.mouse.up();
	await heard(page, ['Weather dropped. Now 2 of 5.']);
});

test('in edit mode each widget is a group, and Tab goes through its controls', async ({ page }) => {
	await edit(page);
	await expectAriaSnapshot(
		group(page, 'Weather, Large, 1 of 5'),
		`
- group "Weather, Large, 1 of 5":
  - button "Weather"
  - radiogroup "Weather size":
    - radio "Small"
    - radio "Medium"
    - radio "Large" [checked]
  - button "Hide Weather"
`
	);
	await page.keyboard.press('Tab');
	await expect(
		page.getByRole('radiogroup', { name: 'Weather size' }).getByRole('radio', { name: 'Large' })
	).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(button(page, 'Hide Weather')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(tile(page, 'projects')).toBeFocused();
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`${motion}: a widget held by the keyboard is raised and still, and slides within policy`, async ({
		page
	}) => {
		const errors = await edit(page, { motion });
		await page.keyboard.press('Space');
		const body = slot(page, 'weather').locator('[data-board-body]');
		await expect
			.poll(() => body.evaluate((node) => getComputedStyle(node).scale.replace('none', '1')))
			.toBe(motion === 'system' ? '1.04' : '1');
		expect(
			await body.evaluate(
				(node) => node.getAnimations().filter((run) => !(run instanceof CSSTransition)).length
			)
		).toBe(0);
		expect(
			await tile(page, 'weather').evaluate((node) => getComputedStyle(node).outlineStyle)
		).toBe('solid');
		// Quick steps, each interrupting the slide before it.
		for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) await page.keyboard.press(key);
		await page.keyboard.press('Space');
		await expect(tile(page, 'weather')).toBeFocused();
		await expect
			.poll(() =>
				root(page)
					.locator('[data-board-slot]')
					.evaluateAll((nodes) => nodes.flatMap((node) => node.getAnimations()).length)
			)
			.toBe(0);
		expect(await order(page)).toEqual(await reading(page));
		expect(await intents(page)).toHaveLength(1);
		expect(errors).toEqual([]);
	});
}

for (const [name, query, size] of [
	['light', { mode: 'light' }, wide],
	['dark', { mode: 'dark' }, wide],
	['phone', {}, phone]
] as const) {
	test(`axe finds nothing with a widget picked up, and with the menu open: ${name}`, async ({
		page
	}) => {
		await edit(page, query, size);
		await page.keyboard.press('Space');
		await page.screenshot({ path: path.join(evidence, `edit-held-${name}.png`) });
		await expectNoAxeViolations(page, `held ${name}`);
		await page.keyboard.press('Escape');
		await page.keyboard.press('Shift+F10');
		await settled(menu(page, 'Weather'));
		await page.screenshot({ path: path.join(evidence, `edit-menu-${name}.png`) });
		// This page's root wraps its <main>, so what floats is outside that landmark. Everything else
		// about the open menu is checked.
		const open = await new AxeBuilder({ page }).disableRules(['region']).analyze();
		expect(open.violations, `menu ${name}`).toEqual([]);
	});
}

test('a host without floating panels opens the menu in the page', async ({ page }) => {
	await open(page);
	await page.evaluate(() =>
		(window as unknown as EditPage).kneadHostStub.setCapabilities({ floatingPanels: false })
	);
	await tile(page, 'weather').focus();
	await page.keyboard.press('Shift+F10');
	await expect(menu(page, 'Weather')).toBeInViewport();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toHaveCount(0);
	await expect(tile(page, 'weather')).toBeFocused();
});
