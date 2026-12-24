import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

test('native labels, caller IDs, events, search clear and form semantics survive the rebuild', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'forms');
	await expect(page.getByTestId('same-parts')).toHaveText('true');
	const search = page.getByRole('searchbox', { name: 'Search shots' });
	await expect(search).toHaveAttribute('id', 'shot-search');
	await expect(search).toHaveAttribute('name', 'query');
	await expect(search).toHaveAccessibleDescription('Visible in the shot list.');
	await expect(page.locator('label[for="shot-search"]')).toHaveCount(1);
	await expect(page.locator('label[for="shot-search"]')).toHaveCSS('position', 'absolute');
	await search.fill('lens');
	await expect(page.getByTestId('inputs')).toHaveText('1');
	await expect(page.getByTestId('search')).toHaveText('lens');
	await page.getByRole('button', { name: 'Clear shots' }).click();
	await expect(search).toBeFocused();
	await expect(search).toHaveValue('');
	await expect(page.getByTestId('clears')).toHaveText('1');
	await expect(page.getByTestId('submits')).toHaveText('0');
	await expect(page.getByRole('textbox', { name: 'Required name', exact: true })).toHaveAttribute(
		'required',
		''
	);
	await expect(page.getByRole('textbox', { name: 'External invalid' })).toHaveAttribute(
		'aria-invalid',
		'grammar'
	);
	await expect(
		page.getByRole('textbox', { name: 'External invalid' }).locator('xpath=../..')
	).toHaveAttribute('data-invalid', 'false');
	expect(errors).toEqual([]);
});

test('textarea shares the frame and retains native value, selection and error associations', async ({
	page
}) => {
	await openPart(page, 'forms');
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await expect(caption).toHaveAccessibleName('Caption');
	await expect(caption).toHaveAttribute('required', '');
	await expect(caption).toHaveAttribute('name', 'caption');
	await page.locator('label[for="caption"]').click();
	await expect(caption).toBeFocused();
	await expect(caption).toHaveAccessibleDescription(
		'Visible in the shot list. Describe the scene.'
	);
	await caption.fill('Close-up of the lens');
	await caption.press('End');
	await caption.press('Enter');
	await caption.pressSequentially('Soft light');
	await expect(caption).toHaveValue('Close-up of the lens\nSoft light');
	await expect(page.getByTestId('submits')).toHaveText('0');
	await page.getByRole('button', { name: 'Toggle error' }).click();
	await expect(caption).toHaveAttribute('aria-invalid', 'true');
	await expect(caption).toHaveAccessibleDescription(
		'Visible in the shot list. Describe the scene. Caption needs a subject.'
	);
	await page.getByRole('button', { name: 'Toggle error' }).click();
	await expect(caption).not.toHaveAttribute('aria-invalid', /.+/);
	await caption.focus();
	await caption.evaluate((element: HTMLTextAreaElement) =>
		element.setSelectionRange(3, 8, 'backward')
	);
	await page
		.getByRole('button', { name: 'Replace caption' })
		.evaluate((element: HTMLButtonElement) => element.click());
	await expect(caption).toBeFocused();
	await expect
		.poll(() =>
			caption.evaluate((element: HTMLTextAreaElement) => [
				element.selectionStart,
				element.selectionEnd,
				element.selectionDirection
			])
		)
		.toEqual([3, 8, 'backward']);
	await expect(caption).toHaveValue('App supplied caption\nSecond line\nThird line');
	await caption.focus();
	await caption.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(3, 8));
	// Changing mode through the provider does not replace the native control.
	await page
		.getByRole('button', { name: 'Toggle theme' })
		.evaluate((element: HTMLButtonElement) => element.click());
	await expect(caption).toBeFocused();
	expect(
		await caption.evaluate((element: HTMLTextAreaElement) => [
			element.selectionStart,
			element.selectionEnd
		])
	).toEqual([3, 8]);
	await page.getByRole('button', { name: 'Toggle read-only' }).click();
	await expect(caption).not.toBeEditable();
	await expect(caption).toHaveValue('App supplied caption\nSecond line\nThird line');
	await expect(page.getByRole('textbox', { name: 'Unavailable notes' })).toBeDisabled();
});

async function expectGrowth(page: import('@playwright/test').Page) {
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await caption.fill('one');
	const short = (await caption.boundingBox())!.height;
	await caption.fill('one\ntwo\nthree\nfour');
	const mid = (await caption.boundingBox())!.height;
	expect(mid).toBeGreaterThan(short + 5);
	await caption.fill(Array.from({ length: 60 }, (_, i) => 'Line ' + i).join('\n'));
	const capped = (await caption.boundingBox())!.height;
	expect(capped).toBeGreaterThan(mid);
	expect(capped - mid).toBeLessThan(40);
	expect(await caption.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	// Start from a known caret and scroll position; WebKit reveals the native
	// caret asynchronously. Check actual keyboard navigation, not event timing.
	await caption.evaluate((el: HTMLTextAreaElement) => {
		el.setSelectionRange(0, 0);
		el.scrollTop = 0;
	});
	await caption.press('Control+End');
	await expect
		.poll(() => caption.evaluate((el: HTMLTextAreaElement) => el.selectionEnd === el.value.length))
		.toBe(true);
	await expect.poll(() => caption.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	await caption.fill('short');
	await expect
		.poll(async () => (await caption.boundingBox())!.height)
		.toBeLessThanOrEqual(short + 1);
}

test('native autosizing grows and shrinks, caps scrolling and preserves fixed-size mode', async ({
	page
}) => {
	await openPart(page, 'forms');
	await expectGrowth(page);
	const fixed = page.getByRole('textbox', { name: 'Fixed notes' });
	const before = (await fixed.boundingBox())!.height;
	await fixed.fill('Notes\n'.repeat(50));
	expect((await fixed.boundingBox())!.height).toBeCloseTo(before, 0);
	await expect(fixed).toHaveCSS('resize', 'vertical');
	await expect(page.getByRole('textbox', { name: 'Caption' })).toHaveCSS('resize', 'none');
});

test('the actual CSS mirror fallback grows, caps and shrinks with field-sizing unavailable', async ({
	page
}) => {
	let swapped = false;
	await page.route('**/*.css', async (route) => {
		const res = await route.fetch();
		const css = await res.text();
		if (css.includes('data-mirror') && css.includes('field-sizing')) {
			swapped = true;
			// Force the real fallback rules in Chromium without changing production source.
			const body = css
				.replace(/@supports\s*\(height:\s*1lh\)/g, '@supports (display: impossible)')
				.replace(/@supports\s*not\s*\(field-sizing:\s*content\)/g, '@supports (display: grid)')
				.replace(/@supports\s*\(field-sizing:\s*content\)/g, '@supports (display: impossible)');
			await route.fulfill({ response: res, body });
		} else await route.fulfill({ response: res });
	});
	await openPart(page, 'forms');
	expect(swapped).toBe(true);
	// Older engines omit the property altogether; prove the fallback mirror
	// is active in either case, then run the identical geometry/scroll checks.
	const fallback = page.getByRole('textbox', { name: 'Caption' });
	expect(
		await fallback.evaluate((el) => ({
			nativeSizing: getComputedStyle(el).getPropertyValue('field-sizing'),
			expectedSizing: CSS.supports('field-sizing', 'content') ? 'fixed' : '',
			mirror: getComputedStyle(el.parentElement!, '::after').content !== 'none'
		}))
	).toMatchObject({ mirror: true });
	expect(
		await fallback.evaluate((el) => getComputedStyle(el).getPropertyValue('field-sizing'))
	).toBe(await page.evaluate(() => (CSS.supports('field-sizing', 'content') ? 'fixed' : '')));
	await expectGrowth(page);
	const prompt = page.getByRole('textbox', { name: 'Prompt draft' });
	const unwrapped = page.getByRole('textbox', { name: 'Unwrapped draft' });
	const short = (await prompt.boundingBox())!.height;
	const unwrappedShort = (await unwrapped.boundingBox())!.height;
	const text = 'A caption with a reference and visual intent. '.repeat(100);
	await prompt.fill(text);
	await expect.poll(async () => (await prompt.boundingBox())!.height).toBeGreaterThan(short + 5);
	await unwrapped.fill(text);
	expect((await unwrapped.boundingBox())!.height).toBeCloseTo(unwrappedShort, 0);
	expect(await unwrapped.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
		true
	);
	await expect(prompt).toHaveValue(text);
	await expect(page.getByTestId('submits')).toHaveText('0');
});

for (const mode of ['light', 'dark'] as const) {
	test(
		'forms at 390px, ' + mode + ', Claude stub, reduced motion and enlarged text',
		async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await openPart(page, 'forms', { host: 'claude-fullscreen', mode, motion: 'reduced' });
			const json = page.getByRole('textbox', { name: 'JSON export' });
			await expect(json).not.toBeEditable();
			await expect(json).toHaveCSS('font-family', /mono/i);
			const raw = await json.inputValue();
			expect(JSON.parse(raw).shots).toHaveLength(12);
			await json.focus();
			await json.press('Control+a');
			expect(
				await json.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)
			).toBe(raw.length);
			expect(await boundaryContrast(page)).toBeGreaterThanOrEqual(3);
			await page.getByRole('button', { name: 'Toggle error' }).click();
			await expectNoAxeViolations(page, 'forms ' + mode);
			await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				391
			);
			expect(await json.inputValue()).toBe(raw);
			const caption = page.getByRole('textbox', { name: 'Caption' });
			await expect(caption).toHaveAccessibleDescription(/Caption needs a subject/);
			await caption.focus();
			await expect(caption.locator('xpath=../..')).toHaveCSS('outline-style', 'solid');
			await expectNoAxeViolations(page, 'forms enlarged ' + mode);
		}
	);
}

test('forced colors preserve the field outline and non-color error cue', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await openPart(page, 'forms', { mode: 'dark', motion: 'none' });
	await page.getByRole('button', { name: 'Toggle error' }).click();
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await caption.focus();
	const frame = page.locator('[data-knead="text-area"]').first();
	await expect(frame.locator('.control')).toHaveCSS('border-style', 'double');
	await expect(frame.locator('.control')).toHaveCSS('outline-style', 'solid');
	await expect(frame.locator('.error')).toBeVisible();
	await expect(caption).toBeFocused();
	await expectNoAxeViolations(page, 'forced colors');
});

async function boundaryContrast(page: import('@playwright/test').Page) {
	return page
		.getByRole('textbox', { name: 'Caption' })
		.locator('xpath=../..')
		.evaluate((well) => {
			const canvas = document.createElement('canvas');
			canvas.width = canvas.height = 1;
			const ctx = canvas.getContext('2d')!;
			const style = getComputedStyle(well);
			const pixel = (color: string) => {
				ctx.fillStyle = color;
				ctx.fillRect(0, 0, 1, 1);
				return Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
			};
			const outer = pixel(getComputedStyle(well.closest('.example')!).backgroundColor);
			const inner = pixel(style.backgroundColor);
			const edge = pixel(style.borderTopColor);
			const lum = (rgb: number[]) =>
				rgb
					.map((v) => v / 255)
					.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
					.reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
			const ratio = (a: number[], b: number[]) =>
				(Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
			return Math.min(ratio(edge, outer), ratio(edge, inner));
		});
}

test('host-mapped forms retain accessible labels, focus, and visible boundaries', async ({
	page
}) => {
	await page.goto('/consumer/forms?host=chatgpt&mode=host&motion=none');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await caption.fill('');
	await expect(caption).toHaveAccessibleName('Caption');
	await expect(caption.locator('xpath=../..')).toHaveCSS('outline-style', 'solid');
	expect(await boundaryContrast(page)).toBeGreaterThanOrEqual(3);
	await expectNoAxeViolations(page, 'host-mapped forms');
});
