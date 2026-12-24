import { devices, expect, test, type Page, type Locator } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors, portalOf } from './part-harness';

const model = (p: Page) => p.getByRole('combobox', { name: 'Generation model', exact: true });
const notifications = (p: Page) => p.getByRole('switch', { name: 'Notifications', exact: true });
const policy = (p: Page) =>
	p.getByRole('checkbox', { name: 'Hold layouts with intersecting text', exact: true });
const count = (p: Page) => p.getByTestId('intents');
const last = async (p: Page) => JSON.parse((await p.getByTestId('last-intent').textContent())!);
const observed = async (p: Page) => JSON.parse((await p.getByTestId('observed').textContent())!);
const status = (field: Locator) =>
	field.locator('xpath=ancestor::*[@data-outcome][1]').locator('[data-part="outcome"]');
const pressWithoutBlur = (p: Page, name: string) =>
	p.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click());

test('root and subpaths agree; native labels, descriptions and owner-only form participation', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'settings');
	await expect(page.getByTestId('same-parts')).toHaveText('true');
	await expect(model(page)).toHaveText('H3 Image');
	await expect(model(page)).toHaveAccessibleDescription(/Choose the model route/);
	await expect(model(page)).toHaveAttribute('aria-required', 'true');
	await expect(notifications(page)).toHaveAttribute('aria-checked', 'false');
	await expect(policy(page)).toHaveAttribute('aria-checked', 'false');
	await expect(count(page)).toHaveText('0');
	expect(
		await page.locator('form').evaluate((el: HTMLFormElement) => [...new FormData(el).entries()])
	).toEqual([]);
	await page.getByRole('button', { name: 'Observe owner values' }).click();
	await expect(model(page)).toHaveText('MOSS Image (layout)');
	await expect(notifications(page)).toHaveAttribute('aria-checked', 'true');
	await expect(count(page)).toHaveText('0');
	expect(errors).toEqual([]);
});

test('Switch remains visibly off until confirmed, preserves focus and emits one intent', async ({
	page
}) => {
	await openPart(page, 'settings');
	const field = notifications(page);
	await field.focus();
	await page.keyboard.press('Space');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'notifications', value: true });
	await expect(field).toBeFocused();
	await expect(field).toHaveAttribute('aria-checked', 'false');
	await expect(field).toHaveAttribute('aria-disabled', 'true');
	await expect(field).toHaveAttribute('aria-busy', 'true');
	await expect(field).toHaveText('Off');
	await expect(status(field)).toContainText('Pending: requested On');
	await expect(status(field)).toContainText('Last confirmed: Off');
	await page.keyboard.press('Space');
	await page.keyboard.press('Enter');
	await expect(count(page)).toHaveText('1');
	await pressWithoutBlur(page, 'Confirm pending');
	await expect(field).toHaveAttribute('aria-checked', 'true');
	await expect(field).toHaveText('On');
	await expect(field).toBeFocused();
	await expect(field).not.toHaveAttribute('aria-busy', 'true');
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('submits')).toHaveText('0');
});

test('Checkbox pending, failure and retry preserve observed state; mixed requests true once', async ({
	page
}) => {
	await openPart(page, 'settings');
	const field = policy(page);
	await field.focus();
	await page.keyboard.press('Space');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'policy', value: true });
	await expect(field).toHaveAttribute('aria-checked', 'false');
	await expect(status(field)).toContainText('Pending: requested Checked');
	await pressWithoutBlur(page, 'Reject pending');
	await expect(field).toHaveAttribute('aria-checked', 'false');
	await expect(status(field)).toContainText('Failed: Owner could not save');
	await expect(field).toBeFocused();
	await page.keyboard.press('Space');
	await expect(count(page)).toHaveText('2');
	await pressWithoutBlur(page, 'Confirm pending');
	await expect(field).toHaveAttribute('aria-checked', 'true');
	const mixed = page.getByRole('checkbox', { name: 'Review selection' });
	await expect(mixed).toHaveAttribute('aria-checked', 'mixed');
	await mixed.focus();
	await page.keyboard.press('Space');
	await expect(mixed).toHaveAttribute('aria-checked', 'true');
	expect(await last(page)).toEqual({ field: 'mixed', value: true });
	await expect(count(page)).toHaveText('3');
});

test('unknown boolean does not assert a false checked state', async ({ page }) => {
	await openPart(page, 'settings');
	const unknown = page.getByRole('button', { name: 'Unknown notifications: No confirmed value' });
	await expect(unknown).toHaveText('No confirmed value');
	await expect(unknown).not.toHaveAttribute('aria-checked', /.+/);
	await expect(unknown).toHaveAttribute('aria-disabled', 'true');
	await expect(status(unknown)).toContainText('Pending: requested On');
	await unknown.focus();
	await page.keyboard.press('Space');
	await expect(count(page)).toHaveText('0');
	await pressWithoutBlur(page, 'Observe unknown setting');
	await expect(page.getByRole('switch', { name: 'Unknown notifications' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(count(page)).toHaveText('0');
});

for (const host of ['chatgpt', 'claude-fullscreen', 'none']) {
	test(
		host + ': keyboard Select chooses exact ID, skips disabled, and retains previous while pending',
		async ({ page }) => {
			const errors = watchErrors(page);
			await openPart(page, 'settings', { host });
			const field = model(page);
			await field.focus();
			await page.keyboard.press('Enter');
			const list = page.getByRole('listbox', { name: 'Generation model' });
			await expect(list).toBeVisible();
			await expect(field).toHaveAttribute('aria-expanded', 'true');
			await expect(list.getByRole('option', { name: 'H3 Image' })).toHaveAttribute(
				'aria-selected',
				'true'
			);
			await expect(list.getByRole('option', { name: 'Unavailable route' })).toHaveAttribute(
				'aria-disabled',
				'true'
			);
			if (host === 'chatgpt' || host === 'none') {
				await expect(
					portalOf(page).getByRole('listbox', { name: 'Generation model' })
				).toBeVisible();
				const box = (await list.boundingBox())!;
				expect(box.y + box.height).toBeLessThanOrEqual(900 - (host === 'chatgpt' ? 112 : 0) + 1);
			} else {
				await expect(field.locator('xpath=ancestor::*[@data-placement][1]')).toHaveAttribute(
					'data-placement',
					'inline'
				);
				await expect(
					field.locator('xpath=ancestor::*[@data-placement][1]').getByRole('listbox')
				).toBeVisible();
				await expect(portalOf(page).getByRole('listbox')).toHaveCount(0);
			}
			await page.keyboard.press('End');
			await page.keyboard.press('Enter');
			await expect(list).toBeHidden();
			await expect(count(page)).toHaveText('1');
			expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
			await expect(field).toHaveText('H3 Image');
			await expect(field).toHaveAttribute('aria-busy', 'true');
			await expect(status(field)).toContainText('Pending: requested Ideogram 4.6 (structured)');
			await expect(field).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(list).toBeHidden();
			await expect(count(page)).toHaveText('1');
			await pressWithoutBlur(page, 'Confirm pending');
			await expect(field).toHaveText('Ideogram 4.6 (structured)');
			await expect(field).toBeFocused();
			expect((await observed(page)).model).toBe('ideogram-structured');
			await expect(page.getByTestId('submits')).toHaveText('0');
			expect(errors).toEqual([]);
		}
	);
}

test('local draft mode preserves exact model and checkbox policy with no submit or dispatch', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'claude-fullscreen' });
	await page.getByRole('button', { name: 'Toggle local draft mode' }).click();
	const field = model(page);
	await field.click();
	await page.getByRole('option', { name: 'MOSS Image (layout)', exact: true }).click();
	await expect(field).toHaveText('MOSS Image (layout)');
	expect(await last(page)).toEqual({ field: 'model', value: 'moss-layout' });
	await policy(page).click();
	await expect(policy(page)).toHaveAttribute('aria-checked', 'true');
	expect(await last(page)).toEqual({ field: 'policy', value: true });
	expect(await observed(page)).toEqual({
		model: 'moss-layout',
		notifications: false,
		policy: true
	});
	await expect(count(page)).toHaveText('2');
	await expect(page.getByTestId('submits')).toHaveText('0');
});

test('Escape cancels highlighting; closed typeahead is a deliberate intent; empty and missing IDs stay explicit', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const field = model(page);
	await expect(page.getByRole('combobox', { name: 'Optional model' })).toHaveText('Choose model');
	await expect(page.getByRole('combobox', { name: 'Retired model' })).toContainText('old-model-id');
	await field.focus();
	await page.keyboard.press('ArrowDown');
	await expect(page.getByRole('listbox', { name: 'Generation model' })).toBeVisible();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Escape');
	await expect(field).toBeFocused();
	await expect(field).toHaveAttribute('aria-expanded', 'false');
	await expect(field).toHaveText('H3 Image');
	await expect(count(page)).toHaveText('0');
	await page.keyboard.press('k');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'krea-t2i' });
	await expect(field).toHaveText('H3 Image');
});

test('readonly and inherited native fieldset disabled block all new intents', async ({ page }) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	await page.getByRole('button', { name: 'Toggle read-only' }).click();
	for (const field of [model(page), notifications(page), policy(page)]) {
		await expect(field).toHaveAttribute('aria-disabled', 'true');
		await field.focus();
		await page.keyboard.press('Space');
	}
	await expect(page.getByRole('listbox', { name: 'Generation model' })).toHaveCount(0);
	await expect(count(page)).toHaveText('0');
	await page.getByRole('button', { name: 'Toggle read-only' }).click();
	await page.getByRole('button', { name: 'Toggle fieldset disabled' }).click();
	for (const field of [model(page), notifications(page), policy(page)])
		await expect(field).toBeDisabled();
	await expect(count(page)).toHaveText('0');
	await page.getByRole('button', { name: 'Toggle fieldset disabled' }).click();
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	for (const field of [model(page), notifications(page), policy(page)])
		await expect(field).toBeDisabled();
});

test('floating select uses nearest scope, native dialog containment and survives host capability changes', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const nested = page.getByRole('combobox', { name: 'Nested model' });
	await nested.click();
	const nestedList = portalOf(page).getByRole('listbox', { name: 'Nested model' });
	await expect(nestedList).toBeVisible();
	await expect(nestedList)
		.toHaveAttribute('data-mode', 'dark')
		.catch(async () => {
			expect(
				await nestedList.evaluate(
					(el) => el.getAttribute('data-knead-mode') ?? el.getAttribute('data-mode')
				)
			).toBe('dark');
		});
	await page.keyboard.press('Escape');
	await model(page).click();
	await expect(portalOf(page).getByRole('listbox', { name: 'Generation model' })).toBeVisible();
	await pressWithoutBlur(page, 'Toggle floating panels');
	await expect(page.getByRole('listbox', { name: 'Generation model' })).toBeHidden();
	await expect(model(page)).toBeFocused();
	await model(page).click();
	await expect(
		model(page).locator('xpath=ancestor::*[@data-placement][1]').getByRole('listbox')
	).toBeVisible();
	await page.keyboard.press('Escape');
	await pressWithoutBlur(page, 'Toggle floating panels');
	await page.getByRole('button', { name: 'Open modal settings' }).click();
	const dialog = page.getByRole('dialog', { name: 'Modal settings' });
	await expect(dialog).toBeVisible();
	const modal = dialog.getByRole('combobox', { name: 'Modal model' });
	await modal.click();
	await expect(modal).toHaveText('H3 Image');
	await expect(modal).toHaveAttribute('aria-expanded', 'true');
	const list = dialog.getByRole('listbox', { name: 'Modal model' });
	await expect(list).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeVisible();
	await expect(list).toBeHidden();
	await modal.click();
	await list.getByRole('option', { name: 'Krea 2' }).click();
	await expect(dialog.getByRole('combobox', { name: 'Modal model' })).toHaveText('Krea 2');
});

for (const mode of ['light', 'dark'] as const) {
	test(mode + ' narrow and enlarged fields with inline open options pass axe', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await openPart(page, 'settings', { host: 'claude-fullscreen', mode });
		await model(page).click();
		await expect(page.getByRole('listbox', { name: 'Generation model' })).toBeVisible();
		await expectNoAxeViolations(page, 'settings ' + mode);
		await page.addStyleTag({ content: 'html {font-size:200% !important}' });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			391
		);
		await expectNoAxeViolations(page, 'enlarged settings ' + mode);
	});
}
test('forced colors, no motion and pending state preserve visible focus', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await page.goto('/consumer/settings?host=chatgpt&mode=host');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await notifications(page).focus();
	await page.keyboard.press('Space');
	await expect(notifications(page)).toBeFocused();
	await expect(notifications(page).locator('xpath=..')).toHaveCSS('outline-style', 'solid');
	await expect(notifications(page)).toHaveAttribute('aria-checked', 'false');
	await expectNoAxeViolations(page, 'forced settings');
});
test('independent Checkbox does not join an enclosing named required Bits group', async ({
	page
}) => {
	await openPart(page, 'settings');
	const field = page.getByRole('checkbox', { name: 'Independent grouped policy' });
	await expect(field).toHaveAttribute('aria-checked', 'true');
	await expect(count(page)).toHaveText('0');
	await expect(page.getByTestId('outer-group')).toHaveText('[]');
	expect(
		await page.locator('form').evaluate((el: HTMLFormElement) => ({
			valid: el.checkValidity(),
			entries: [...new FormData(el).entries()]
		}))
	).toEqual({ valid: true, entries: [] });
	await field.focus();
	await page.keyboard.press('Space');
	await expect(field).toHaveAttribute('aria-checked', 'false');
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('outer-group')).toHaveText('[]');
	await page.keyboard.press('Space');
	await expect(field).toHaveAttribute('aria-checked', 'true');
	await expect(count(page)).toHaveText('2');
	await expect(page.getByTestId('outer-group')).toHaveText('[]');
});

test('open select closes when its ancestor fieldset is disabled', async ({ page }) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const field = model(page);
	await field.click();
	const list = page.getByRole('listbox', { name: 'Generation model' });
	await expect(list).toBeVisible();
	await pressWithoutBlur(page, 'Toggle fieldset disabled');
	await expect(field).toBeDisabled();
	await expect(list).toBeHidden();
	await expect(field).toHaveAttribute('aria-expanded', 'false');
	await expect(count(page)).toHaveText('0');
	await pressWithoutBlur(page, 'Toggle fieldset disabled');
	await expect(field).toBeEnabled();
	await field.focus();
	await expect(field).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(list).toBeVisible();
	await expect(field).toHaveAttribute(
		'aria-activedescendant',
		(await list.getByRole('option', { name: 'H3 Image' }).getAttribute('id'))!
	);
	await page.keyboard.press('End');
	await expect(field).toHaveAttribute(
		'aria-activedescendant',
		(await list.getByRole('option', { name: 'Ideogram 4.6 (structured)' }).getAttribute('id'))!
	);
	await page.keyboard.press('Enter');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
});

test('disabled hover cannot become a selected or active descendant', async ({ page }) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const field = model(page);
	await field.focus();
	await page.keyboard.press('Enter');
	const list = page.getByRole('listbox', { name: 'Generation model' });
	await expect(list).toBeVisible();
	await page.keyboard.press('End');
	const enabled = list.getByRole('option', { name: 'Ideogram 4.6 (structured)' });
	await expect(field).toHaveAttribute('aria-activedescendant', (await enabled.getAttribute('id'))!);
	await list.getByRole('option', { name: 'Unavailable route' }).hover();
	await expect(field).toHaveAttribute('aria-activedescendant', (await enabled.getAttribute('id'))!);
	await page.keyboard.press('Enter');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
});

for (const host of ['chatgpt', 'claude-fullscreen']) {
	test(
		host + ': touch tap opens once, chooses once and preserves pending observation',
		async ({ browser }) => {
			test.skip(
				browser.browserType().name() === 'firefox',
				'Playwright’s Firefox has no phone mode'
			);
			const context = await browser.newContext({
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				// So it chooses at finger-up, as an iPhone does, instead of waiting for a click.
				...(browser.browserType().name() === 'webkit' && {
					userAgent: devices['iPhone 15'].userAgent
				})
			});
			try {
				const page = await context.newPage();
				await openPart(page, 'settings', { host });
				const field = model(page);
				const box = (await field.boundingBox())!;
				expect(box.height).toBeGreaterThanOrEqual(44);
				await field.tap();
				const list = page.getByRole('listbox', { name: 'Generation model' });
				await expect(list).toBeVisible();
				await expect(count(page)).toHaveText('0');
				await list.getByRole('option', { name: 'Krea 2' }).tap();
				await expect(count(page)).toHaveText('1');
				expect(await last(page)).toEqual({ field: 'model', value: 'krea-t2i' });
				await expect(field).toHaveText('H3 Image');
				await expect(list).toBeHidden();
			} finally {
				await context.close();
			}
		}
	);
}

test('first Escape closes only the nested Select, second closes the modal', async ({ page }) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const opener = page.getByRole('button', { name: 'Open modal settings' });
	// A WebKit pointer click does not necessarily focus a native button.
	// Verify keyboard opener restoration through a real keyboard opening.
	await opener.focus();
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('dialog', { name: 'Modal settings' });
	const field = dialog.getByRole('combobox', { name: 'Modal model' });
	await field.focus();
	await page.keyboard.press('Enter');
	const list = dialog.getByRole('listbox', { name: 'Modal model' });
	await expect(list).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(list).toBeHidden();
	await expect(dialog).toBeVisible();
	await expect(field).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(opener).toBeFocused();
});

test('independent Checkbox inside a named required Bits group never writes on mount or submits a native field', async ({
	page
}) => {
	await openPart(page, 'settings');
	const check = page.getByRole('checkbox', { name: 'Independent checked setting' });
	await expect(check).toHaveAttribute('aria-checked', 'true');
	await expect(count(page)).toHaveText('0');
	expect(
		await page.locator('form').evaluate((el: HTMLFormElement) => [...new FormData(el).entries()])
	).toEqual([]);
	await check.click();
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'independent', value: false });
	await expect(check).toHaveAttribute('aria-checked', 'true');
});
test('inline Bits Dialog gives first Escape to its Select and second to the dialog', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'claude-fullscreen' });
	const opener = page.getByRole('button', { name: 'Open modal settings' });
	// A WebKit pointer click does not necessarily focus a native button.
	// Verify keyboard opener restoration through a real keyboard opening.
	await opener.focus();
	await page.keyboard.press('Enter');
	const region = page.getByRole('region', { name: 'Modal settings' });
	await expect(region).toBeVisible();
	const field = region.getByRole('combobox', { name: 'Modal model' });
	await field.click();
	const list = region.getByRole('listbox', { name: 'Modal model' });
	await expect(list).toBeVisible();
	await expect(field).toHaveText('H3 Image');
	await page.keyboard.press('Escape');
	await expect(list).toBeHidden();
	await expect(region).toBeVisible();
	await expect(field).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(region).toBeHidden();
	await expect(opener).toBeFocused();
});

test('enlarged listbox preserves its ARIA relationship and scrolls the highlighted option into view', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openPart(page, 'settings', { host: 'claude-fullscreen' });
	await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
	const field = model(page);
	await field.focus();
	await page.keyboard.press('Enter');
	const list = page.getByRole('listbox', { name: 'Generation model' });
	await expect(list).toBeVisible();
	await expect(field).toHaveAttribute('aria-controls', (await list.getAttribute('id'))!);
	await expect(field).toHaveAttribute(
		'aria-activedescendant',
		(await list.getByRole('option', { name: 'H3 Image' }).getAttribute('id'))!
	);
	await page.keyboard.press('End');
	const final = list.getByRole('option', { name: 'Ideogram 4.6 (structured)' });
	await expect(field).toHaveAttribute('aria-activedescendant', (await final.getAttribute('id'))!);
	await expect
		.poll(() =>
			final.evaluate((el) => {
				const parent = el.closest('[role=listbox]')!;
				const item = el.getBoundingClientRect(),
					viewport = parent.getBoundingClientRect();
				return item.top >= viewport.top - 1 && item.bottom <= viewport.bottom + 1;
			})
		)
		.toBe(true);
	await expect(field).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
});

test('review regression: a mounted Select follows native fieldset ownership after reparenting', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const field = page.getByRole('combobox', { name: 'Moved model' });
	await expect(field).toBeDisabled();
	await expect(field).toHaveAttribute('aria-disabled', 'true');
	const original = await field.elementHandle();
	await page.evaluate(() =>
		document
			.querySelector('[data-testid="move-destination"]')!
			.append(document.querySelector('[data-testid="move-select"]')!)
	);
	await expect(field).toBeEnabled();
	await expect(field).not.toHaveAttribute('aria-disabled', 'true');
	expect(await field.evaluate((node, first) => node === first, original)).toBe(true);
	await field.focus();
	await field.press('Enter');
	await expect(page.getByRole('listbox', { name: 'Moved model' })).toBeVisible();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'moved', value: 'krea-t2i' });
	await page.evaluate(() =>
		document
			.querySelector('[data-testid="move-disabled-fieldset"]')!
			.append(document.querySelector('[data-testid="move-select"]')!)
	);
	await expect(field).toBeDisabled();
	await expect(field).toHaveAttribute('aria-disabled', 'true');
});

test('review regression: removing the highlighted option abandons the open edit without a stale intent', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	const field = model(page);
	await field.focus();
	await field.press('Enter');
	const list = page.getByRole('listbox', { name: 'Generation model' });
	await expect(list).toBeVisible();
	await field.press('ArrowDown');
	const removed = list.getByRole('option', { name: 'Krea 2' });
	await expect(field).toHaveAttribute('aria-activedescendant', (await removed.getAttribute('id'))!);
	await page
		.getByRole('button', { name: 'Remove Krea option' })
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect(list).toHaveCount(0);
	await expect(field).not.toHaveAttribute('aria-activedescendant', /.+/);
	await expect(field).toBeFocused();
	await expect(count(page)).toHaveText('0');
	await field.press('Enter');
	await expect(list).toBeVisible();
	await expect(list.getByRole('option', { name: 'Krea 2' })).toHaveCount(0);
	await field.press('ArrowDown');
	await field.press('Enter');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'moss-caption' });
});

for (const host of ['chatgpt', 'claude-fullscreen']) {
	test(
		host +
			': semantic option changes discard stale highlights, but equivalent arrays keep the list open',
		async ({ page }) => {
			await openPart(page, 'settings', { host });
			const field = model(page);
			const list = page.getByRole('listbox', { name: 'Generation model' });
			await field.focus();
			await page.keyboard.press('Enter');
			await expect(list).toBeVisible();
			const end = list.getByRole('option', { name: 'Ideogram 4.6 (structured)' });
			await page.keyboard.press('End');
			await expect(field).toHaveAttribute('aria-activedescendant', (await end.getAttribute('id'))!);
			await pressWithoutBlur(page, 'Clone model options');
			await expect(list).toBeVisible();
			await expect(field).toHaveAttribute('aria-activedescendant', (await end.getAttribute('id'))!);
			await pressWithoutBlur(page, 'Remove highlighted model');
			await expect(list).toBeHidden();
			await expect(field).not.toHaveAttribute('aria-activedescendant', /.+/);
			await expect(field).toBeFocused();
			await expect(field).toHaveText('H3 Image');
			await expect(count(page)).toHaveText('0');
			await page.keyboard.press('Enter');
			await expect(list).toBeVisible();
			await expect(end).toHaveCount(0);
			await page.keyboard.press('End');
			const lastEnabled = list.getByRole('option', { name: 'MOSS Image (layout)' });
			await expect(field).toHaveAttribute(
				'aria-activedescendant',
				(await lastEnabled.getAttribute('id'))!
			);
			await pressWithoutBlur(page, 'Disable highlighted model');
			await expect(list).toBeHidden();
			await expect(field).not.toHaveAttribute('aria-activedescendant', /.+/);
			await expect(count(page)).toHaveText('0');
			await page.keyboard.press('Enter');
			await expect(list).toBeVisible();
			await expect(lastEnabled).toHaveAttribute('aria-disabled', 'true');
			await page.keyboard.press('End');
			const caption = list.getByRole('option', { name: 'MOSS Image (caption)' });
			await expect(field).toHaveAttribute(
				'aria-activedescendant',
				(await caption.getAttribute('id'))!
			);
			await pressWithoutBlur(page, 'Clear model options');
			await expect(list).toBeHidden();
			await expect(field).not.toHaveAttribute('aria-activedescendant', /.+/);
			await expect(field).toHaveText('Unavailable option: h3-image-t2i');
			await expect(count(page)).toHaveText('0');
			await field.focus();
			await page.keyboard.press('Enter');
			await expect(list).toBeVisible();
			await expect(list.getByRole('option', { name: 'No options available' })).toHaveAttribute(
				'aria-disabled',
				'true'
			);
			await expect(field).not.toHaveAttribute('aria-activedescendant', /.+/);
			await expectNoAxeViolations(page, 'empty settings list ' + host);
			await pressWithoutBlur(page, 'Restore model options');
			await expect(list).toBeHidden();
			await expect(field).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(list).toBeVisible();
			await page.keyboard.press('End');
			await expect(field).toHaveAttribute('aria-activedescendant', (await end.getAttribute('id'))!);
			await page.keyboard.press('Enter');
			await expect(count(page)).toHaveText('1');
			expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
		}
	);
}

test('closed typeahead resolves an enabled option when its disabled sibling has the same label', async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'chatgpt' });
	await pressWithoutBlur(page, 'Use duplicate labels');
	const field = model(page);
	await field.focus();
	await page.keyboard.press('b');
	await expect(count(page)).toHaveText('1');
	expect(await last(page)).toEqual({ field: 'model', value: 'enabled-beta' });
	await expect(field).toHaveAttribute('aria-busy', 'true');
	await expect(field).toHaveText('H3 Image');
});

for (const host of ['chatgpt', 'claude-fullscreen']) {
	test(
		host + ': disabled touch option cannot replace active descendant or emit an intent',
		async ({ browser }) => {
			test.skip(
				browser.browserType().name() === 'firefox',
				'Playwright’s Firefox has no phone mode'
			);
			const context = await browser.newContext({
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				// So it chooses at finger-up, as an iPhone does, instead of waiting for a click.
				...(browser.browserType().name() === 'webkit' && {
					userAgent: devices['iPhone 15'].userAgent
				})
			});
			try {
				const page = await context.newPage();
				await openPart(page, 'settings', { host });
				const field = model(page);
				await field.tap();
				const list = page.getByRole('listbox', { name: 'Generation model' });
				await expect(list).toBeVisible();
				await field.focus();
				await page.keyboard.press('End');
				const enabled = list.getByRole('option', { name: 'Ideogram 4.6 (structured)' });
				const disabled = list.getByRole('option', { name: 'Unavailable route' });
				const active = (await enabled.getAttribute('id'))!;
				await expect(field).toHaveAttribute('aria-activedescendant', active);
				await disabled.scrollIntoViewIfNeeded();
				const box = (await disabled.boundingBox())!;
				await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
				await expect(list).toBeVisible();
				await expect(field).toHaveAttribute('aria-activedescendant', active);
				await expect(count(page)).toHaveText('0');
				await field.focus();
				await page.keyboard.press('Enter');
				await expect(count(page)).toHaveText('1');
				expect(await last(page)).toEqual({ field: 'model', value: 'ideogram-structured' });
			} finally {
				await context.close();
			}
		}
	);
}

test("the open options take Select's own layer, over a popover or a toast it sits in", async ({
	page
}) => {
	await openPart(page, 'settings', { host: 'plain-web' });
	await model(page).click();
	const list = portalOf(page).getByRole('listbox', { name: 'Generation model' });
	await expect(list).toBeVisible();
	const layers = await list.evaluate((node) => {
		const styles = getComputedStyle(node);
		const layer = (name: string) => Number(styles.getPropertyValue(`--knead-layer-${name}`));
		return { own: Number(styles.zIndex), select: layer('select'), toast: layer('toast') };
	});
	expect(layers.own).toBe(layers.select);
	expect(layers.own).toBeGreaterThan(layers.toast);
});
