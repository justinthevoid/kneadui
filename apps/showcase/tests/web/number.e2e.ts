import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness.ts';

const number = (page: Page) =>
	page.getByRole('region', { name: 'Outcome fixture' }).locator('[data-knead="number"]');
const status = (page: Page) => number(page).getByRole('status');
const value = (page: Page) => number(page).locator('[data-part="value"]');
const caption = (page: Page) => number(page).locator('[data-part="outcome"]');

// NumberFlow 0.6 sets ElementInternals.ariaLabel, not a DOM aria-label attribute.
// Inspect the engine's own formatted target rather than the outer status (which could
// be correct while the visible number receives a wrong value).
async function expectRenderedValue(page: Page, expected: string) {
	await expect
		.poll(() =>
			value(page)
				.locator('number-flow-svelte')
				.evaluate(
					(element) =>
						(element as HTMLElement & { _internals?: ElementInternals })._internals?.ariaLabel
				)
		)
		.toBe(expected);
}

/** NumberFlow uses a shadow tree; measure the actual running animations after the state update. */
async function change(page: Page, button: string) {
	return number(page).evaluate(async (root, name) => {
		const target = [...document.querySelectorAll('button')].find(
			(item) => item.textContent?.trim() === name
		)!;
		target.click();
		let most = 0;
		for (let i = 0; i < 5; i++) {
			await new Promise(requestAnimationFrame);
			const flow = root.querySelector('number-flow-svelte');
			most = Math.max(
				most,
				(flow?.shadowRoot?.getAnimations() ?? []).filter((a) => a.playState === 'running').length
			);
		}
		return most;
	}, button);
}

test('pending and failed snapshots retain the actual observation, never roll a proposal', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'number', { host: 'chatgpt' });
	await expect(page.getByTestId('same-number')).toHaveText('Same Number: true');
	await expect(value(page).locator('number-flow-svelte')).toBeAttached();
	await expect(status(page)).toHaveText('Images rendered. 1,200.0');
	expect(await change(page, 'Request 1450')).toBe(0);
	await expect(status(page)).toHaveText(
		'Images rendered. Last confirmed: 1,200.0. Pending: 1,450.5'
	);
	await expect(caption(page)).toHaveText('Pending: 1,450.5');
	await expectRenderedValue(page, '1,200.0');
	expect(await change(page, 'Fail request')).toBe(0);
	await expect(caption(page)).toHaveText('Failed: Connection lost');
	await expectRenderedValue(page, '1,200.0');
	await expect(status(page)).toHaveText(
		'Images rendered. Last confirmed: 1,200.0. Failed: Connection lost'
	);
	expect(errors).toEqual([]);
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(`confirmation under ${motion} uses only allowed motion`, async ({ page }) => {
		await openPart(page, 'number', { host: 'chatgpt', motion });
		await expect(value(page).locator('number-flow-svelte')).toBeAttached();
		expect(await change(page, 'Request 1450')).toBe(0);
		const running = await change(page, 'Confirm 1450');
		if (motion === 'system') expect(running).toBeGreaterThan(0);
		else expect(running).toBe(0);
		await expect(status(page)).toHaveText('Images rendered. 1,450.5');
		await expect(caption(page)).toHaveCount(0);
		await expectRenderedValue(page, '1,450.5');
		expect(await change(page, 'Request 2000')).toBe(0);
		expect(await change(page, 'Fail second request')).toBe(0);
		await expectRenderedValue(page, '1,450.5');
		await expect(status(page)).toHaveText(
			'Images rendered. Last confirmed: 1,450.5. Failed: Rejected by adapter'
		);
	});
}

test('system reduced motion disables rolling even without an explicit restriction', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await openPart(page, 'number', { host: 'chatgpt' });
	await expect(value(page).locator('number-flow-svelte')).toBeAttached();
	expect(await change(page, 'Confirm 1450')).toBe(0);
	await expect(status(page)).toHaveText('Images rendered. 1,450.5');
});

test('unknown, zero and nonfinite values remain distinct; independent instances do not leak', async ({
	page
}) => {
	await openPart(page, 'number', { host: 'chatgpt' });
	await page.getByRole('button', { name: 'Unknown', exact: true }).click();
	await expect(status(page)).toHaveText('Images rendered. No confirmed value. Pending');
	await expect(value(page).locator('[data-part="unknown"]')).toHaveText('—');
	await expect(value(page).locator('number-flow-svelte')).toHaveCount(0);
	await page.getByRole('button', { name: 'Confirm zero' }).click();
	await expect(status(page)).toHaveText('Images rendered. 0.0');
	await page.getByRole('button', { name: 'Invalid observation' }).click();
	await expect(status(page)).toHaveText('Images rendered. No confirmed value');
	await expect(value(page).locator('[data-part="unknown"]')).toHaveText('—');
	const independent = page.getByRole('region', { name: 'Independent initial states' });
	await expect(independent.getByRole('status').first()).toHaveText(
		'Independent pending. Last confirmed: 0. Pending: 5'
	);
	await expect(independent.getByRole('status').last()).toHaveText(
		'Independent failure. No confirmed value. Failed: Not observed'
	);
});

test('host locale changes format the confirmed and pending values consistently', async ({
	page
}) => {
	await openPart(page, 'number', { host: 'chatgpt', motion: 'none' });
	await page.getByRole('button', { name: 'Request 1450' }).click();
	await page.getByRole('button', { name: 'German locale' }).click();
	await expect(status(page)).toHaveText(
		'Images rendered. Last confirmed: 1.200,0. Pending: 1.450,5'
	);
	await expect(caption(page)).toHaveText('Pending: 1.450,5');
	await expectRenderedValue(page, '1.200,0');
});

for (const host of ['chatgpt', 'claude-inline', 'claude-fullscreen', 'codex', 'plain-web']) {
	test(`${host} exposes one status and no visual digit announcements, in both themes`, async ({
		page
	}) => {
		for (const mode of ['light', 'dark'] as const) {
			await openPart(page, 'number', { host, mode, motion: 'none' });
			await page.getByRole('button', { name: 'Request 1450' }).click();
			await expect(status(page)).toHaveAttribute('aria-atomic', 'true');
			await expect(number(page).getByRole('status')).toHaveCount(1);
			const snapshot = await number(page).ariaSnapshot();
			expect(snapshot).toContain('status:');
			const expectedPrevious = host === 'codex' ? '1.200,0' : '1,200.0';
			const expectedProposal = host === 'codex' ? '1.450,5' : '1,450.5';
			expect(snapshot.split(expectedProposal)).toHaveLength(2);
			expect(snapshot.split(expectedPrevious)).toHaveLength(2);
			await expectRenderedValue(page, expectedPrevious);
			await expectNoAxeViolations(page, host + ' ' + mode);
		}
	});
}

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('SSR renders readable current, pending and failed values', async ({ page }) => {
		await page.goto('/consumer/number?host=chatgpt&locale=de-DE');
		await expect(status(page)).toHaveText('Images rendered. 1.200,0');
		await expect(value(page)).toHaveText('1.200,0');
		await expect(page.getByText('Pending: 5', { exact: true })).toBeVisible();
		await expect(page.getByText('Failed: Not observed', { exact: true })).toBeVisible();
	});
});

test('non-Latin digits and scientific notation stay still and preserve the host formatting', async ({
	page
}) => {
	const errors = watchErrors(page);
	for (const fixture of [
		{ locale: 'ar-EG', notation: 'standard' as const },
		{ locale: 'en-US', notation: 'scientific' as const }
	]) {
		await page.goto(
			'/consumer/number?host=chatgpt&locale=' + fixture.locale + '&notation=' + fixture.notation
		);
		await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
		const format = new Intl.NumberFormat(fixture.locale, {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1,
			notation: fixture.notation
		});
		await expect(value(page)).toHaveText(format.format(1200));
		await expect(value(page).locator('number-flow-svelte')).toHaveCount(0);
		expect(await change(page, 'Request 1450')).toBe(0);
		await expect(caption(page)).toHaveText('Pending: ' + format.format(1450.5));
		await expect(value(page)).toHaveText(format.format(1200));
		expect(await change(page, 'Confirm 1450')).toBe(0);
		await expect(value(page)).toHaveText(format.format(1450.5));
		await expect(status(page)).toHaveText('Images rendered. ' + format.format(1450.5));
	}
	expect(errors).toEqual([]);
});

test('a pending snapshot interrupts a confirmed roll at the actual confirmed target', async ({
	page
}) => {
	await openPart(page, 'number', { host: 'chatgpt' });
	await expect(value(page).locator('number-flow-svelte')).toBeAttached();
	expect(await change(page, 'Confirm 1450')).toBeGreaterThan(0);
	expect(await change(page, 'Request 2000')).toBe(0);
	await expectRenderedValue(page, '1,450.5');
	await expect(status(page)).toHaveText(
		'Images rendered. Last confirmed: 1,450.5. Pending: 2,000.0'
	);
});

test('turning motion off settles an active confirmed roll immediately', async ({ page }) => {
	await openPart(page, 'number', { host: 'chatgpt' });
	await expect(value(page).locator('number-flow-svelte')).toBeAttached();
	expect(await change(page, 'Confirm 1450')).toBeGreaterThan(0);
	expect(await change(page, 'Disable motion')).toBe(0);
	await expectRenderedValue(page, '1,450.5');
	await expect(status(page)).toHaveText('Images rendered. 1,450.5');
});

test('inherited Intl options agree with the NumberFlow value and atomic status', async ({
	page
}) => {
	await page.goto('/consumer/number?host=chatgpt&format=inherited-percent');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expectRenderedValue(page, '50%');
	await expect(status(page)).toHaveText('Images rendered. 50%');
});

test('a long confirmed value wraps rather than overflowing a narrow tile', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/consumer/number?host=chatgpt&size=xl');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.getByRole('button', { name: 'Confirm long' }).click();
	const formatted = new Intl.NumberFormat('en-US', {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1
	}).format(1e20);
	await expect(value(page)).toHaveText(formatted);
	await expect(value(page).locator('number-flow-svelte')).toHaveCount(0);
	await expect(status(page)).toHaveText('Images rendered. ' + formatted);
	await expect
		.poll(() => value(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
		.toBe(true);
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
		.toBe(true);
	await page.getByRole('button', { name: 'Confirm zero' }).click();
	await expectRenderedValue(page, '0.0');
});
