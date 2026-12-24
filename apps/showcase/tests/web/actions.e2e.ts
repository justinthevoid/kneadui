import { expect, test } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness';

test('new and legacy Button forms, names, variants and intent', async ({ page }) => {
	const errors = watchErrors(page);
	await openPart(page, 'actions');
	await expect(page.getByTestId('exports')).toContainText('true');
	const quiet = page.getByRole('button', { name: 'Quiet', exact: true });
	const ghost = page.getByRole('button', { name: 'Ghost', exact: true });
	await expect(quiet).toHaveAttribute('data-variant', 'quiet');
	await expect(quiet).toMatchAriaSnapshot('- button "Quiet"');
	await expect(ghost).toMatchAriaSnapshot('- button "Ghost"');
	await expect(page.getByRole('button', { name: 'Remove item' })).toMatchAriaSnapshot(
		'- button "Remove item"'
	);
	await expect(quiet.locator('.visual')).toHaveCSS(
		'background-color',
		await ghost.locator('.visual').evaluate((el) => getComputedStyle(el).backgroundColor)
	);
	const copy = page.getByRole('button', { name: 'Copy item' });
	await expect(copy).toHaveAccessibleName('Copy item');
	await expect(page.getByRole('button', { name: 'Fallback name' })).toHaveAccessibleName(
		'Fallback name'
	);
	await expect(page.getByRole('button', { name: 'Named icon action' })).toHaveAccessibleName(
		'Named icon action'
	);
	await expect(page.getByRole('button', { name: 'Native nullable name' })).toHaveAccessibleName(
		'Native nullable name'
	);
	await expect(copy.locator('svg')).toBeVisible();
	await expect(copy.locator('[aria-hidden="true"]').first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'External name' })).toHaveAccessibleName(
		'External name'
	);
	await copy.focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Space');
	await page.getByRole('button', { name: 'Legacy icon' }).click();
	await expect(page.getByTestId('presses')).toHaveText('3');
	await page.getByRole('button', { name: 'Preview form' }).click();
	await expect(page.getByTestId('submits')).toHaveText('0');
	await page.getByRole('button', { name: 'Submit form' }).click();
	await expect(page.getByTestId('submits')).toHaveText('1');
	expect(errors).toEqual([]);
});

test('danger button busy/disabled remain independent', async ({ page }) => {
	await openPart(page, 'actions');
	const danger = page.getByRole('button', { name: 'Remove item' });
	const width = (await danger.boundingBox())!.width;
	await page.getByRole('button', { name: 'Toggle busy' }).click();
	await expect(danger).toHaveAttribute('aria-busy', 'true');
	await expect(danger).toHaveAccessibleName('Remove item');
	await expect(danger.locator('[data-knead="busy-ring"]')).toBeVisible();
	expect((await danger.boundingBox())!.width).toBeCloseTo(width, 1);
	await danger.click();
	await expect(page.getByTestId('presses')).toHaveText('1');
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	await expect(danger).toBeDisabled();
	await danger.click({ force: true });
	await expect(page.getByTestId('presses')).toHaveText('1');
});

test('explicit Studio status is caller-owned; legacy tone stays static', async ({ page }) => {
	await openPart(page, 'actions');
	const group = page.getByRole('region', { name: 'Reported states' });
	for (const [state, tone] of [
		['saved', 'success'],
		['pending', 'working'],
		['offline', 'neutral'],
		['error', 'error'],
		['live', 'success']
	]) {
		const badge = group.locator(`[data-state="${state}"]`);
		await expect(badge).toHaveAttribute('data-tone', tone);
		await expect(badge.getByRole('status')).toHaveAttribute('aria-atomic', 'true');
		const label = state[0].toUpperCase() + state.slice(1);
		await expect(badge.getByText(label, { exact: true })).toHaveCount(1);
		await expect(badge).toMatchAriaSnapshot('- status: ' + label);
	}
	for (const legacy of ['Legacy status', 'Legacy error']) {
		const badge = group.locator('[data-knead="status"]').filter({ hasText: legacy });
		await expect(badge.getByRole('status')).toHaveCount(0);
		await expect(badge.locator('[aria-live]')).toHaveCount(0);
		await expect(badge.getByText(legacy, { exact: true })).toHaveCount(1);
	}
	const receipt = page.getByRole('group', { name: 'Operation result' });
	await expect(receipt.getByRole('status')).toHaveCount(1);
	await expect(receipt.getByRole('status')).toHaveText('Awaiting result');
	const result = page.getByRole('region', { name: 'State transition' }).getByRole('status');
	await expect(result).toHaveText('Pending');
	await page.getByRole('button', { name: 'Request action' }).click();
	await expect(result).toHaveText('Pending');
	await page.getByRole('button', { name: 'Receive saved result' }).click();
	await expect(result).toHaveText('Saved');
	await expect(result.locator('xpath=..')).toHaveAttribute('data-state', 'saved');
	await page.getByRole('button', { name: 'Receive error result' }).click();
	await expect(result).toHaveText('Error');
	await expect(result.locator('xpath=..')).toHaveAttribute('data-tone', 'error');
});

for (const host of ['chatgpt', 'claude-fullscreen']) {
	test(`icon action with supplementary Tooltip in ${host}`, async ({ page }) => {
		await openPart(page, 'actions', { host, motion: 'none' });
		const action = page.getByRole('button', { name: 'Help action' });
		await expect(action).toHaveAccessibleDescription('More detail about the action.');
		await action.focus();
		if (host === 'chatgpt') {
			await expect(page.getByRole('tooltip')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(page.getByRole('tooltip')).toHaveCount(0);
		} else {
			await expect(page.getByText('More detail about the action.')).toBeVisible();
			await expect(page.getByRole('tooltip')).toHaveCount(0);
		}
		await action.click();
		await expect(page.getByTestId('presses')).toHaveText('1');
	});
}

for (const mode of ['light', 'dark'] as const) {
	for (const brand of ['linen', 'iris']) {
		test(`new action/status contrast in ${brand} ${mode}`, async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 844 });
			await page.goto(`/consumer/actions?mode=${mode}&brand=${brand}`);
			await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
			await expectNoAxeViolations(page, mode + ' ' + brand);
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				320
			);
		});
	}
}

test('danger and status markers remain legible in forced colors', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openPart(page, 'actions');
	const danger = page.getByRole('button', { name: 'Remove item' });
	await danger.focus();
	await expect(danger).toHaveCSS('outline-style', 'solid');
	await expect(danger.locator('.visual')).toHaveCSS('border-top-style', 'solid');
	await expect(page.locator('[data-state="offline"] .dot')).toHaveCSS('border-top-style', 'solid');
	await page.getByRole('button', { name: 'Toggle busy' }).click();
	await expect(danger.locator('[data-knead="busy-ring"]')).toBeVisible();
	await expect(danger).toHaveAccessibleName('Remove item');
	const quiet = page.getByRole('button', { name: 'Quiet', exact: true });
	await expect(quiet).toHaveAttribute('aria-busy', 'true');
	const ghost = page.getByRole('button', { name: 'Ghost', exact: true });
	await page.getByRole('button', { name: 'Secondary', exact: true }).focus();
	for (const button of [ghost, quiet]) {
		await expect(button).toHaveAttribute('aria-busy', 'true');
		await expect(button).toHaveAccessibleName(button === quiet ? 'Quiet' : 'Ghost');
		await page.keyboard.press('Tab');
		await expect(button).toBeFocused();
		await expect(button).toHaveCSS('outline-style', 'solid');
		const visual = button.locator('.visual');
		const border = await visual.evaluate((el) => {
			const style = getComputedStyle(el);
			return {
				color: style.borderTopColor,
				background: style.backgroundColor,
				width: style.borderTopWidth
			};
		});
		expect(border.width).toBe('1px');
		expect(border.color).not.toBe('rgba(0, 0, 0, 0)');
		expect(border.color).not.toBe(border.background);
	}
	await page.getByRole('button', { name: 'Toggle disabled' }).click();
	for (const button of [ghost, quiet]) {
		await expect(button).toBeDisabled();
		await expect(button.locator('.visual')).toHaveCSS('border-top-width', '1px');
		const border = await button
			.locator('.visual')
			.evaluate((el) => getComputedStyle(el).borderTopColor);
		expect(border).not.toBe('rgba(0, 0, 0, 0)');
	}
});

test('reported state updates an established atomic live region with an unchanged label', async ({
	page
}) => {
	await openPart(page, 'actions');
	const group = page.getByRole('region', { name: 'Stable status transition' });
	const live = group.getByRole('status');
	await expect(live).toHaveText('');
	const before = await live.elementHandle();
	await group.getByRole('button', { name: 'Report sync pending' }).click();
	await expect(live).toHaveText('Sync — Pending');
	await expect(live).toHaveAttribute('aria-atomic', 'true');
	expect(await live.evaluate((element, original) => element === original, before)).toBe(true);
	await group.getByRole('button', { name: 'Report sync error' }).click();
	await expect(live).toHaveText('Sync — Error');
	expect(await live.evaluate((element, original) => element === original, before)).toBe(true);
	await expect(group).toMatchAriaSnapshot(`
		- region "Stable status transition":
		  - status: Sync — Error
		  - button "Report sync pending"
		  - button "Report sync error"
	`);
	await expect(
		page.getByRole('region', { name: 'Reported states' }).locator('[data-state="saved"]')
	).toMatchAriaSnapshot('- status: Saved');
	await expect(page.getByRole('button', { name: 'Fallback name' })).toMatchAriaSnapshot(
		'- button "Fallback name"'
	);
});

test('review regression: first late report establishes an empty live region before adding text', async ({
	page
}) => {
	await openPart(page, 'actions');
	const group = page.getByRole('region', { name: 'First late report' });
	await expect(group.getByRole('status')).toHaveCount(0);
	await group.evaluate((element) => {
		const root = element as HTMLElement;
		const observer = new MutationObserver(() => {
			const live = root.querySelector('[role="status"]');
			if (live) {
				root.dataset.initialAnnouncement = live.textContent ?? '';
				observer.disconnect();
			}
		});
		observer.observe(root, { childList: true, subtree: true });
	});
	await group.getByRole('button', { name: 'Report late pending' }).click();
	await expect(group).toHaveAttribute('data-initial-announcement', '');
	const live = group.getByRole('status');
	await expect(live).toHaveText('Late sync — Pending');
	const original = await live.elementHandle();
	await group.getByRole('button', { name: 'Report late saved' }).click();
	await expect(live).toHaveText('Late sync — Saved');
	expect(await live.evaluate((node, first) => node === first, original)).toBe(true);
});

test('late replacement uses the same empty region and publishes only the latest supplied report', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'actions');
	const now = new Date('2026-01-01T00:00:00Z');
	await page.clock.install({ time: now });
	await page.clock.pauseAt(new Date(now.getTime() + 1000));
	const group = page.getByRole('region', { name: 'First late report' });
	const badge = group.locator('[data-knead="status"]');
	const live = badge.getByRole('status');
	const intent = (name: string) =>
		group
			.getByRole('button', { name, exact: true })
			.evaluate((button) => (button as HTMLButtonElement).click());
	await expect(live).toHaveCount(0);
	await intent('Report late pending');
	await expect(live).toHaveText('');
	const staged = await live.elementHandle();
	await expect(badge).toHaveAttribute('data-state', 'pending');
	const pendingTree = await badge.ariaSnapshot();
	expect(pendingTree).toContain('Late sync');
	expect(pendingTree).toContain('Pending');
	await intent('Report late saved');
	await expect(live).toHaveText('');
	await expect(badge).toHaveAttribute('data-state', 'saved');
	expect(await live.evaluate((node, first) => node === first, staged)).toBe(true);
	await page.clock.runFor(64);
	await expect(live).toHaveText('Late sync — Saved');
	expect(await live.evaluate((node, first) => node === first, staged)).toBe(true);
	expect(await badge.ariaSnapshot()).not.toContain('Pending');
	expect(errors).toEqual([]);
});

test('withdrawn and disposed late channels cannot publish into a replacement region', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'actions');
	const now = new Date('2026-01-01T00:00:00Z');
	await page.clock.install({ time: now });
	await page.clock.pauseAt(new Date(now.getTime() + 1000));
	const group = page.getByRole('region', { name: 'First late report' });
	const badge = group.locator('[data-knead="status"]');
	const live = badge.getByRole('status');
	const intent = (name: string) =>
		group
			.getByRole('button', { name, exact: true })
			.evaluate((button) => (button as HTMLButtonElement).click());

	await intent('Report late pending');
	await expect(live).toHaveText('');
	const withdrawn = await live.elementHandle();
	await page.clock.runFor(16);
	await intent('Withdraw late report');
	await expect(live).toHaveCount(0);
	await expect(badge).not.toHaveAttribute('data-state');
	expect(await withdrawn!.evaluate((node) => node.isConnected)).toBe(false);
	await intent('Report late saved');
	await expect(live).toHaveText('');
	const replacement = await live.elementHandle();
	expect(await live.evaluate((node, previous) => node !== previous, withdrawn)).toBe(true);
	await page.clock.runFor(16);
	await expect(live).toHaveText('');
	await page.clock.runFor(48);
	await expect(live).toHaveText('Late sync — Saved');
	expect(await live.evaluate((node, staged) => node === staged, replacement)).toBe(true);

	await intent('Prepare late channel');
	await expect(live).toHaveText('');
	await expect(badge).not.toHaveAttribute('data-state');
	expect(await live.evaluate((node, staged) => node === staged, replacement)).toBe(true);
	await intent('Report late pending');
	await expect(live).toHaveText('Late sync — Pending');

	await intent('Withdraw late report');
	await expect(live).toHaveCount(0);
	await intent('Report late saved');
	await expect(live).toHaveText('');
	const disposed = await live.elementHandle();
	await intent('Toggle late badge');
	await expect(badge).toHaveCount(0);
	expect(await disposed!.evaluate((node) => node.isConnected)).toBe(false);
	await intent('Withdraw late report');
	await page.clock.runFor(64);
	await intent('Toggle late badge');
	await expect(badge).toHaveCount(1);
	await expect(live).toHaveCount(0);
	await expect(badge).toHaveText('Late sync');
	expect(errors).toEqual([]);
});

test('status SSR preserves the legacy, empty-channel and explicit-report contracts without scripts', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto('/consumer/actions');
		const legacy = page
			.getByRole('region', { name: 'First late report' })
			.locator('[data-knead="status"]');
		await expect(legacy.getByRole('status')).toHaveCount(0);
		await expect(legacy).toHaveText('Late sync');
		const prepared = page
			.getByRole('region', { name: 'Stable status transition' })
			.locator('[data-knead="status"]');
		await expect(prepared.getByRole('status')).toHaveText('');
		await expect(prepared).not.toHaveAttribute('data-state');
		const reported = page
			.getByRole('region', { name: 'State transition' })
			.locator('[data-knead="status"]');
		await expect(reported.getByRole('status')).toHaveText('Pending');
		await expect(reported).toHaveAttribute('data-state', 'pending');
		await expect(
			page.getByRole('group', { name: 'Operation result' }).getByRole('status')
		).toHaveCount(1);
	} finally {
		await context.close();
	}
});
