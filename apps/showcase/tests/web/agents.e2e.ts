import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('packaged task components preserve preparation, uncertain outcomes and keyboard actions', async ({
	page
}) => {
	await page.goto('/consumer/agents');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page
		.getByLabel('Task brief', { exact: true })
		.fill('Write a concrete collection introduction.');
	await page.getByRole('button', { name: 'Prepare draft', exact: true }).click();
	await expect(page.locator('[data-knead=status]')).toHaveText('Ready to send');
	await expect(
		page.getByText('Write a concrete collection introduction.', { exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Send fixture task', exact: true }).focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('[data-knead=status]')).toHaveText('Working');
	await page.getByText('Simulate adapter observations', { exact: true }).click();
	await page.getByRole('button', { name: 'Lose connection', exact: true }).click();
	await expect(page.locator('[data-knead=status]')).toHaveText('Outcome unknown');
	await expect(page.getByText('Check the original task', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Confirm completed', exact: true }).click();
	await expect(page.locator('[data-knead=status]')).toHaveText('Ready for review');
	await page.getByRole('button', { name: 'Write revision brief', exact: true }).click();
	await expect(page.getByLabel('Task brief', { exact: true })).toHaveValue(
		'Make the introduction more concrete and less promotional.'
	);
});

test('packaged task composition reflows in both themes with reduced motion', async ({
	page
}, info) => {
	await page.goto('/consumer/agents');
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const dark of [false, true]) {
		if (dark) await page.getByRole('button', { name: 'Toggle color mode', exact: true }).click();
		for (const width of [375, 768, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
				true
			);
			await expect(page.getByLabel('Task brief', { exact: true })).toBeVisible();
			expect((await new AxeBuilder({ page }).include('.example').analyze()).violations).toEqual([]);
			if (width === 375 || width === 1440)
				await page.screenshot({
					path: info.outputPath(`agents-${dark ? 'dark' : 'light'}-${width}.png`),
					fullPage: true
				});
		}
	}
});
