// The control gaps a phone app found. /consumer/phone-controls renders the built parts
// at touch density with the app's own labels, buttons and file status.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooserFrom, expectNoAxeViolations, settled, watchErrors } from './part-harness';

const phone = { width: 390, height: 844 };

async function open(page: Page, query = '') {
	await page.setViewportSize(phone);
	await page.goto('/consumer/phone-controls?' + query);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const section = (page: Page, id: string) => page.getByTestId(id);

/** What a finger can hit: each control's box, or its row where a label covers a native radio. */
async function smallTargets(page: Page) {
	return page.locator('main').evaluate((main) =>
		[
			...main.querySelectorAll<HTMLElement>(
				'button, label.segment, [role="combobox"], [data-knead="text-field"] .control, [data-knead="text-area"] .control, [data-knead="number-input"] .control, [data-knead="file-input"] .picker'
			)
		]
			.filter((element) => !element.closest('[data-picker="hidden"]'))
			.map((element) => {
				const { width, height } = element.getBoundingClientRect();
				const name = element.getAttribute('aria-label') ?? element.textContent?.trim();
				return { name, width, height };
			})
			.filter(({ width, height }) => width < 43.99 || height < 43.99)
	);
}

test('every target in the changed parts is at least 44px at touch density', async ({ page }) => {
	const errors = watchErrors(page);
	await open(page);
	await expect(page.getByRole('button', { name: 'Clear search' })).toBeVisible();
	expect(await page.locator('label.segment').count()).toBe(5);
	expect(await smallTargets(page)).toEqual([]);

	// Clear answers across its whole target, not only the drawn circle, and the field keeps its height.
	const clear = page.getByRole('button', { name: 'Clear search' });
	const search = page.getByRole('searchbox', { name: 'Search prints' });
	const well = section(page, 'targets').locator('[data-knead="text-field"] .control');
	const tall = (await well.boundingBox())!.height;
	const box = (await clear.boundingBox())!;
	await page.mouse.click(box.x + 2, box.y + box.height / 2);
	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();
	expect((await well.boundingBox())!.height).toBe(tall);

	await page.getByRole('button', { name: 'About canvas size' }).click();
	await expect(page.getByRole('dialog', { name: 'About canvas size' })).toBeVisible();
	expect((await page.getByRole('button', { name: 'Close' }).boundingBox())!.height).toBeGreaterThan(
		43.99
	);
	expect(errors).toEqual([]);
});

test('a coarse pointer gets the same targets at any density; a mouse keeps the old sizes', async ({
	browser,
	page
}) => {
	test.skip(browser.browserType().name() === 'firefox', 'Playwright’s Firefox has no phone mode');
	const context = await browser.newContext({ viewport: phone, hasTouch: true, isMobile: true });
	try {
		const touch = await context.newPage();
		await open(touch, 'density=comfortable');
		for (const target of [
			touch.locator('label.segment').first(),
			touch.getByRole('button', { name: 'Clear search' })
		]) {
			const box = (await target.boundingBox())!;
			expect(Math.min(box.width, box.height)).toBeGreaterThan(43.99);
		}
	} finally {
		await context.close();
	}
	await open(page, 'density=comfortable');
	expect((await page.locator('label.segment').first().boundingBox())!.height).toBe(34);
	expect((await page.getByRole('button', { name: 'Clear search' }).boundingBox())!.width).toBe(32);
});

test('an icon-only Popover trigger is named by its label and shows only the icon', async ({
	page
}) => {
	await open(page);
	for (const name of ['About canvas size', 'About the grid']) {
		const trigger = page.getByRole('button', { name, exact: true });
		await expect(trigger).toHaveAccessibleName(name);
		await expect(trigger).toHaveText('');
		await expect(trigger.locator('svg')).toHaveCount(1);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('dialog', { name })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(trigger).toBeFocused();
	}
	await expect(page.getByRole('button', { name: 'Copy options' })).toHaveText('Copy options');
});

/** What a Button's visual paints, beyond its text. */
const look = (button: Locator) =>
	button.locator('.visual').evaluate((element) => {
		const style = getComputedStyle(element);
		return {
			edge: `${style.borderTopWidth} ${style.borderTopColor}`,
			fill: style.backgroundColor,
			shadow: style.boxShadow,
			ring: style.outlineStyle === 'none' ? 'none' : `${style.outlineWidth} ${style.outlineColor}`
		};
	});

for (const [mode, forced] of [
	['light', false],
	['dark', false],
	['light', true],
	['dark', true]
] as const) {
	test(`a selected Button is not rest, hover or focus: ${mode}${forced ? ', forced colours' : ''}`, async ({
		page
	}) => {
		if (forced) await page.emulateMedia({ forcedColors: 'active', colorScheme: mode });
		await open(page, 'mode=' + mode);
		const buttons = section(page, 'selected');
		for (const variant of ['secondary', 'ghost', 'quiet', 'primary', 'danger']) {
			const off = buttons.getByRole('button', { name: variant + ' off' });
			const on = buttons.getByRole('button', { name: variant + ' on' });
			await page.mouse.move(0, 0);
			const rest = await look(off);
			const selected = await look(on);
			// The edge or an inner ring marks it, not the fill alone.
			const outline = ({ edge, shadow, ring }: typeof rest) => ({ edge, shadow, ring });
			expect(outline(selected), variant).not.toEqual(outline(rest));
			await off.hover();
			await settled(off.locator('.visual'));
			expect(outline(await look(off)), variant + ' hover').not.toEqual(outline(selected));
			await on.hover();
			await settled(on.locator('.visual'));
			// Filled buttons already lift under the pointer, so their shadow may change; the mark doesn't.
			const hovered = await look(on);
			expect([hovered.edge, hovered.ring], variant + ' selected hover').toEqual([
				selected.edge,
				selected.ring
			]);
			// Focus draws outside the button and leaves both looks as they were.
			await page.mouse.move(0, 0);
			await off.focus();
			await page.keyboard.press('Tab');
			await expect(on).toBeFocused();
			await expect(on).toHaveCSS('outline-style', 'solid');
			await settled(on.locator('.visual'));
			expect(await look(on), variant + ' focused').toEqual(selected);
			// Selecting never moves its neighbours.
			expect((await on.boundingBox())!.height).toBe((await off.boundingBox())!.height);
		}
		const work = buttons.getByRole('button', { name: 'work' });
		const queue = buttons.getByRole('button', { name: 'queue' });
		await queue.click();
		await page.mouse.move(0, 0);
		await expect(queue).toHaveAttribute('aria-current', 'page');
		expect(await look(queue)).toEqual(
			await look(buttons.getByRole('button', { name: 'quiet on' }))
		);
		expect(await look(work)).toEqual(
			await look(buttons.getByRole('button', { name: 'quiet off' }))
		);
		if (forced) {
			const highlight = await page.evaluate(() => {
				const probe = document.createElement('span');
				probe.style.cssText = 'forced-color-adjust: none; color: Highlight';
				document.querySelector('[data-knead-theme]')!.append(probe);
				const colour = getComputedStyle(probe).color;
				probe.remove();
				return colour;
			});
			expect((await look(queue)).ring).toBe('2px ' + highlight);
		}
	});
}

test('an error changes each border and is announced once', async ({ page }) => {
	await open(page);
	const errors = section(page, 'errors');
	// Every change to a live region that leaves the error's words in it is one announcement.
	await page.evaluate(() => {
		const said: string[] = [];
		Object.assign(window, { said });
		new MutationObserver((changes) => {
			const regions = new Set(
				changes
					.map(({ target }) =>
						(target instanceof Element ? target : target.parentElement)?.closest(
							'[role="status"], [role="alert"], [aria-live]'
						)
					)
					.filter((region) => region?.textContent?.includes('Use a shorter value.'))
			);
			for (const region of regions)
				said.push(region!.closest('[data-knead]')!.getAttribute('data-knead')!);
		}).observe(document.body, { subtree: true, childList: true, characterData: true });
	});
	const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said);
	const wells = errors.locator('.knead-field-frame .control');
	const edges = () =>
		wells.evaluateAll((all) =>
			all.map((well) => {
				const style = getComputedStyle(well);
				return `${style.borderTopWidth} ${style.borderTopColor}`;
			})
		);
	const before = await edges();
	await errors.getByRole('button', { name: 'Toggle errors' }).click();
	const title = errors.getByRole('textbox', { name: 'Title' });
	await expect(title).toHaveAccessibleDescription('Use a shorter value.');
	const after = await edges();
	for (const index of [0, 1, 2, 3]) expect(after[index]).not.toBe(before[index]);
	expect(after[4]).toBe(before[4]);
	const once = ['checkbox', 'number-input', 'select', 'text-area', 'text-field'];
	await expect.poll(async () => [...(await said())].sort()).toEqual(once);
	// Typing with the same error standing says nothing more, and the words appear once per field.
	await title.fill('Morning light again');
	expect([...(await said())].sort()).toEqual(once);
	await expect(errors.getByText('Use a shorter value.')).toHaveCount(4);

	// The app's own message: only the border changes.
	await errors.getByRole('button', { name: 'Toggle own error' }).click();
	await expect(errors.getByRole('textbox', { name: 'Seed' })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	expect((await edges())[4]).toBe(after[0]);
	expect([...(await said())].sort()).toEqual(once);
});

test('a compact Checkbox is one row, and pending stays distinct from checked', async ({ page }) => {
	await open(page);
	const compact = section(page, 'compact');
	const grid = compact.getByRole('checkbox', { name: 'Show the grid' });
	const mark = grid.locator('.mark');
	await expect(grid).toHaveText('');
	await expect(grid).toHaveAccessibleDescription(/Only while you edit/);
	await grid.scrollIntoViewIfNeeded();
	const label = (await compact.getByText('Show the grid').boundingBox())!;
	const box = (await mark.boundingBox())!;
	expect(label.x).toBeGreaterThan(box.x + box.width);
	expect(Math.abs(label.y + label.height / 2 - (box.y + box.height / 2))).toBeLessThan(2);
	const framed = compact.locator('[data-layout="field"]').first();
	const row = compact.locator('[data-layout="inline"]').nth(4);
	expect((await row.boundingBox())!.height).toBeLessThan((await framed.boundingBox())!.height);

	// The words are part of the target.
	await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
	await expect(grid).toHaveAttribute('aria-checked', 'false');
	await expect(grid).toHaveAttribute('aria-busy', 'true');
	await expect(mark).toHaveCSS('border-style', 'dashed');
	await expect(compact.getByText('Pending: requested Checked')).toBeVisible();
	await compact.getByRole('button', { name: 'Confirm the grid' }).click();
	await expect(grid).toHaveAttribute('aria-checked', 'true');
	await expect(mark).toHaveCSS('border-style', 'solid');
	await expect(compact.getByText(/Pending/)).toHaveCount(1); // the never-confirmed one

	const keep = compact.getByRole('checkbox', { name: /Keep matching sizes/ });
	await expect(keep).toHaveText(/Together/);
	// The box sits with the first line of a label that wraps.
	const words = (await compact.getByText(/Keep matching sizes/).boundingBox())!;
	const tick = (await keep.locator('.mark').boundingBox())!;
	expect(words.height).toBeGreaterThan(60);
	expect(tick.y + tick.height / 2 - words.y).toBeLessThan(24);
	await keep.focus();
	// Firefox rings only what the keyboard reached.
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Space');
	await expect(keep).toHaveText('Apart');
	await expect(mark).toHaveCSS('outline-style', 'none');
	await expect(keep.locator('.mark')).toHaveCSS('outline-style', 'solid');
	await expect(compact.getByRole('checkbox', { name: 'Framed', exact: true })).toHaveText(
		'Dropped'
	);
	await expect(compact.getByRole('checkbox', { name: 'Framed, no state' })).toHaveText('✓');
	await expect(compact.getByRole('button', { name: 'Unknown: No confirmed value' })).toBeVisible();
	await expect(compact.getByText('No confirmed value', { exact: true })).toBeVisible();
	await expect(compact.getByRole('checkbox', { name: 'Locked' })).toBeDisabled();
});

test('a field named by the app is named once, on screen and to a screen reader', async ({
	page
}) => {
	await open(page);
	const labelled = section(page, 'labelled');
	const fields: [string, string, Parameters<Page['getByRole']>[0]][] = [
		['own-text', 'App title', 'textbox'],
		['own-area', 'App prompt', 'textbox'],
		['own-number', 'App width', 'spinbutton'],
		['own-select', 'App size', 'combobox'],
		['own-switch', 'App alerts', 'switch'],
		['own-check', 'App grid', 'checkbox']
	];
	for (const [id, name, role] of fields) {
		await expect(labelled.getByRole(role, { name, exact: true })).toHaveAttribute('id', id);
		await expect(labelled.getByText(name, { exact: true })).toHaveCount(1);
		await expect(page.locator(`label[for="${id}"]`)).toHaveCount(1);
	}
	await expect(page.locator('#own-file')).toHaveAccessibleName('App file');
	await expect(labelled.getByText('App file')).toHaveCount(1);
	await expect(labelled.getByRole('group')).toHaveCount(0);
	// The words appear as the label and as the control's name, and nowhere else.
	const tree = await labelled.ariaSnapshot();
	expect(tree.match(/App title/g)).toHaveLength(2);
	expect(tree.match(/App file/g)).toHaveLength(2);
	await expect(
		labelled.getByRole('button', { name: 'App sync No confirmed value', exact: true })
	).toBeVisible();
	await expect(labelled.getByRole('textbox', { name: 'Fallback name' })).toBeVisible();
	await labelled.getByText('App title').click();
	await expect(page.locator('#own-text')).toBeFocused();
	await labelled.getByRole('combobox', { name: 'App size' }).click();
	await expect(page.getByRole('listbox', { name: 'App size', exact: true })).toBeVisible();
});

test("a required FileInput opens from the app's button and leaves the status to the app", async ({
	page
}) => {
	const errors = watchErrors(page);
	await open(page);
	const file = section(page, 'file');
	const input = page.locator('#photo');
	await expect(input).toHaveAttribute('aria-required', 'true');
	await expect(input).toHaveAccessibleName('Photo');
	await expect(input).toHaveAccessibleDescription('The studio photo is in use');
	await expect(file.getByText(/No files selected|At least one file/)).toHaveCount(0);
	await expect(file.getByRole('group')).toHaveCount(0);

	const choose = async (name: string, chosen: string) => {
		await file.getByRole('button', { name }).focus();
		await (
			await chooserFrom(page, () => page.keyboard.press('Enter'))
		).setFiles({ name: chosen, mimeType: 'image/png', buffer: Buffer.from('fixture') });
	};
	await choose('Choose photo', 'dusk.png');
	await expect(input).toHaveAccessibleDescription('Using dusk.png');
	await expect(page.getByTestId('replaced')).toHaveText('');
	await choose('Replace photo', 'dawn.png');
	await expect(input).toHaveAccessibleDescription('Using dawn.png');
	await expect(page.getByTestId('replaced')).toHaveText('photo-1');
	await choose('Choose photo', 'noon.png');
	await expect(page.getByTestId('replaced')).toHaveText('');

	// Hidden from sight, still in Tab order, and in view while the keyboard is on it.
	const well = file.locator('[data-knead="file-input"] .control');
	expect((await well.boundingBox())!.width).toBeLessThanOrEqual(1);
	const button = file.getByRole('button', { name: 'Choose photo' });
	await button.focus();
	const top = await button.evaluate((element) => (element as HTMLElement).offsetTop);
	await page.keyboard.press('Shift+Tab');
	await expect(input).toBeFocused();
	expect((await well.boundingBox())!.height).toBeGreaterThan(43.99);
	await expect(well).toHaveCSS('outline-style', 'solid');
	expect(await button.evaluate((element) => (element as HTMLElement).offsetTop)).toBe(top);
	await button.focus();
	expect((await well.boundingBox())!.width).toBeLessThanOrEqual(1);

	await file.getByRole('button', { name: 'Lock photo' }).click();
	await expect(input).toBeDisabled();
	let opened = false;
	page.on('filechooser', () => (opened = true));
	await file.getByRole('button', { name: 'Choose photo' }).click();
	await page.evaluate(() => new Promise(requestAnimationFrame));
	expect(opened).toBe(false);
	expect(errors).toEqual([]);
});

for (const mode of ['light', 'dark'] as const) {
	test(`axe and the 390px width hold with every error showing, ${mode}`, async ({ page }) => {
		await open(page, 'mode=' + mode);
		await section(page, 'errors').getByRole('button', { name: 'Toggle errors' }).click();
		await expect(page.getByText('Use a shorter value.').first()).toBeVisible();
		await page.mouse.move(0, 0);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		await expectNoAxeViolations(page, 'phone controls ' + mode);
		await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			391
		);
	});
}
