import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('built package preserves media identity, selection and detailed navigation', async ({
	page
}) => {
	await page.goto('/consumer/media');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	const media = page.locator('[data-example="media-primary"]');
	await expect(media.locator('[data-knead="media-identity"]')).toHaveAttribute(
		'data-current',
		'true'
	);
	await expect(media.locator('[data-knead="media-artwork"]')).toHaveAttribute(
		'data-has-artwork',
		'false'
	);
	await media.getByRole('button', { name: 'Select', exact: true }).click();
	await expect(media.locator('[data-knead="media-identity"]')).toHaveAttribute(
		'data-selected',
		'true'
	);
	await expect(media.getByText('Selected', { exact: true })).toBeVisible();
	await media.getByRole('button', { name: 'A small light on the landing' }).focus();
	await page.keyboard.press('Enter');
	await expect(media.getByRole('status')).toContainText('playback did not start');
	await expect(media.locator('[data-knead="media-identity"]')).toHaveAttribute(
		'data-selected',
		'true'
	);
});

test('uncertain, accepted and verified receipt states need separate evidence', async ({ page }) => {
	await page.goto('/consumer/media');
	const receipt = page.locator('[data-knead="result-receipt"]');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(receipt).toHaveAttribute('data-outcome', 'unknown');
	await expect(receipt).toContainText(
		'Inspect the existing operation before attempting another change'
	);
	await page.getByRole('button', { name: 'Simulate accepted' }).click();
	await expect(receipt).toHaveAttribute('data-outcome', 'accepted');
	await expect(receipt).toContainText('Accepted · unverified');
	await page.getByRole('button', { name: 'Unverified claim' }).click();
	await expect(receipt).toHaveAttribute('data-source-outcome', 'verified');
	await expect(receipt).toHaveAttribute('data-outcome', 'unknown');
	await expect(receipt).toContainText('Verification evidence is missing');
	await page.getByRole('button', { name: 'Simulate readback' }).click();
	await expect(receipt).toHaveAttribute('data-outcome', 'verified');
	await expect(receipt).toContainText(
		'Fixture readback confirms three exact recording references in order.'
	);
	await page.getByRole('button', { name: 'Reset fictional states' }).click();
	await expect(receipt).toHaveAttribute('data-outcome', 'unknown');
});

test('empty/permission states are distinct, missing art falls back, long titles remain available', async ({
	page
}) => {
	await page.goto('/consumer/media');
	const empty = page.locator('[data-knead="empty-state"]');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await expect(empty).toHaveAttribute('data-kind', 'unavailable');
	await page.getByRole('button', { name: 'Switch missing state' }).click();
	await expect(empty).toHaveAttribute('data-kind', 'permission');
	await expect(empty).toContainText('Do not reuse credentials from another backend.');
	await page.getByRole('button', { name: 'Toggle long title' }).click();
	await expect(page.locator('[data-example="media-long"]')).toContainText('رسالة');
	await page.getByRole('button', { name: 'Toggle missing image' }).click();
	await expect(
		page.locator('[data-example="artwork-fallback"] [data-knead="media-artwork"]')
	).toHaveAttribute('data-has-artwork', 'false');
});

test('media and receipt package components reflow at 320/390 widths and 200% text', async ({
	page
}) => {
	await page.goto('/consumer/media');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const width of [320, 390, 768, 1240]) {
		await page.setViewportSize({ width, height: 850 });
		await expect(page.getByRole('heading', { name: 'Never guess the result' })).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true
		);
		expect((await new AxeBuilder({ page }).include('.layout').analyze()).violations).toEqual([]);
	}
	await page.setViewportSize({ width: 320, height: 850 });
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	await page.getByRole('button', { name: 'Toggle long title' }).click();
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeVisible();
});
