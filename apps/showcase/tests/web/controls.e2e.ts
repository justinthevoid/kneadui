import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function open(page: Page) {
	await page.goto('/consumer/controls');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

test('segmented control is a radio group with native arrow-key selection', async ({ page }) => {
	await open(page);
	const group = page.getByRole('radiogroup', { name: 'Time range' });
	await expect(group.getByRole('radio', { name: 'Day' })).toBeChecked();
	await group.getByRole('radio', { name: 'Day' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(group.getByRole('radio', { name: 'Week' })).toBeChecked();
	await expect(group.getByRole('radio', { name: 'Week' })).toBeFocused();
	await expect(page.getByTestId('range')).toHaveText('Range: week');
	// The disabled option is skipped and selection wraps to the first option.
	await page.keyboard.press('ArrowRight');
	await expect(group.getByRole('radio', { name: 'Hour' })).toBeChecked();
	await expect(group.getByRole('radio', { name: 'Year' })).toBeDisabled();
	// The transparent native radio covers the whole segment, so a pointer press lands on it.
	await group.getByRole('radio', { name: 'Day' }).click();
	await expect(page.getByTestId('range')).toHaveText('Range: day');
	// Only the checked radio is a tab stop.
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	await expect(group.getByRole('radio', { name: 'Day' })).toBeFocused();
});

test('automatic tabs use a roving tab stop, skip disabled tabs and wrap', async ({ page }) => {
	await open(page);
	const tabs = page.getByTestId('auto-tabs');
	const list = tabs.getByRole('tablist', { name: 'Device sections' });
	const overview = list.getByRole('tab', { name: 'Overview' });
	await expect(overview).toHaveAttribute('aria-selected', 'true');
	await expect(overview).toHaveAttribute('tabindex', '0');
	await expect(list.getByRole('tab', { name: 'Logs' })).toHaveAttribute('tabindex', '-1');
	await expect(tabs.getByRole('tabpanel')).toHaveAccessibleName('Overview');
	await overview.focus();
	await page.keyboard.press('ArrowRight');
	await expect(list.getByRole('tab', { name: 'Logs' })).toBeFocused();
	await expect(list.getByRole('tab', { name: 'Logs' })).toHaveAttribute('aria-selected', 'true');
	await expect(tabs.getByRole('tabpanel')).toContainText('Logs panel');
	await page.keyboard.press('ArrowRight');
	await expect(list.getByRole('tab', { name: 'Files' })).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(overview).toBeFocused();
	await page.keyboard.press('End');
	await expect(list.getByRole('tab', { name: 'Files' })).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Home');
	await expect(overview).toHaveAttribute('aria-selected', 'true');
	// Tab moves from the selected tab into its panel.
	await page.keyboard.press('Tab');
	await expect(tabs.getByRole('tabpanel')).toBeFocused();
});

test('manual tabs move focus with arrows and select only on Enter or Space', async ({ page }) => {
	await open(page);
	const list = page.getByTestId('manual-tabs').getByRole('tablist', { name: 'Metric' });
	await list.getByRole('tab', { name: 'CPU' }).focus();
	await page.keyboard.press('ArrowRight');
	const memory = list.getByRole('tab', { name: 'Memory' });
	await expect(memory).toBeFocused();
	await expect(memory).toHaveAttribute('aria-selected', 'false');
	await expect(memory).toHaveAttribute('tabindex', '0');
	await page.keyboard.press('Enter');
	await expect(memory).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press(' ');
	await expect(list.getByRole('tab', { name: 'Disk' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('manual-tabs').getByRole('tabpanel')).toContainText('Disk trend');
});

test('meter reports value, thresholds and status in text and shape, not color alone', async ({
	page
}) => {
	await open(page);
	const drive = page.getByTestId('drive-meter');
	const meter = drive.getByRole('meter', { name: 'Drive C:' });
	await expect(meter).toHaveAttribute('aria-valuenow', '62');
	await expect(meter).toHaveAttribute('aria-valuetext', '62% used');
	await expect(meter).toHaveAccessibleDescription('38 GB free of 100 GB');
	await expect(drive.locator('[data-knead="meter"]')).toHaveAttribute('data-level', 'optimal');
	await page.getByRole('button', { name: '82%' }).click();
	await expect(drive.locator('[data-knead="meter"]')).toHaveAttribute('data-level', 'suboptimal');
	await expect(meter).toHaveAttribute('aria-valuetext', '82% used, High');
	await expect(drive.getByText('High', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: '96%' }).click();
	await expect(drive.locator('[data-knead="meter"]')).toHaveAttribute('data-level', 'critical');
	await expect(drive.locator('.marker')).toBeVisible();
	const progress = page.getByTestId('transfer-progress').getByRole('progressbar');
	await expect(progress).toHaveAccessibleName('Copying photos.zip');
	await expect(progress).toHaveAttribute('aria-valuetext', '40 of 100 MB');
	const waiting = page.getByTestId('indeterminate-progress').getByRole('progressbar');
	await expect(waiting).not.toHaveAttribute('aria-valuenow', /.*/);
});

test("a meter's words read on the desk at every level, in both brands and modes", async ({
	page,
	browserName
}) => {
	test.slow();
	await open(page);
	const meter = page.getByTestId('drive-meter').locator('[data-knead="meter"]');
	await meter.evaluate((element) => (element.style.background = 'var(--knead-surface-desk)'));
	for (const brand of ['linen', 'iris']) {
		for (const mode of ['light', 'dark']) {
			for (const [level, used] of [
				['suboptimal', '82%'],
				['critical', '96%']
			]) {
				await page.getByRole('button', { name: used }).click();
				await expect(meter).toHaveAttribute('data-level', level);
				const { passes, violations, incomplete } = await new AxeBuilder({ page })
					.include('[data-testid="drive-meter"] [data-knead="meter"]')
					.withRules(['color-contrast'])
					.analyze();
				const where = `${brand} ${mode} ${level}`;
				// In Firefox axe can't tell what is behind the words, so it only says so.
				const unsure = browserName === 'firefox' ? [] : incomplete;
				expect([...violations, ...unsure], where).toEqual([]);
				if (browserName !== 'firefox') expect(JSON.stringify(passes), where).toContain('High');
			}
			await page.getByRole('button', { name: 'Toggle color mode' }).click();
		}
		await page.getByRole('button', { name: 'Toggle brand' }).click();
	}
});

test('text fields link description and error, and search clears back to the input', async ({
	page
}) => {
	await open(page);
	const hostname = page.getByLabel('Hostname', { exact: true });
	await expect(hostname).toHaveAccessibleDescription('Shown in the device list.');
	await expect(hostname).not.toHaveAttribute('aria-invalid', /.*/);
	await hostname.fill('bad host!');
	await expect(hostname).toHaveAttribute('aria-invalid', 'true');
	await expect(hostname).toHaveAccessibleDescription(
		'Shown in the device list. Use letters, numbers and hyphens only.'
	);
	const search = page.getByRole('searchbox', { name: 'Search devices' });
	await expect(page.getByRole('button', { name: 'Clear search' })).toHaveCount(0);
	await search.fill('nas');
	await expect(page.getByTestId('query')).toHaveText('Query: nas');
	await page.getByRole('button', { name: 'Clear search' }).click();
	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();
	await expect(page.getByLabel('Share address')).toHaveAttribute('readonly', '');
});

test('chips toggle with aria-pressed and removal is a separate named button', async ({ page }) => {
	await open(page);
	const online = page.getByRole('button', { name: 'online', exact: true });
	const offline = page.getByRole('button', { name: 'offline', exact: true });
	await expect(online).toHaveAttribute('aria-pressed', 'true');
	await expect(offline).toHaveAttribute('aria-pressed', 'false');
	await offline.focus();
	await page.keyboard.press('Space');
	await expect(offline).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Remove media' }).click();
	await expect(page.getByTestId('tags').getByText('media')).toHaveCount(0);
	await expect(page.getByTestId('tags').getByText('backup')).toBeVisible();
	await expect(page.getByText('Static · degraded')).toBeVisible();
});

test('skeleton announces once, hides bones and stays still under reduced motion', async ({
	page
}) => {
	await open(page);
	await expect(page.getByRole('status').filter({ hasText: 'Loading device details' })).toHaveCount(
		1
	);
	const skeleton = page.locator('[data-knead="skeleton"]').first();
	await expect(skeleton.locator('[data-part="skeleton-bone"]').first()).toHaveAttribute(
		'aria-hidden',
		'true'
	);
	await page.getByRole('button', { name: 'Toggle loading' }).click();
	await page.getByRole('button', { name: 'Toggle loading' }).click();
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBeGreaterThan(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBe(0);
	await page.getByRole('button', { name: 'Toggle loading' }).click();
	await expect(page.locator('[data-knead="skeleton"]')).toHaveCount(0);
});

test('busy button keeps its name and width and shows a working ring', async ({ page }) => {
	await open(page);
	const button = page.getByRole('button', { name: 'Restart service' });
	const before = await button.boundingBox();
	await button.click();
	await expect(button).toHaveAttribute('aria-busy', 'true');
	await expect(button).toHaveAccessibleName('Restart service');
	await expect(button.locator('[data-knead="busy-ring"]')).toBeVisible();
	const after = await button.boundingBox();
	expect(after?.width).toBe(before?.width);
	expect(after?.height).toBe(before?.height);
	await button
		.locator('xpath=..')
		.screenshot({ path: test.info().outputPath('busy-buttons.png'), animations: 'disabled' });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(
		await button
			.locator('[data-knead="busy-ring"]')
			.evaluate((el) => getComputedStyle(el).animationName)
	).toBe('none');
	await button.click();
	await expect(button).not.toHaveAttribute('aria-busy', /.*/);
	await expect(button.locator('[data-knead="busy-ring"]')).toHaveCount(0);
});

test('dialog is modal, locks scroll, closes on Escape and returns focus', async ({ page }) => {
	await open(page);
	const trigger = page.getByRole('button', { name: 'Open dialog' });
	await trigger.click();
	const dialog = page.getByRole('dialog', { name: 'Restart fixture service?' });
	await expect(dialog).toBeVisible();
	await expect(dialog).toHaveAccessibleDescription(
		'This fictional service restarts in a few seconds.'
	);
	expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
	// Bits modal scope prevents outside controls from taking focus.
	expect(
		await page.evaluate(() => {
			const outside = [...document.querySelectorAll('button')].find(
				(button) => button.textContent?.trim() === 'Toggle brand'
			);
			outside?.focus();
			return (
				!!document
					.querySelector('[data-knead="dialog"][aria-modal="true"]')
					?.contains(document.activeElement) && document.activeElement !== outside
			);
		})
	).toBe(true);
	// Focus stays inside the dialog as it cycles through its controls.
	for (let i = 0; i < 6; i += 1) {
		await page.keyboard.press('Tab');
		const inside = await page.evaluate(
			() => !!document.activeElement?.closest('[data-knead="dialog"][aria-modal="true"]')
		);
		expect(inside).toBe(true);
	}
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(trigger).toBeFocused();
	await expect(page.getByTestId('last-close')).toHaveText('Last close: escape');
	expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('dialog actions, close button and backdrop each close with a reason', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Open dialog' }).click();
	const dialog = page.getByRole('dialog', { name: 'Restart fixture service?' });
	await dialog.getByRole('button', { name: 'Restart' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('confirmations')).toHaveText('Confirmed: 1');
	await expect(page.getByTestId('last-close')).toHaveText('Last close: programmatic');

	await page.getByRole('button', { name: 'Open dialog' }).click();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('last-close')).toHaveText('Last close: close-button');

	await page.getByRole('button', { name: 'Open dialog' }).click();
	await expect(dialog).toBeVisible();
	await page.mouse.click(5, 5);
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('last-close')).toHaveText('Last close: backdrop');
});

test('a non-dismissible dialog ignores Escape and the backdrop', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Open required dialog' }).click();
	const dialog = page.getByRole('dialog', { name: 'Choose before continuing' });
	await expect(dialog.getByRole('button', { name: 'Close' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.mouse.click(5, 5);
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Done' }).click();
	await expect(dialog).toBeHidden();
});

test('bottom sheet docks to the bottom edge on a narrow screen and keeps the theme', async ({
	page
}) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await open(page);
	await page.getByRole('button', { name: 'Toggle color mode' }).click();
	await page.getByRole('button', { name: 'Open sheet' }).click();
	const sheet = page.getByRole('dialog', { name: 'Device actions' });
	await expect(sheet).toBeVisible();
	await expect(sheet).toHaveAttribute('data-knead', 'bottom-sheet');
	const box = await sheet.boundingBox();
	expect(box && Math.round(box.y + box.height)).toBe(800);
	expect(box?.width).toBe(375);
	// The portaled surface still takes its provider's dark tokens: since the sheet became a Drawer,
	// the dark floating surface over the scrim, as DESIGN.md has floating panels.
	const surface = sheet.locator('[data-part="surface"]');
	expect(await surface.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
		'rgb(41, 41, 46)'
	);
	// After its entrance settles, the visible surface sits flush with the bottom edge.
	await expect
		.poll(() => surface.evaluate((el) => Math.round(el.getBoundingClientRect().bottom)))
		.toBe(800);
	await page.screenshot({ path: test.info().outputPath('sheet-375-dark.png') });
	await sheet.getByRole('button', { name: 'Wake' }).click();
	await expect(sheet).toBeHidden();
	await expect(page.getByRole('button', { name: 'Open sheet' })).toBeFocused();
});

test('controls reflow without horizontal scroll and pass axe in both brands, modes and hosts', async ({
	page
}, info) => {
	await open(page);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const combos: Array<[string[], number]> = [
		[[], 1240],
		[['Toggle color mode'], 375],
		[['Toggle brand'], 320],
		[['Toggle color mode'], 768],
		[['Toggle host profile'], 390],
		[['Toggle color mode'], 1240]
	];
	for (const [index, [clicks, width]] of combos.entries()) {
		for (const name of clicks) await page.getByRole('button', { name, exact: true }).click();
		await page.setViewportSize({ width, height: 900 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true
		);
		expect(
			(await new AxeBuilder({ page }).include('[data-example="controls"]').analyze()).violations
		).toEqual([]);
		await page.screenshot({
			path: info.outputPath(`controls-${index}-${width}.png`),
			fullPage: true
		});
	}
	await page.getByRole('button', { name: 'Open dialog' }).click();
	expect(
		(await new AxeBuilder({ page }).include('[data-knead="dialog"][data-state="open"]').analyze())
			.violations
	).toEqual([]);
	await page.screenshot({ path: info.outputPath('controls-dialog.png') });
});
