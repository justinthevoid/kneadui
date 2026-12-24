import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

const widthOf = (page: Page) => page.getByRole('spinbutton', { name: 'Canvas width' });
const count = (page: Page) => page.getByTestId('commit-count');
const snapshot = async (page: Page, which = 'draft') =>
	JSON.parse((await page.getByTestId(which).textContent())!);
const clickWithoutBlur = (page: Page, name: string) =>
	page
		.getByRole('button', { name, exact: true })
		.evaluate((button: HTMLButtonElement) => button.click());

test('packaged native spinbutton preserves ID, unit, required, form name and accessibility', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await expect(page.getByTestId('same-parts')).toHaveText('true');
	await expect(width).toHaveValue('1024');
	await expect(width).toHaveAttribute('id', 'canvas-width');
	await expect(width).toHaveAttribute('name', 'width');
	await expect(width).toHaveAttribute('min', '16');
	await expect(width).toHaveAttribute('max', '8192');
	await expect(width).toHaveAttribute('step', '16');
	await expect(width).toHaveAttribute('required', '');
	await expect(width).toHaveAccessibleDescription(
		'The model controls valid dimensions. Use multiples of 16. px'
	);
	await expect(count(page)).toHaveText('0');
	await expect(page.getByTestId('draft-count')).toHaveText('0');
	await page.locator('label[for="canvas-width"]').click();
	await expect(width).toBeFocused();
	expect(await width.evaluate((el: HTMLInputElement) => new FormData(el.form!).get('width'))).toBe(
		'1024'
	);
	await expect(page.getByRole('button', { name: 'Increase Free precision' })).toHaveCount(0);
	expect(errors).toEqual([]);
});

test('exact invalid width is retained on blur and rejected by the fixture owner', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await width.fill('1025');
	await expect(count(page)).toHaveText('0');
	expect(await snapshot(page)).toMatchObject({
		raw: '1025',
		number: 1025,
		kind: 'number',
		stepMismatch: true,
		valid: false
	});
	await page.getByRole('spinbutton', { name: 'Canvas height' }).focus();
	await expect(count(page)).toHaveText('1');
	await expect(width).toHaveValue('1025');
	await expect(page.getByTestId('owner')).toHaveText('1024');
	await expect(width).toHaveAttribute('aria-invalid', 'true');
	await expect(width).toHaveAccessibleDescription(
		/Use a whole multiple of 16 within the canvas limits./
	);
	expect((await snapshot(page, 'commit')).draft.raw).toBe('1025');
	await width.fill('8193');
	expect(await snapshot(page)).toMatchObject({
		raw: '8193',
		number: 8193,
		rangeOverflow: true,
		valid: false
	});
	await width.press('Enter');
	await expect(count(page)).toHaveText('2');
	await page.getByRole('spinbutton', { name: 'Canvas height' }).focus();
	await expect(count(page)).toHaveText('2');
	await expect(width).toHaveValue('8193');
	await width.fill('15');
	expect(await snapshot(page)).toMatchObject({ raw: '15', rangeUnderflow: true, valid: false });
});

test('empty is not zero or badInput; a partial native edit remains distinguishable', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await width.fill('');
	expect(await snapshot(page)).toMatchObject({
		raw: '',
		number: null,
		kind: 'empty',
		valueMissing: true,
		badInput: false,
		valid: false
	});
	await width.pressSequentially('-');
	expect(await snapshot(page)).toMatchObject({
		raw: '',
		number: null,
		kind: 'bad-input',
		badInput: true,
		valid: false
	});
	await expect(width).toBeFocused();
	await clickWithoutBlur(page, 'Observe 2048');
	await expect(page.getByTestId('owner')).toHaveText('2048');
	await expect(width).toHaveValue('');
	expect(await width.evaluate((el: HTMLInputElement) => el.validity.badInput)).toBe(true);
	await expect(width).toBeFocused();
	await expect(count(page)).toHaveText('0');
	await clickWithoutBlur(page, 'Reset width');
	await expect(width).toHaveValue('1024');
	expect(await width.evaluate((el: HTMLInputElement) => el.validity.badInput)).toBe(false);
	await expect(width).toBeFocused();
	await width.blur();
	await expect(count(page)).toHaveText('0');
});

test('ordinary observation while idle is applied without any edit or commit intent', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await page.getByRole('button', { name: 'Observe 2048' }).click();
	await expect(width).toHaveValue('2048');
	await expect(page.getByTestId('draft-count')).toHaveText('0');
	await expect(count(page)).toHaveText('0');
	await page.getByRole('button', { name: 'Change bounds' }).click();
	await expect(width).toHaveValue('2048');
	expect(await width.evaluate((el: HTMLInputElement) => el.validity.rangeOverflow)).toBe(true);
	await expect(count(page)).toHaveText('0');
});

test('Enter commits an edit once; pristine Enter retains native submission', async ({ page }) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await width.fill('1536');
	await width.press('Enter');
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('owner')).toHaveText('1536');
	expect(await snapshot(page, 'commit')).toMatchObject({
		draft: { raw: '1536', number: 1536, valid: true },
		reason: 'enter'
	});
	await expect(page.getByTestId('submits')).toHaveText('0');
	await width.press('Enter');
	await page.getByRole('spinbutton', { name: 'Canvas height' }).focus();
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('submits')).toHaveText('1');
	await width.fill('2048');
	await width.evaluate((el) =>
		el.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })
		)
	);
	await expect(count(page)).toHaveText('1');
	await width.blur();
	await expect(count(page)).toHaveText('2');
	await expect(page.getByTestId('owner')).toHaveText('2048');
});

test('native stepping and explicitly named step controls emit only actual edits', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await width.focus();
	await width.press('ArrowUp');
	await expect(width).toHaveValue('1040');
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('owner')).toHaveText('1040');
	await page.getByRole('button', { name: 'Increase Canvas width' }).click();
	await expect(width).toHaveValue('1056');
	await expect(count(page)).toHaveText('2');
	expect(await snapshot(page, 'commit')).toMatchObject({
		draft: { raw: '1056', valid: true },
		reason: 'step'
	});
	await expect(width).toBeFocused();
	await page.getByRole('button', { name: 'Decrease Canvas width' }).focus();
	await page.keyboard.press('Space');
	await expect(width).toHaveValue('1040');
	await expect(count(page)).toHaveText('3');
	await width.fill('8192');
	await width.press('Enter');
	await expect(count(page)).toHaveText('4');
	await page.getByRole('button', { name: 'Increase Canvas width' }).click();
	await expect(width).toHaveValue('8192');
	await expect(count(page)).toHaveText('4');
	await expect(page.getByTestId('submits')).toHaveText('0');
});

test('decimal drafts retain their raw value and native step mismatch; read-only/disabled are inert', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const duration = page.getByRole('spinbutton', { name: 'Duration' });
	await duration.fill('0.35');
	expect(await snapshot(page, 'decimal')).toMatchObject({
		raw: '0.35',
		number: 0.35,
		stepMismatch: true,
		valid: false
	});
	await duration.press('Enter');
	await expect(duration).toHaveValue('0.35');
	await expect(page.getByTestId('decimal-commits')).toHaveText('1');
	await duration.fill('0.3');
	expect(await snapshot(page, 'decimal')).toMatchObject({ raw: '0.3', number: 0.3, valid: true });
	await duration.press('Enter');
	await expect(page.getByTestId('decimal-commits')).toHaveText('2');
	await expect(page.getByRole('spinbutton', { name: 'Read-only seed' })).toHaveValue(
		'12345678901234567890'
	);
	await expect(page.getByRole('spinbutton', { name: 'Read-only seed' })).not.toBeEditable();
	await expect(page.getByRole('button', { name: 'Increase Read-only seed' })).toBeDisabled();
	await expect(page.getByRole('spinbutton', { name: 'Disabled count' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Decrease Disabled count' })).toBeDisabled();
});

for (const mode of ['light', 'dark'] as const) {
	test(
		'narrow ' + mode + ' field remains accessible under enlargement and host stub',
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await openPart(page, 'number-input', { host: 'claude-fullscreen', mode, motion: 'none' });
			const width = widthOf(page);
			await width.fill('1025');
			await width.press('Enter');
			await expectNoAxeViolations(page, 'number input ' + mode);
			await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				391
			);
			const fieldsFit = await page
				.locator('[data-knead="number-input"], .number-editor')
				.evaluateAll((nodes) => nodes.every((el) => el.scrollWidth <= el.clientWidth + 1));
			expect(fieldsFit).toBe(true);
			await width.focus();
			await expect(width.locator('xpath=../..')).toHaveCSS('outline-style', 'solid');
			await expectNoAxeViolations(page, 'enlarged number input ' + mode);
		}
	);
}

test('host colors and forced colors preserve visible focus and error boundaries', async ({
	page
}) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await page.goto('/consumer/number-input?host=chatgpt&mode=host');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const width = widthOf(page);
	await width.fill('1025');
	await width.press('Enter');
	await width.focus();
	const well = width.locator('xpath=../..');
	await expect(well).toHaveCSS('border-style', 'double');
	await expect(well).toHaveCSS('outline-style', 'solid');
	await expectNoAxeViolations(page, 'forced-color number input');
});

test('touch-sized named step buttons operate on a mobile-like context', async ({ browser }) => {
	test.skip(browser.browserType().name() === 'firefox', 'Playwright’s Firefox has no phone mode');
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true
	});
	try {
		const page = await context.newPage();
		await openPart(page, 'number-input');
		const plus = page.getByRole('button', { name: 'Increase Canvas width' });
		const box = (await plus.boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(44);
		expect(box.height).toBeGreaterThanOrEqual(44);
		await plus.tap();
		await expect(widthOf(page)).toHaveValue('1040');
		await expect(count(page)).toHaveText('1');
	} finally {
		await context.close();
	}
});
test('SSR and hydration retain the native step base and default value', async ({
	browser,
	page
}) => {
	const ctx = await browser.newContext({ javaScriptEnabled: false });
	try {
		const staticPage = await ctx.newPage();
		await staticPage.goto('/consumer/number-input');
		const field = staticPage.getByRole('spinbutton', { name: 'Step base' });
		expect(
			await field.evaluate((el: HTMLInputElement) => ({
				value: el.value,
				defaultValue: el.defaultValue,
				valid: el.validity.valid
			}))
		).toEqual({ value: '0.1', defaultValue: '0.1', valid: true });
	} finally {
		await ctx.close();
	}
	await openPart(page, 'number-input');
	const stepBase = page.getByRole('spinbutton', { name: 'Step base' });
	expect(
		await stepBase.evaluate((el: HTMLInputElement) => ({
			value: el.value,
			defaultValue: el.defaultValue,
			valid: el.validity.valid
		}))
	).toEqual({ value: '0.1', defaultValue: '0.1', valid: true });
	await stepBase.fill('0.3');
	expect(await stepBase.evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(true);
	await stepBase.evaluate((el: HTMLInputElement) => el.form!.reset());
	await expect(stepBase).toHaveValue('0.1');
});

test('native form reset discards pending edits without a commit; canceled reset preserves the edit', async ({
	page
}) => {
	await openPart(page, 'number-input');
	const width = widthOf(page);
	await width.fill('1536');
	await width.evaluate((el: HTMLInputElement) => {
		el.form!.reset();
		el.blur();
	});
	await expect(width).toHaveValue('1024');
	await expect(count(page)).toHaveText('0');
	await width.fill('2048');
	await width.evaluate((el: HTMLInputElement) => {
		el.form!.addEventListener('reset', (e) => e.preventDefault(), { once: true });
		el.form!.reset();
	});
	await expect(width).toHaveValue('2048');
	await width.press('Enter');
	await expect(count(page)).toHaveText('1');
	await expect(page.getByTestId('owner')).toHaveText('2048');
});

test('removing focused step buttons restores native input focus', async ({ page }) => {
	await openPart(page, 'number-input');
	const plus = page.getByRole('button', { name: 'Increase Canvas width' });
	await plus.focus();
	await clickWithoutBlur(page, 'Toggle step policy');
	await expect(plus).toHaveCount(0);
	await expect(widthOf(page)).toBeFocused();
	await expect(count(page)).toHaveText('0');
});

test('late-associated form reset discards the focused draft without a commit', async ({ page }) => {
	await openPart(page, 'number-input');
	await page.getByRole('button', { name: 'Mount external form' }).click();
	const field = page.getByRole('spinbutton', { name: 'External form field' });
	await field.fill('34');
	await field.evaluate((input: HTMLInputElement) => {
		input.form!.reset();
		input.blur();
	});
	await expect(field).toHaveValue('12');
	await expect(page.getByTestId('external-commits')).toHaveText('0');
});
