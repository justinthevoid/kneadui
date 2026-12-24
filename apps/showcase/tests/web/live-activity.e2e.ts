import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, portalOf, watchErrors } from './part-harness.ts';

const activity = (page: Page) =>
	page.getByTestId('activity-surface').locator('[data-knead="live-activity"]');
const primary = (page: Page) => activity(page).locator('[data-part="activity-primary"]');
const secondary = (page: Page) => activity(page).locator('[data-part="activity-secondary"]');
const announcement = (page: Page) => activity(page).locator('[data-part="activity-announcements"]');
const trigger = (page: Page) => activity(page).getByRole('button', { name: /^Live activity\./ });
const details = (page: Page) => page.locator('[data-part="activity-details"]');
const ring = (page: Page) => primary(page).locator('[data-part="activity-ring-progress"]');
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('100 percent is not done; only adapter confirmation shows a check for four seconds', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await expect(page.getByTestId('same-activity')).toHaveText('Same LiveActivity: true');
	await expect(activity(page)).toHaveAttribute('data-state', 'empty');
	await expect(primary(page)).toHaveCount(0);
	await click(page, 'Start render');
	await click(page, 'Count complete');
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
	await expect(primary(page)).toContainText('40 of 40');
	await expect(primary(page)).toContainText('Awaiting confirmation');
	await expect(primary(page).locator('[data-part="activity-check"]')).toHaveCount(0);
	await expect(announcement(page)).toContainText('100% · Awaiting confirmation');
	await page.clock.runFor(10000);
	await expect(primary(page)).toBeVisible();
	await click(page, 'Confirm render');
	await expect(primary(page)).toHaveAttribute('data-state', 'confirmed');
	await expect(primary(page).locator('[data-part="activity-check"]')).toBeVisible();
	await expect(primary(page)).toContainText('All clips saved');
	await page.clock.runFor(2500);
	await click(page, 'Republish');
	await expect(primary(page)).toBeVisible();
	await page.clock.runFor(1700);
	await expect(primary(page)).toHaveCount(0);
	await expect(page.getByTestId('record-count')).toHaveText('Adapter records: 1');
	await click(page, 'Republish');
	await expect(primary(page)).toHaveCount(0);
});

test('quarter announcements stay stable between measured crossings and across republishes', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Start render');
	const start = await announcement(page).textContent();
	expect(start).toContain('Started');
	await click(page, 'Progress 24');
	await expect(announcement(page)).toHaveText(start!);
	await click(page, 'Progress 25');
	await expect(announcement(page)).toContainText('25% · In progress');
	const quarter = await announcement(page).textContent();
	await click(page, 'Progress 26');
	await click(page, 'Republish');
	await expect(announcement(page)).toHaveText(quarter!);
	await click(page, 'Progress 75');
	await expect(announcement(page)).toContainText('75% · In progress');
	await click(page, 'Progress 50');
	await expect(announcement(page)).toContainText('75% · In progress');
	await click(page, 'Count complete');
	await expect(announcement(page)).toContainText('100% · Awaiting confirmation');
	await click(page, 'Fail render');
	await expect(announcement(page)).toContainText('Failed: Worker disconnected');
});

test('failure stays visible, details include the reason, and it never gets a completion check', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Progress 75');
	await click(page, 'Fail render');
	await expect(primary(page)).toHaveAttribute('data-state', 'failed');
	await expect(primary(page)).toContainText('Failed · Look into it');
	await expect(primary(page).locator('[data-part="activity-check"]')).toHaveCount(0);
	await page.clock.runFor(20000);
	await trigger(page).click();
	await expect(details(page)).toContainText('Worker disconnected');
	await expect(details(page).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
});

test('start order, not arrival or array order, selects the primary and count', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Start render');
	await expect(primary(page)).toHaveAttribute('data-activity-id', 'render');
	await expect(secondary(page)).toHaveCount(0);
	await click(page, 'Start export');
	await expect(primary(page)).toHaveAttribute('data-activity-id', 'export');
	await expect(secondary(page)).toHaveAttribute('data-activity-id', 'render');
	await click(page, 'Start index');
	await expect(primary(page)).toHaveAttribute('data-activity-id', 'index');
	await expect(secondary(page)).toHaveText('+2');
	await click(page, 'Reverse records');
	await click(page, 'Republish');
	await expect(primary(page)).toHaveAttribute('data-activity-id', 'index');
	await expect(secondary(page)).toHaveText('+2');
	await trigger(page).click();
	await expect(details(page).getByRole('listitem')).toHaveCount(3);
});

test('unknown, invalid and zero stay distinct in the pill and the details', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await expect(primary(page)).toContainText('0%');
	await trigger(page).click();
	await expect(details(page).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
	await trigger(page).click();
	await click(page, 'Unknown progress');
	await expect(primary(page)).toContainText('Progress unknown');
	await expect(primary(page).locator('[data-part="activity-ring"]')).toHaveAttribute(
		'data-unknown',
		'true'
	);
	await click(page, 'Invalid total');
	await expect(primary(page)).toContainText('Progress unknown');
	await trigger(page).click();
	await expect(details(page).getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
});

for (const host of ['claude-inline', 'codex', 'plain-web', 'chatgpt'] as const) {
	test('keyboard details and host link intents work on ' + host, async ({ page }) => {
		const errors = watchErrors(page);
		await openPart(page, 'live-activity', { host, motion: 'none' });
		await click(page, 'Start render');
		const floating = host === 'chatgpt';
		await expect(activity(page)).toHaveAttribute(
			'data-placement',
			floating ? 'floating' : 'inline'
		);
		await trigger(page).focus();
		await trigger(page).press('Enter');
		await expect(details(page)).toBeVisible();
		if (floating)
			await expect(portalOf(page).locator('[data-part="activity-details"]')).toBeVisible();
		else await expect(activity(page).locator('[data-part="activity-details"]')).toBeVisible();
		await expect(details(page)).toContainText('About two minutes remaining');
		await details(page).getByRole('button', { name: 'Open render' }).focus();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('link-log')).toHaveText('https://example.com/operation/render');
		await expect(primary(page)).toHaveAttribute('data-state', 'pending');
		await page.keyboard.press('Escape');
		await expect(details(page)).toHaveCount(0);
		await expect(trigger(page)).toBeFocused();
		expect(errors).toEqual([]);
	});
}

test('inline display and a withdrawn floating capability use a reachable inline row', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Inline display');
	await expect(activity(page)).toHaveAttribute('data-placement', 'inline');
	await trigger(page).click();
	await expect(activity(page).locator('[data-part="activity-details"]')).toBeVisible();
	await click(page, 'Fullscreen display');
	await expect(activity(page)).toHaveAttribute('data-placement', 'floating');
	await click(page, 'Inline host');
	await expect(activity(page)).toHaveAttribute('data-placement', 'inline');
	await trigger(page).click();
	await expect(activity(page).locator('[data-part="activity-details"]')).toBeVisible();
	await expect(portalOf(page).locator('[data-part="activity-details"]')).toHaveCount(0);
});

test('nested activity in a dialog never escapes its modal scope', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Open dialog');
	const dialog = page.getByRole('dialog', { name: 'Activity dialog' });
	const inner = dialog.locator('[data-knead="live-activity"]');
	await expect(inner).toHaveAttribute('data-placement', 'inline');
	await inner.getByRole('button', { name: /^Dialog activity\./ }).click();
	await expect(inner.locator('[data-part="activity-details"]')).toBeVisible();
	await inner.getByRole('button', { name: 'Open render' }).focus();
	await page.keyboard.press('Escape');
	await expect(inner.locator('[data-part="activity-details"]')).toHaveCount(0);
	await expect(dialog).toBeVisible();
});

test('link errors do not change the outcome; missing capability prevents the action', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Reject links');
	await trigger(page).click();
	await details(page).getByRole('button', { name: 'Open render' }).click();
	await expect(details(page)).toContainText('Link refused');
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
	await trigger(page).click();
	await click(page, 'Disable links');
	await trigger(page).click();
	await expect(details(page).getByRole('button', { name: 'Open render' })).toBeDisabled();
	await expect(page.getByTestId('link-log').locator('li')).toHaveCount(1);
});

for (const motion of ['none', 'reduced', 'system'] as const) {
	test(
		'ring respects ' + motion + ' and never runs ahead of a lower measured value',
		async ({ page }) => {
			await openPart(page, 'live-activity', { host: 'chatgpt', motion });
			await click(page, 'Start render');
			const observed = await page.evaluate(async () => {
				const button = [...document.querySelectorAll('button')].find(
					(element) => element.textContent?.trim() === 'Progress 75'
				)!;
				button.click();
				const selector = '[data-part="activity-primary"] [data-part="activity-ring-progress"]';
				let most = 0;
				const offsets: number[] = [];
				for (let index = 0; index < 6; index++) {
					await new Promise(requestAnimationFrame);
					const circle = document.querySelector(selector)!;
					most = Math.max(
						most,
						circle.getAnimations().filter((animation) => animation.playState === 'running').length
					);
					offsets.push(parseFloat(getComputedStyle(circle).strokeDashoffset));
				}
				return { most, offsets };
			});
			expect(observed.offsets.every((offset) => offset >= 24.9 && offset <= 100.1)).toBeTruthy();
			if (motion === 'system') expect(observed.most).toBeGreaterThan(0);
			else {
				expect(observed.most).toBe(0);
				expect(observed.offsets.every((offset) => Math.abs(offset - 25) < 0.1)).toBeTruthy();
			}
			await click(page, 'Progress 24');
			await expect(ring(page)).toHaveAttribute('stroke-dashoffset', '76');
			await expect
				.poll(() =>
					ring(page).evaluate((element) => parseFloat(getComputedStyle(element).strokeDashoffset))
				)
				.toBeCloseTo(76, 1);
			await click(page, 'Progress 90');
			await click(page, 'Disable motion');
			await expect
				.poll(() => ring(page).evaluate((element) => element.getAnimations().length))
				.toBe(0);
			await expect
				.poll(() =>
					ring(page).evaluate((element) => parseFloat(getComputedStyle(element).strokeDashoffset))
				)
				.toBeCloseTo(10, 1);
		}
	);
}

test('phone retains the accessible operation description and the 44px secondary circle', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Start export');
	await expect(trigger(page)).toHaveAccessibleName(/Scribe.*Exporting/);
	await expect(primary(page).locator('.what')).toBeHidden();
	await expect(secondary(page)).toHaveCSS('width', '44px');
});

for (const mode of ['light', 'dark'] as const) {
	test('activity details pass axe in ' + mode, async ({ page }) => {
		await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none', mode });
		await click(page, 'Start render');
		await trigger(page).click();
		await expectNoAxeViolations(page, 'live-activity ' + mode);
	});
}

for (const host of ['claude-inline', 'chatgpt'] as const) {
	test('an expiring focused row returns focus to the summary in ' + host, async ({ page }) => {
		await page.clock.install();
		await openPart(page, 'live-activity', { host, motion: 'none' });
		await click(page, 'Start render');
		await click(page, 'Start export');
		await click(page, 'Confirm render');
		await trigger(page).click();
		await details(page).getByRole('button', { name: 'Open render' }).focus();
		await page.clock.runFor(4200);
		await expect(details(page).getByRole('button', { name: 'Open render' })).toHaveCount(0);
		await expect(primary(page)).toHaveAttribute('data-activity-id', 'export');
		await expect(trigger(page)).toBeFocused();
		if (host === 'chatgpt') {
			await expect(details(page)).toHaveCount(0);
			await trigger(page).click();
		}
		await expect(details(page).getByRole('button', { name: 'Open export' })).toBeVisible();
	});
}

test('a long floating list stays scrollable above the composer and Close remains reachable', async ({
	page
}) => {
	await page.setViewportSize({ width: 900, height: 620 });
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Fill activities');
	await trigger(page).click();
	const dialog = page.getByRole('dialog', { name: 'Running operations' });
	await expect(dialog).toBeVisible();
	const close = dialog.getByRole('button', { name: 'Close', exact: true });
	await expect(close).toBeInViewport();
	const last = details(page).getByRole('button', { name: 'Open worker 0' });
	await last.focus();
	await expect(last).toBeInViewport();
	await expect(close).toBeInViewport();
	const box = await dialog.boundingBox();
	expect(box!.y + box!.height).toBeLessThanOrEqual(620 - 80 + 1);
	await close.click();
	await expect(trigger(page)).toBeFocused();
});

test('the detailed meter snaps to a lower observation without overstating progress', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'system' });
	await click(page, 'Start render');
	await click(page, 'Progress 75');
	await trigger(page).click();
	const values = await page.evaluate(async () => {
		const button = [...document.querySelectorAll('button')].find(
			(el) => el.textContent?.trim() === 'Progress 24'
		)!;
		button.click();
		const frames: number[] = [];
		for (let i = 0; i < 5; i++) {
			await new Promise(requestAnimationFrame);
			const track = document.querySelector('[data-part="activity-details"] [role="progressbar"]')!;
			const fill = track.querySelector('.fill')!;
			frames.push((fill.getBoundingClientRect().width / (track as HTMLElement).clientWidth) * 100);
		}
		return frames;
	});
	expect(values.every((value) => Math.abs(value - 24) < 1)).toBeTruthy();
});

test('a replacement link does not inherit a refused link error', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Reject links');
	await trigger(page).click();
	await details(page).getByRole('button', { name: 'Open render' }).click();
	await expect(details(page)).toContainText('Link refused');
	await click(page, 'Replace render link');
	await expect(details(page).getByRole('button', { name: 'Open replacement' })).toBeVisible();
	await expect(details(page)).not.toContainText('Link refused');
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
});

test('review regression: detaching the focused activity portal returns focus to inline summary', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Start render');
	await trigger(page).focus();
	await trigger(page).press('Enter');
	const link = details(page).getByRole('button', { name: 'Open render' });
	await expect(link).toBeVisible();
	await link.focus();
	await expect(link).toBeFocused();
	await page.evaluate(() => {
		const portal = document.querySelector('[data-knead="portal"]')!;
		portal.remove();
	});
	await expect(page.locator('[data-knead="live-activity"]').first()).toHaveAttribute(
		'data-placement',
		'inline'
	);
	await expect(trigger(page)).toBeFocused();
	await expect(details(page)).toHaveCount(0);
	await trigger(page).press('Enter');
	await expect(link).toBeVisible();
});

test('review regression: removing a focused link retains the row and restores inline summary focus', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await trigger(page).click();
	const link = details(page).getByRole('button', { name: 'Open render' });
	await link.focus();
	await page
		.getByRole('button', { name: 'Remove render link' })
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect(link).toHaveCount(0);
	await expect(details(page)).toBeVisible();
	await expect(details(page).locator('[data-activity-id="render"]')).toBeVisible();
	await expect(trigger(page)).toBeFocused();
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
});

test('integration review: activity and Meter agree on invalid observations without duplicate unknown text', async ({
	page
}) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await trigger(page).click();
	const meter = details(page).getByRole('progressbar');
	await expect(meter).toHaveAttribute('aria-valuenow', '0');
	await click(page, 'Unknown progress');
	await expect(meter).toHaveAccessibleDescription('Progress unknown');
	await expect(details(page).locator('.knead-meter .description')).toHaveCount(0);
	for (const name of ['Count overrun', 'Negative progress', 'Percent overrun']) {
		await click(page, name);
		await expect(primary(page)).toContainText('Progress unknown');
		await expect(primary(page)).toContainText('In progress');
		await expect(primary(page)).not.toContainText('Awaiting confirmation');
		await expect(meter).not.toHaveAttribute('aria-valuenow');
		await expect(meter).toHaveAccessibleDescription('Progress unknown');
		await expect(primary(page)).toHaveAttribute('data-state', 'pending');
		await expect(announcement(page)).not.toContainText('100%');
	}
	await click(page, 'Count complete');
	await expect(primary(page)).toContainText('Awaiting confirmation');
	await expect(meter).toHaveAttribute('aria-valuenow', '100');
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
});

test('re-review: portal detachment never reclaims external SVG focus', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'chatgpt', motion: 'none' });
	await click(page, 'Start render');
	await trigger(page).focus();
	await trigger(page).press('Enter');
	await details(page).getByRole('button', { name: 'Open render' }).focus();
	await page.evaluate(() => {
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('tabindex', '0');
		svg.setAttribute('width', '16');
		svg.setAttribute('height', '16');
		svg.setAttribute('data-testid', 'external-svg-focus');
		document.body.append(svg);
		document.querySelector('[data-knead="portal"]')!.remove();
		svg.focus();
	});
	await expect(page.locator('[data-knead="live-activity"]').first()).toHaveAttribute(
		'data-placement',
		'inline'
	);
	await expect(page.getByTestId('external-svg-focus')).toBeFocused();
	await expect(details(page)).toHaveCount(0);
});

test('overlapping same-URL link requests ignore a late older refusal', async ({ page }) => {
	await page.goto('/consumer/live-activity?deferred-links=on&motion=none');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await click(page, 'Start render');
	await trigger(page).click();
	const link = details(page).getByRole('button', { name: 'Open render' });
	await link.click();
	await link.click();
	await expect(page.getByTestId('deferred-link-count')).toHaveText('2');
	await click(page, 'Resolve latest link');
	await click(page, 'Reject older link');
	await expect(details(page)).not.toContainText('Older refusal');
	// The most recent refusal must still be reported, without changing the operation.
	await link.click();
	await expect(page.getByTestId('deferred-link-count')).toHaveText('3');
	await click(page, 'Reject current link');
	await expect(details(page)).toContainText('Current refusal');
	await expect(primary(page)).toHaveAttribute('data-state', 'pending');
});

test('a corrected failure reason updates the same live region', async ({ page }) => {
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await click(page, 'Start render');
	await click(page, 'Fail render');
	await expect(announcement(page)).toContainText('Worker disconnected');
	await trigger(page).click();
	await click(page, 'Correct failure reason');
	await expect(announcement(page)).toContainText('Output checksum mismatch');
	await expect(announcement(page)).not.toContainText('Worker disconnected');
	await expect(announcement(page).locator('span')).toHaveCount(1);
	await expect(details(page)).toContainText('Output checksum mismatch');
	await expect(primary(page)).toHaveAttribute('data-state', 'failed');
});

test('last activity expiry provides a visible keyboard return point when no prior control is available', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await page
		.getByRole('button', { name: 'Start render' })
		.evaluate((el: HTMLButtonElement) => el.click());
	await trigger(page).focus();
	await expect(trigger(page)).toBeFocused();
	await page
		.getByRole('button', { name: 'Confirm render' })
		.evaluate((el: HTMLButtonElement) => el.click());
	await page.clock.runFor(4200);
	await expect(primary(page)).toHaveCount(0);
	const fallback = activity(page).getByText('No active operations', { exact: true });
	await expect(fallback).toBeFocused();
	await expect(fallback).toBeVisible();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'After activity' })).toBeFocused();
});

test('a new operation restores the summary from its focused idle return point', async ({
	page
}) => {
	await page.clock.install();
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	await page
		.getByRole('button', { name: 'Start render' })
		.evaluate((el: HTMLButtonElement) => el.click());
	await trigger(page).focus();
	await page
		.getByRole('button', { name: 'Confirm render' })
		.evaluate((el: HTMLButtonElement) => el.click());
	await page.clock.runFor(4200);
	await expect(activity(page).getByText('No active operations', { exact: true })).toBeFocused();
	await page
		.getByRole('button', { name: 'Start export' })
		.evaluate((el: HTMLButtonElement) => el.click());
	await expect(trigger(page)).toBeFocused();
	await expect(primary(page)).toHaveAttribute('data-activity-id', 'export');
});

test('expiry preserves a host-directed focus handoff from the prior control', async ({ page }) => {
	await page.clock.install();
	await openPart(page, 'live-activity', { host: 'claude-inline', motion: 'none' });
	const previous = page.getByRole('button', { name: 'Start render', exact: true });
	const destination = page.getByRole('button', { name: 'After activity', exact: true });
	await previous.focus();
	await previous.press('Enter');
	await trigger(page).focus();
	await expect(trigger(page)).toBeFocused();
	await previous.evaluate((element) => {
		element.addEventListener(
			'focus',
			() => {
				const target = [...document.querySelectorAll('button')].find(
					(button) => button.textContent?.trim() === 'After activity'
				);
				target?.focus();
			},
			{ once: true }
		);
	});
	await page
		.getByRole('button', { name: 'Confirm render' })
		.evaluate((element: HTMLButtonElement) => element.click());
	await page.clock.runFor(4200);
	await expect(primary(page)).toHaveCount(0);
	await expect(destination).toBeFocused();
});
