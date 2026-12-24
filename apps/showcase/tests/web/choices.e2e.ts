import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

test('chip emits controlled selection intent and independent removal without inventing state', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'choices');
	await expect(page.getByTestId('exports')).toContainText('true');
	const chip = page.getByRole('button', { name: 'Include backups', exact: true });
	await chip.click();
	await expect(chip).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByTestId('chip-calls')).toHaveText('true');
	await page.getByRole('button', { name: 'Remove Include backups' }).click();
	await expect(page.getByTestId('removals')).toHaveText('1');
	await expect(page.getByTestId('chip-calls')).toHaveText('true');
	await page.getByRole('button', { name: 'Accept future intents' }).click();
	await chip.focus();
	await page.keyboard.press('Space');
	await expect(chip).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('chip-calls')).toHaveText('true,true');
	await page.keyboard.press('Enter');
	await expect(chip).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByTestId('chip-calls')).toHaveText('true,true,false');
	await expect(page.getByRole('button', { name: 'Static tag' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Disabled tag', exact: true })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Remove Disabled tag' })).toBeDisabled();
	expect(errors).toEqual([]);
});

test('both radio presentations handle unselected state, keyboard arrows and disabled choices', async ({
	page
}) => {
	await openPart(page, 'choices');
	const segments = page.getByRole('radiogroup', { name: 'Time range' });
	const day = segments.getByRole('radio', { name: 'Show one day' });
	const month = segments.getByRole('radio', { name: 'Month' });
	await expect(segments.getByRole('radio', { checked: true })).toHaveCount(0);
	await expect(day).toBeEnabled();
	await expect(segments.getByRole('radio', { name: 'Week' })).toBeDisabled();
	await day.focus();
	await page.keyboard.press('ArrowRight');
	await expect(month).toBeFocused();
	await expect(month).toBeChecked();
	await expect(page.getByTestId('segment-calls')).toHaveText('month');
	await page.keyboard.press('ArrowRight');
	await expect(segments.getByRole('radio', { name: 'Empty identifier' })).toBeChecked();
	await page.keyboard.press('ArrowRight');
	await expect(day).toBeChecked();
	await page.keyboard.press('Tab');
	await expect(
		page
			.getByRole('radiogroup', { name: 'Review outcome' })
			.getByRole('radio', { name: '1 · Needs another pass' })
	).toBeFocused();

	const radio = page.getByRole('radiogroup', { name: 'Review outcome' });
	const first = radio.getByRole('radio', { name: '1 · Needs another pass' });
	const last = radio.getByRole('radio', { name: '3 · Looks good' });
	await expect(first.locator('xpath=..')).toHaveText('1 Retry');
	await expect(first).toBeEnabled();
	await first.focus();
	await page.keyboard.press('ArrowDown');
	await expect(last).toBeFocused();
	await expect(last).toBeChecked();
	await expect(page.getByTestId('choice-calls')).toHaveText('3');
	await page.keyboard.press('ArrowDown');
	await expect(first).toBeChecked();
	await page.keyboard.press('Shift+Tab');
	await expect(day).toBeFocused();
});

test('named form values remain raw, no invalid or disabled submission, and external changes emit no intent', async ({
	page
}) => {
	await openPart(page, 'choices');
	const inspect = page.getByRole('button', { name: 'Inspect form' });
	const data = page.getByTestId('form-data');
	await inspect.click();
	await expect(data).toHaveText('[]');
	await page.getByRole('radio', { name: 'Empty identifier' }).click();
	await page.getByRole('radio', { name: '3 · Looks good' }).click();
	await inspect.click();
	await expect(data).toHaveText('[["range",""],["outcome","3"]]');
	await page.getByRole('button', { name: 'External invalid values' }).click();
	await inspect.click();
	await expect(data).toHaveText('[]');
	await expect(page.getByTestId('choice-calls')).toHaveText('3');
	await page.getByRole('radio', { name: 'Show one day' }).click();
	await page.getByRole('radio', { name: '1 · Needs another pass' }).click();
	await page.getByRole('button', { name: 'Toggle groups disabled' }).click();
	await inspect.click();
	await expect(data).toHaveText('[]');
	await expect(
		page.getByTestId('choice-form').locator('input[type="radio"]:not(:disabled)')
	).toHaveCount(0);
});

for (const mode of ['light', 'dark'] as const) {
	test(`choice controls fit narrow view and pass axe in ${mode}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 844 });
		await openPart(page, 'choices', { mode });
		await page.getByRole('radio', { name: 'Show one day' }).click();
		await page.getByRole('radio', { name: '3 · Looks good' }).click();
		await expectNoAxeViolations(page, mode);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});
}

test('forced-colors radio selection stays visible with keyboard focus', async ({
	page,
	browserName
}) => {
	test.skip(browserName === 'webkit', 'Safari has no forced colours');
	await page.emulateMedia({ forcedColors: 'active' });
	await openPart(page, 'choices');
	const radio = page.getByRole('radiogroup', { name: 'Review outcome' });
	const first = radio.getByRole('radio', { name: '1 · Needs another pass' });
	const last = radio.getByRole('radio', { name: '3 · Looks good' });
	await first.focus();
	await page.keyboard.press('Space');
	await expect(first).toBeChecked();
	await page.keyboard.press('ArrowDown');
	await expect(last).toBeFocused();
	await expect(last).toBeChecked();
	await expect(last.locator('xpath=..').locator('.visual')).toHaveCSS('outline-style', 'solid');
	await expect(last.locator('xpath=..').locator('.indicator')).toBeVisible();
	expect(
		await last
			.locator('xpath=..')
			.locator('.indicator')
			.evaluate((element) => getComputedStyle(element, '::after').backgroundColor)
	).not.toBe('rgba(0, 0, 0, 0)');
});

test('review regression: explicitly enabled Bits radio options participate in arrow navigation', async ({
	page
}) => {
	await openPart(page, 'choices');
	const group = page.getByRole('radiogroup', { name: 'Local choice' });
	const a = group.getByRole('radio', { name: 'Local A' });
	const b = group.getByRole('radio', { name: 'Local B' });
	await a.focus();
	await page.keyboard.press('ArrowDown');
	await expect(b).toBeFocused();
	await expect(b).toBeChecked();
	await page.keyboard.press('ArrowDown');
	await expect(a).toBeChecked();
});

test('review regression: native form reset clears the initially unselected named choices', async ({
	page
}) => {
	await openPart(page, 'choices');
	const form = page.getByTestId('choice-form');
	await form.getByRole('radio', { name: 'Show one day' }).click();
	await form.getByRole('radio', { name: '3 · Looks good' }).click();
	await form.getByRole('button', { name: 'Inspect form' }).click();
	await expect(form.getByTestId('form-data')).toHaveText('[["range","day"],["outcome","3"]]');
	await form.evaluate((element: HTMLFormElement) => element.reset());
	await expect(form.getByRole('radio', { name: 'Show one day' })).not.toBeChecked();
	await expect(form.getByRole('radio', { name: '3 · Looks good' })).not.toBeChecked();
	await form.getByRole('button', { name: 'Inspect form' }).click();
	await expect(form.getByTestId('form-data')).toHaveText('[]');
});

test('review regression: separate segmented controls with the same form name remain mutually exclusive', async ({
	page
}) => {
	await openPart(page, 'choices');
	const form = page.getByTestId('shared-name-form');
	const a = form.getByRole('radio', { name: 'Shared A' });
	const c = form.getByRole('radio', { name: 'Shared C' });
	await a.click();
	await expect(a).toBeChecked();
	await c.click();
	await expect(c).toBeChecked();
	await expect(a).not.toBeChecked();
	expect(await form.evaluate((element: HTMLFormElement) => [...new FormData(element)])).toEqual([
		['shared', 'c']
	]);
	await form.getByRole('button', { name: 'Reset shared choices' }).click();
	await expect(c).not.toBeChecked();
	expect(await form.evaluate((element: HTMLFormElement) => [...new FormData(element)])).toEqual([]);
});
