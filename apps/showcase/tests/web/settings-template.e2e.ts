import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, watchErrors } from './part-harness';

const route = '/consumer/settings-template';

test('SSR renders the sections and native fragment navigation without JavaScript', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto(route + '?allocation=phone');
		await expect(page.getByRole('heading', { name: 'Workspace settings' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Profile' }).getByRole('textbox')).toHaveValue(
			'Morgan'
		);
		const nav = page.getByRole('navigation', { name: 'Settings sections' });
		await nav.getByRole('link', { name: 'Messages' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/#messages$/);
		await expect(page.getByRole('heading', { name: 'Messages' })).toBeFocused();
		await expect(page.getByRole('switch', { name: 'Reminders' })).not.toBeChecked();
	} finally {
		await context.close();
	}
});

for (const direction of ['ltr', 'rtl']) {
	test(`allocation controls reflow in ${direction} without replacing or blurring a field`, async ({
		page
	}) => {
		const errors = watchErrors(page);
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(route + '?dir=' + direction);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const heading = page.getByRole('heading', { name: 'Profile' });
		const name = page.getByRole('textbox', { name: 'Display name' });
		const wideHeading = (await heading.boundingBox())!;
		const wideName = (await name.boundingBox())!;
		if (direction === 'rtl') {
			expect(wideHeading.x).toBeGreaterThanOrEqual(wideName.x + wideName.width);
		} else {
			expect(wideName.x).toBeGreaterThanOrEqual(wideHeading.x + wideHeading.width);
		}

		await name.fill('Morgan Example');
		await name.focus();
		const original = (await name.elementHandle())!;
		for (const allocation of ['inline', 'phone']) {
			await page.getByRole('button', { name: allocation, exact: true }).evaluate((button) => {
				(button as HTMLButtonElement).click();
			});
			expect((await name.boundingBox())!.y).toBeGreaterThan((await heading.boundingBox())!.y);
			await expect(name).toHaveCount(1);
			await expect(name).toBeFocused();
			await expect(name).toHaveValue('Morgan Example');
			expect(await name.evaluate((element, before) => element === before, original)).toBe(true);
			expect(
				await page
					.getByTestId('allocation')
					.evaluate((element) => element.scrollWidth - element.clientWidth)
			).toBeLessThanOrEqual(1);
		}
		await original.dispose();
		expect(errors).toEqual([]);
	});
}

test('phone allocation reserves the synthetic port inset and passes axe', async ({ page }) => {
	await page.setViewportSize({ width: 352, height: 760 });
	for (const mode of ['light', 'dark']) {
		await page.goto(route + '?allocation=phone&mode=' + mode);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const settings = page.getByTestId('allocation').locator('[data-knead="settings"]');
		await expect(settings).toHaveCSS('padding-bottom', '24px');
		await expectNoAxeViolations(page, `320px settings, ${mode}`);
	}
	await page.goto(route + '?allocation=phone&inset=off');
	await expect(page.getByTestId('allocation').locator('[data-knead="settings"]')).toHaveCSS(
		'padding-bottom',
		'0px'
	);
});

for (const mode of ['light', 'dark']) {
	test(`links to the sections take the theme's text colour, ${mode}`, async ({ page }) => {
		await page.goto(route + '?mode=' + mode);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const settings = page.getByTestId('allocation').locator('[data-knead="settings"]');
		const ink = await settings.evaluate((element) => getComputedStyle(element).color);
		const links = settings.getByRole('navigation').getByRole('link');
		await expect(links).toHaveCount(2);
		for (const link of await links.all()) {
			await expect(link).toHaveCSS('color', ink);
			await expect(link).toHaveCSS('text-decoration-line', 'underline');
		}
	});
}

test('each packaged field is reachable and actionable by keyboard', async ({ page }) => {
	const errors = watchErrors(page);
	await page.clock.install();
	await page.goto(route + '?allocation=inline');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const nav = page.getByRole('navigation', { name: 'Settings sections' });
	await nav.getByRole('link', { name: 'Profile' }).focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	const name = page.getByRole('textbox', { name: 'Display name' });
	await expect(name).toBeFocused();
	await name.fill('Sam');
	await page.keyboard.press('Enter');
	await expect(page.getByText(/Display name pending · Last confirmed: Morgan/)).toBeVisible();

	const format = page.getByRole('combobox', { name: 'Export format' });
	await format.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('option', { name: 'Rich text' })).toBeVisible();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	const profile = page.getByRole('region', { name: 'Profile' });
	await expect(
		profile.getByRole('status').filter({ hasText: /requested Rich text/ })
	).toBeVisible();

	const reminders = page.getByRole('switch', { name: 'Reminders' });
	await reminders.focus();
	await page.keyboard.press('Space');
	await expect(reminders).not.toBeChecked();

	const checkbox = page.getByRole('checkbox', { name: 'Attach a summary to the reminder' });
	await checkbox.focus();
	await page.keyboard.press('Space');
	await expect(checkbox).not.toBeChecked();

	const daily = page.getByRole('radio', { name: 'Daily' });
	const weekly = page.getByRole('radio', { name: 'Weekly' });
	await daily.focus();
	await page.keyboard.press('ArrowDown');
	await expect(weekly).toBeFocused();
	await expect(daily).toBeChecked();
	await expect(page.getByText(/Delivery interval pending · Last confirmed: daily/)).toBeVisible();

	await page.clock.runFor(1300);
	await expect(page.getByText('Display name confirmed: Sam')).toBeVisible();
	await expect(format).toHaveText(/Rich text/);
	await expect(reminders).toBeChecked();
	await expect(checkbox).toBeChecked();
	await expect(weekly).toBeChecked();
	expect(errors).toEqual([]);
});

test('a section keeps pending and failed owner outcomes across reflow, with explicit retry', async ({
	page
}) => {
	await page.clock.install();
	await page.goto(route);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Reject next request' }).click();
	const control = page.getByRole('switch', { name: 'Reminders' });
	const messages = page.getByRole('region', { name: 'Messages' });
	await control.focus();
	await page.keyboard.press('Space');
	await expect(
		messages.getByRole('status').filter({ hasText: /Pending: requested On/ })
	).toBeVisible();
	await expect(control).not.toBeChecked();
	await page.keyboard.press('Space');
	await page.getByRole('button', { name: 'phone', exact: true }).evaluate((button) => {
		(button as HTMLButtonElement).click();
	});
	await expect(control).toBeFocused();
	await expect(control).not.toBeChecked();
	await page.clock.runFor(1300);
	await expect(
		messages.getByRole('status').filter({ hasText: /Fixture owner declined the change/ })
	).toBeVisible();
	await expect(control).not.toBeChecked();
	await page.keyboard.press('Space');
	await expect(control).not.toBeChecked();
	await page.clock.runFor(1300);
	await expect(control).toBeChecked();
	await expect(
		messages.getByRole('status').filter({ hasText: /Fixture owner confirmed/ })
	).toBeVisible();
});
