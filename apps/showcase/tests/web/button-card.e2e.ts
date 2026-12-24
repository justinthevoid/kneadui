import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// /consumer/parts imports Button and Card from @kneadui/core/button and @kneadui/core/card, the
// built package, beside the root exports.
async function open(page: Page) {
	await page.goto('/consumer/parts');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

const readout = (page: Page, id: string) => page.getByTestId(id);

test('the sub-path Button and Card are the root entry components', async ({ page }) => {
	await open(page);
	await expect(readout(page, 'same-button')).toHaveText('Same Button: true');
	await expect(readout(page, 'same-card')).toHaveText('Same Card: true');
});

test('a Button activates once per Enter and Space, shows a 3px focus ring, and skips when disabled', async ({
	page
}) => {
	await open(page);
	const count = page.getByRole('button', { name: 'Count', exact: true });
	await page.getByRole('button', { name: 'Toggle busy' }).focus();
	await page.keyboard.press('Tab');
	await expect(count).toBeFocused();
	await expect(count).toHaveCSS('outline-style', 'solid');
	await expect(count).toHaveCSS('outline-width', '3px');
	await page.keyboard.press('Enter');
	await expect(readout(page, 'presses')).toHaveText('Count presses: 1');
	await page.keyboard.press('Space');
	await expect(readout(page, 'presses')).toHaveText('Count presses: 2');

	// Disabled: exposed as disabled, out of the tab order, and a click fires nothing.
	const unavailable = page.getByRole('button', { name: 'Unavailable' });
	await expect(unavailable).toBeDisabled();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Save' })).toBeFocused();
	await unavailable.click({ force: true });
	await expect(readout(page, 'disabled-presses')).toHaveText('Unavailable presses: 0');

	// The default type stays button, rendered by Bits UI.
	await expect(count).toHaveAttribute('type', 'button');
	await expect(count).toHaveAttribute('data-button-root');
	await expect(count).toHaveAttribute('data-knead', 'button');
});

test('a busy Button keeps its name, says it is busy, shows its ring and still activates', async ({
	page
}) => {
	await open(page);
	const save = page.getByRole('button', { name: 'Save', exact: true });
	await expect(save).toHaveAttribute('aria-busy', 'true');
	await expect(save).toHaveAccessibleName('Save');
	await expect(save.locator('[data-knead="busy-ring"]')).toBeVisible();
	await save.click();
	await expect(readout(page, 'busy-presses')).toHaveText('Save presses: 1');
	await save.focus();
	await page.keyboard.press('Enter');
	await expect(readout(page, 'busy-presses')).toHaveText('Save presses: 2');

	await page.getByRole('button', { name: 'Toggle busy' }).click();
	await expect(save).not.toHaveAttribute('aria-busy');
	await expect(save.locator('[data-knead="busy-ring"]')).toHaveCount(0);
});

test('an icon-only Button is named by its label, and the ARIA tree shows each button', async ({
	page
}) => {
	await open(page);
	const settings = page.getByRole('button', { name: 'Settings' });
	await expect(settings).toHaveAccessibleName('Settings');
	await expect(settings).toHaveAttribute('data-icon-only', 'true');
	await settings.click();
	await expect(readout(page, 'settings-presses')).toHaveText('Settings presses: 1');

	await expect(page.getByRole('region', { name: 'Buttons' }).locator('.row').first())
		.toMatchAriaSnapshot(`
		- button "Count"
		- button "Unavailable" [disabled]
		- button "Save"
		- button "Settings"
	`);
});

test('a submit Button submits its form; a default Button does not', async ({ page }) => {
	await open(page);
	const form = page.getByRole('form', { name: 'Message' });
	await form.getByRole('button', { name: 'Preview' }).click();
	await expect(readout(page, 'plain-presses')).toHaveText('Preview presses: 1');
	await expect(readout(page, 'submits')).toHaveText('Submits: 0');
	await form.getByRole('button', { name: 'Send' }).click();
	await expect(readout(page, 'submits')).toHaveText('Submits: 1');
	// Enter in the field submits through the form's submit button, not the plain one.
	await form.getByRole('textbox', { name: 'Message' }).press('Enter');
	await expect(readout(page, 'submits')).toHaveText('Submits: 2');
	await expect(readout(page, 'plain-presses')).toHaveText('Preview presses: 1');
});

test('bound refs are the rendered button and section', async ({ page }) => {
	await open(page);
	await expect(readout(page, 'button-ref')).toHaveText('Button ref: button');
	await expect(readout(page, 'card-ref')).toHaveText('Card ref: section');
});

test('a Card is a region named by its title, in words, and only its actions take focus', async ({
	page
}) => {
	await open(page);
	const disk = page.getByRole('region', { name: 'Disk space', exact: true });
	await expect(disk).toMatchAriaSnapshot(`
		- region "Disk space":
		  - heading "Disk space" [level=3]
		  - text: Warning
		  - paragraph: Checked 9:41 AM
		  - paragraph: "Drive C: is 92% full on a fictional device."
		  - button "Clean up"
		  - button "Later"
	`);
	await expect(disk).not.toHaveAttribute('tabindex');

	await page.getByRole('button', { name: 'Before the cards' }).focus();
	await page.keyboard.press('Tab');
	await expect(disk.getByRole('button', { name: 'Clean up' })).toBeFocused();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	await expect(disk.getByRole('button', { name: 'Later' })).toBeFocused();
	await page.keyboard.press('Space');
	await expect(readout(page, 'action-presses')).toHaveText('Actions: Clean up, Later');
});

test("a Card's class, id and other attributes land on its section; its own attributes win", async ({
	page
}) => {
	await open(page);
	const custom = page.locator('#custom-card');
	await expect(custom).toHaveCount(1);
	await expect(custom).toHaveJSProperty('tagName', 'SECTION');
	await expect(custom).toHaveClass(/\blab-extra\b/);
	await expect(custom).toHaveAttribute('data-testid', 'custom-card');
	await expect(custom).toHaveAttribute('data-knead', 'card');
	await expect(custom).not.toHaveAttribute('aria-labelledby', 'nowhere');
	await expect(page.getByRole('region', { name: 'Custom attributes' })).toHaveAttribute(
		'id',
		'custom-card'
	);

	// An out-of-range heading level is clamped to h6, as before.
	await expect(
		page
			.getByRole('region', { name: 'Clamped heading' })
			.getByRole('heading', { level: 6, name: 'Clamped heading' })
	).toBeVisible();
});

test('the parts page has no axe violations, light and dark', async ({ page }) => {
	await open(page);
	const example = page.locator('[data-example="parts"]');
	for (const mode of ['light', 'dark']) {
		await expect(example.locator('xpath=..')).toHaveAttribute('data-mode', mode);
		// The clamped fixture's h6 skips levels on purpose; axe reads everything else, its card included.
		const results = await new AxeBuilder({ page }).exclude('#clamped-card h6').analyze();
		expect(results.violations, mode).toEqual([]);
		if (mode === 'light') await page.getByRole('button', { name: 'Toggle color mode' }).click();
	}
});
