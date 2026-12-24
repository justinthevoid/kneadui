// Menu. /consumer/menu renders the built @kneadui/core/menu under each stub host: it floats
// into the Knead root's one portal target where the host allows floating panels, and sits inline
// after its trigger where it forbids them; either way it works by keyboard alone with Bits UI's
// menu pattern, emits each item's intent once, keeps clear of the host's bottom inset and follows
// the motion policy.
import { expect, test, type Page } from '@playwright/test';
import {
	expectAriaSnapshot,
	expectAxeInModes,
	expectClearOfInset,
	expectMotion,
	openPart,
	portalOf,
	runningOnOpen,
	viewport,
	watchErrors,
	type PartQuery
} from './part-harness.ts';

let pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
	pageErrors = watchErrors(page);
	await page.setViewportSize(viewport);
});

test.afterEach(() => {
	expect(pageErrors).toEqual([]);
});

const open = (page: Page, query: PartQuery) => openPart(page, 'menu', query);
const trigger = (page: Page, name = 'More actions') =>
	page.getByRole('button', { name, exact: true });
const menuOf = (page: Page, name = 'More actions') => page.getByRole('menu', { name });
const menuRoot = (page: Page, name = 'More actions') =>
	page.locator('[data-knead="menu"]').filter({ has: trigger(page, name) });
const item = (page: Page, name: string) => menuOf(page).getByRole('menuitem', { name });
/** The actions menu: a `menu` named by its trigger, holding its items. */
const menuSnapshot = `
	- menu "More actions":
	  - menuitem "Rename"
	  - menuitem "Duplicate" [disabled]
	  - menuitem "Archive"
	  - separator
	  - menuitem "Delete"
`;
const chosen = (page: Page) => page.locator('[data-log="select"] li');
const openChanges = (page: Page) => page.locator('[data-log="open-change"] li');

test('the sub-path Menu is the root entry component, and ref is its root', async ({ page }) => {
	await open(page, { host: 'chatgpt' });
	await expect(page.getByTestId('same-menu')).toHaveText('Same Menu: true');
	await expect(page.getByTestId('menu-ref')).toHaveText('Menu ref: menu');
});

test('chatgpt: Enter opens it in the portal target with the first item focused', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const button = trigger(page);
	await expect(menuRoot(page)).toHaveAttribute('data-placement', 'floating');
	await expect(button).toHaveAttribute('aria-haspopup', 'menu');
	await expect(button).toHaveAttribute('aria-expanded', 'false');

	await button.focus();
	await page.keyboard.press('Enter');
	const menu = menuOf(page);
	await expect(menu).toBeVisible();
	await expect(portalOf(page).getByRole('menu', { name: 'More actions' })).toBeVisible();
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await expect(menuRoot(page)).toHaveAttribute('data-state', 'open');
	await expect(item(page, 'Rename')).toBeFocused();
	await expectAriaSnapshot(menu, menuSnapshot);
	// Positioned by Bits, through its floating wrapper, at the menu's place in the shared order.
	const wrapper = await menu.evaluate((element) => {
		const style = getComputedStyle(element.parentElement!);
		return { position: style.position, zIndex: style.zIndex };
	});
	expect(['fixed', 'absolute']).toContain(wrapper.position);
	expect(wrapper.zIndex).toBe('100');

	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(button).toBeFocused();
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(portalOf(page).locator('*')).toHaveCount(0);
});

for (const [label, query] of [
	['chatgpt (floating)', { host: 'chatgpt' }],
	['claude-fullscreen (inline)', { host: 'claude-fullscreen' }],
	['chatgpt with floating panels off (inline)', { host: 'chatgpt', floating: 'off' }]
] as const) {
	test(`${label}: arrows move past the disabled item, Enter chooses once and closes`, async ({
		page
	}) => {
		await open(page, query);
		const button = trigger(page);
		const inline = label.includes('inline');
		await expect(menuRoot(page)).toHaveAttribute('data-placement', inline ? 'inline' : 'floating');

		// ArrowDown opens it too, on the first item.
		await button.focus();
		await page.keyboard.press('ArrowDown');
		await expect(menuOf(page)).toBeVisible();
		await expect(item(page, 'Rename')).toBeFocused();
		if (inline) {
			await expect(portalOf(page).locator('*')).toHaveCount(0);
			const layout = await menuOf(page).evaluate((element) => {
				const before = element.closest('[data-knead="menu"]')!.querySelector('button')!;
				return {
					position: getComputedStyle(element).position,
					afterTrigger: Boolean(
						before.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
					)
				};
			});
			expect(layout).toEqual({ position: 'static', afterTrigger: true });
		}

		// Duplicate is disabled: the arrow skips it.
		await page.keyboard.press('ArrowDown');
		await expect(item(page, 'Archive')).toBeFocused();
		await page.keyboard.press('End');
		await expect(item(page, 'Delete')).toBeFocused();
		await page.keyboard.press('Home');
		await expect(item(page, 'Rename')).toBeFocused();
		// Typeahead.
		await page.keyboard.press('a');
		await expect(item(page, 'Archive')).toBeFocused();
		// Wraps from the last to the first.
		await page.keyboard.press('ArrowDown');
		await expect(item(page, 'Delete')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(item(page, 'Rename')).toBeFocused();

		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(menuOf(page)).toBeHidden();
		await expect(button).toBeFocused();
		await expect(chosen(page)).toHaveText(['Archive']);

		// Space opens it; clicking the disabled item fires nothing and leaves it open.
		await page.keyboard.press('Space');
		await expect(menuOf(page)).toBeVisible();
		await item(page, 'Duplicate').click({ force: true });
		await expect(menuOf(page)).toBeVisible();
		await expect(chosen(page)).toHaveText(['Archive']);
		// A click on an item chooses it.
		await item(page, 'Delete').click();
		await expect(menuOf(page)).toBeHidden();
		await expect(chosen(page)).toHaveText(['Archive', 'Delete']);
		await expect(openChanges(page)).toHaveText(['open', 'closed', 'open', 'closed']);
	});
}

test('claude-fullscreen: the inline menu is named by its trigger, leaves the page scrollable, and Escape closes it', async ({
	page
}) => {
	await open(page, { host: 'claude-fullscreen' });
	const button = trigger(page);
	const bodyOverflow = () => page.evaluate(() => getComputedStyle(document.body).overflow);
	const closedOverflow = await bodyOverflow();
	await button.focus();
	await page.keyboard.press('Enter');
	await expect(item(page, 'Rename')).toBeFocused();
	// The inline menu is a menu named by its trigger too.
	await expectAriaSnapshot(menuOf(page), menuSnapshot);
	// Like Popover, the open menu leaves the page scrollable.
	expect(await bodyOverflow()).toBe(closedOverflow);
	await page.keyboard.press('Escape');
	await expect(menuOf(page)).toBeHidden();
	await expect(button).toBeFocused();
	await expect(chosen(page)).toHaveCount(0);
});

for (const host of ['telegram', 'plain-web'] as const) {
	test(`${host}: floating panels are allowed, so it floats in the portal target`, async ({
		page
	}) => {
		await open(page, { host });
		await expect(menuRoot(page)).toHaveAttribute('data-placement', 'floating');
		await trigger(page).click();
		await expect(portalOf(page).getByRole('menu', { name: 'More actions' })).toBeVisible();
	});
}

test('a menu under a nested dark provider portals to the root and keeps dark tokens', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	await trigger(page, 'Dark actions').click();
	const menu = portalOf(page).getByRole('menu', { name: 'Dark actions' });
	await expect(menu).toBeVisible();
	await expect(menu).toHaveAttribute('data-mode', 'dark');
	const colours = await menu.evaluate((element) => {
		const nested = document
			.querySelector('[data-fixture="nested"]')!
			.closest<HTMLElement>('[data-knead-theme]')!;
		return { content: getComputedStyle(element).color, nested: getComputedStyle(nested).color };
	});
	expect(colours.content).toBe(colours.nested);
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`motion=${motion}: the entrance ${motion === 'system' ? 'plays' : motion === 'reduced' ? 'only fades, within 120ms' : 'holds still'}`, async ({
		page
	}) => {
		await open(page, { host: 'chatgpt', motion });
		const running = await runningOnOpen(page, 'More actions', '[role="menu"]');
		expectMotion(motion, running);
		await expect(menuOf(page)).toBeVisible();
	});
}

test('chatgpt: a menu near the bottom opens above its trigger, clear of the bottom inset', async ({
	page
}) => {
	await open(page, { host: 'chatgpt' });
	const button = trigger(page, 'Low actions');
	const box = (await button.boundingBox())!;
	expect(Math.round(viewport.height - (box.y + box.height))).toBe(250);
	await button.click();
	const menu = page.getByRole('menu', { name: 'Low actions' });
	await expect(menu).toBeVisible();
	await expectClearOfInset(page, menu);
	const placed = (await menu.boundingBox())!;
	// It would fit below without the inset, so only the inset makes it open above.
	expect(250 - 6 - placed.height).toBeGreaterThanOrEqual(8);
	expect(placed.y + placed.height).toBeLessThanOrEqual(box.y);
});

test('an open menu has no axe violations, floating and inline, light and dark', async ({
	page
}) => {
	const openMenu = async (page: Page) => {
		await trigger(page).click();
		return menuOf(page);
	};
	await expectAxeInModes(page, 'menu', { host: 'chatgpt' }, openMenu);
	await expectAxeInModes(page, 'menu', { host: 'claude-fullscreen' }, openMenu);
});
