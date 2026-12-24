import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness.ts';

const fixture = (page: Page) => page.getByRole('region', { name: 'Creative operation' });
const progress = (page: Page) => fixture(page).getByRole('progressbar');
const meter = (page: Page) => fixture(page).locator('[data-knead="meter"]');
const receipt = (page: Page) => fixture(page).getByRole('group', { name: 'Operation result' });
const steps = (page: Page) => fixture(page).getByRole('list', { name: 'Observed workflow stages' });
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('unknown and invalid range do not report zero; observed zero is distinct', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await expect(page.getByTestId('same-parts')).toHaveText('Same parts: true');
	await expect(progress(page)).toHaveAccessibleName('Observed execution stages');
	await expect(progress(page)).not.toHaveAttribute('aria-valuenow');
	await expect(progress(page)).toHaveAccessibleDescription(
		'Awaiting confirmation Native steps, not whole-run confirmation'
	);
	await expect(meter(page).locator('.readout')).toHaveText('Awaiting confirmation');
	for (const label of ['Invalid value', 'Invalid range', 'Negative progress', 'Beyond maximum']) {
		await click(page, label);
		await expect(progress(page)).not.toHaveAttribute('aria-valuenow');
		await expect(meter(page).locator('.readout')).toHaveText('Progress unknown');
	}
	await click(page, 'Zero stages');
	await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '0%');
});

test('almost complete never rounds to 100; complete stage counter and checks never verify the receipt', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await click(page, 'Almost complete');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '99%');
	await click(page, 'All stages');
	await expect(progress(page)).toHaveAttribute('aria-valuenow', '4');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '4 / 4 stages');
	await expect(steps(page).locator('[data-state="done"]')).toHaveCount(3);
	await expect(receipt(page)).toHaveAttribute('data-verified', 'false');
	await expect(receipt(page).getByRole('status')).toContainText('Awaiting result');
	await click(page, 'Accepted outcome');
	await expect(receipt(page)).toHaveAttribute('data-verified', 'false');
	await expect(receipt(page).getByRole('status')).toContainText('Accepted · unverified');
});

test('shared pending, confirmed and failed snapshots preserve evidence gate and exactly one status', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'operation-evidence', { motion: 'system' });
	await click(page, 'Pending outcome');
	await expect(receipt(page)).toHaveAttribute('data-source-outcome', 'pending');
	await expect(receipt(page)).toHaveAttribute('data-verified', 'false');
	await expect(receipt(page)).not.toContainText('Old evidence');
	await click(page, 'Unverified confirmation');
	await expect(receipt(page)).toHaveAttribute('data-source-outcome', 'confirmed');
	await expect(receipt(page)).toHaveAttribute('data-outcome', 'unknown');
	await expect(receipt(page)).toContainText('Verification evidence is missing');
	await expect(receipt(page).locator('[data-tone="success"]')).toHaveCount(0);
	await click(page, 'Verified confirmation');
	await expect(receipt(page)).toHaveAttribute('data-verified', 'true');
	await expect(receipt(page).getByRole('status')).toContainText('Verified');
	await expect(receipt(page)).toContainText('Artifact digest checked');
	await click(page, 'Failed outcome');
	await expect(receipt(page)).toHaveAttribute('data-verified', 'false');
	await expect(receipt(page).getByRole('status')).toHaveCount(1);
	await expect(receipt(page)).toContainText('Worker disconnected');
	await expect(receipt(page)).not.toContainText('Old evidence');
	expect(errors).toEqual([]);
});

test('held, failed and cancelled steps and receipts have distinct words, no current or check on terminal step', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	for (const [state, stepAction, receiptAction] of [
		['held', 'Hold step', 'Held outcome'],
		['failed', 'Fail step', 'Failed outcome'],
		['cancelled', 'Cancel step', 'Cancelled outcome']
	]) {
		await click(page, stepAction);
		await click(page, receiptAction);
		const row = steps(page).locator('[data-state="' + state + '"]');
		await expect(row).toContainText(state[0].toUpperCase() + state.slice(1));
		await expect(row).toContainText('Review has not been approved.');
		await expect(row).not.toHaveAttribute('aria-current');
		await expect(row.locator('.number')).not.toHaveText('✓');
		await expect(receipt(page)).toHaveAttribute('data-outcome', state);
		await expect(receipt(page)).toHaveAttribute('data-verified', 'false');
	}
});

test('legacy receipt vocabulary and verification evidence still work', async ({ page }) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	const legacy = page.getByRole('region', { name: 'Legacy receipts' });
	for (const state of ['pending', 'accepted', 'verified', 'unknown', 'needs_review', 'rejected']) {
		const row = legacy.locator('[data-source-outcome="' + state + '"]').first();
		await expect(row).toHaveAttribute('data-outcome', state);
		await expect(row).toHaveAttribute('data-verified', state === 'verified' ? 'true' : 'false');
	}
	await expect(legacy.locator('[data-source-outcome="verified"]').last()).toHaveAttribute(
		'data-outcome',
		'unknown'
	);
});

test('caller-owned notice action respects disabled, emits only intent and leaves operation unchanged', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	const notice = fixture(page).getByRole('complementary', { name: 'Review required' });
	const action = notice.getByRole('button', { name: 'Inspect evidence' });
	await expect(action).toBeDisabled();
	await action.click({ force: true });
	await expect(page.getByTestId('intent-count')).toHaveText('Intents: 0');
	await click(page, 'Toggle action disabled');
	await action.focus();
	await action.press('Enter');
	await expect(page.getByTestId('intent-count')).toHaveText('Intents: 1');
	await expect(receipt(page)).toHaveAttribute('data-outcome', 'pending');
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test('measured progress regresses immediately under ' + motion, async ({ page }) => {
		await openPart(page, 'operation-evidence', { motion });
		await click(page, 'Three stages');
		const frames = await page.evaluate(async () => {
			[...document.querySelectorAll('button')]
				.find((el) => el.textContent?.trim() === 'One stage')!
				.click();
			const samples: number[] = [];
			for (let i = 0; i < 5; i++) {
				await new Promise(requestAnimationFrame);
				const track = document.querySelector<HTMLElement>(
					'[data-knead="meter"] [role="progressbar"]'
				)!;
				samples.push(
					(track.querySelector('.fill')!.getBoundingClientRect().width / track.clientWidth) * 100
				);
			}
			return samples;
		});
		expect(frames.every((value) => Math.abs(value - 25) < 1)).toBeTruthy();
		await click(page, 'Unknown');
		if (motion !== 'system')
			await expect(meter(page).locator('.fill')).toHaveCSS('animation-name', 'none');
	});
}
for (const mode of ['light', 'dark'] as const) {
	test(
		'narrow creative evidence, long failure and controls pass axe in ' + mode,
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 900 });
			await openPart(page, 'operation-evidence', { motion: 'none', mode });
			await click(page, 'Long failure');
			await click(page, 'Hold step');
			await expect(receipt(page)).toContainText('VeryLongReason');
			await expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
				.toBe(true);
			await expectNoAxeViolations(page, mode);
		}
	);
}
test('forced colors retain named failure and hold without relying on color', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await click(page, 'Fail step');
	await click(page, 'Failed outcome');
	await expect(steps(page).locator('[data-state="failed"]')).toContainText('Failed');
	await expect(receipt(page).getByRole('status')).toContainText('Failed');
	await expect(receipt(page)).toContainText('Worker disconnected');
});

test('default percentages retain nearest rounding without rounding incomplete work to 100', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await click(page, 'Twenty nine percent');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '29%');
	await click(page, 'Two thirds');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '67%');
	await click(page, 'Almost complete');
	await expect(progress(page)).toHaveAttribute('aria-valuetext', '99%');
});

test('hidden meter label still exposes long unknown-progress words at phone width', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 900 });
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await click(page, 'Hidden label unknown');
	await expect(progress(page)).toHaveAccessibleName('Observed execution stages');
	await expect(progress(page)).not.toHaveAttribute('aria-valuenow');
	await expect(progress(page)).toHaveAccessibleDescription(/AwaitingConfirmation/);
	await expect(meter(page).locator('.readout')).toBeVisible();
	await expect(meter(page).locator('.fill')).toHaveCSS('animation-name', 'none');
	await expect
		.poll(() => meter(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
		.toBe(true);
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
		.toBe(true);
});

test('typed confirmation cannot borrow old legacy evidence and changing failure is in the existing live region', async ({
	page
}) => {
	await openPart(page, 'operation-evidence', { motion: 'none' });
	await click(page, 'Stale evidence');
	await expect(receipt(page)).toHaveAttribute('data-source-outcome', 'confirmed');
	await expect(receipt(page)).toHaveAttribute('data-outcome', 'unknown');
	await expect(receipt(page)).not.toContainText('Previous operation digest');
	await click(page, 'Verified confirmation');
	await expect(receipt(page)).toHaveAttribute('data-verified', 'true');
	await expect(receipt(page)).toContainText('Artifact digest checked');
	await click(page, 'Failed outcome');
	const live = receipt(page).getByRole('status');
	await expect(live).toHaveText(/Failed.*Worker disconnected/);
	await click(page, 'Change failure reason');
	await expect(receipt(page).getByRole('status')).toHaveCount(1);
	await expect(live).toHaveText(/Failed.*Changed failure reason/);
	await expect(receipt(page)).not.toContainText('Artifact digest checked');
});
