import { expect, test } from '@playwright/test';
import { proofFacts } from '../../web/demo/metadata-facts.ts';
import { expectNoAxeViolations, openPart } from './part-harness.ts';

test('server renders source-shaped facts in label/value order with literal text', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto('/consumer/metadata-list');
		await expect(page.locator('main')).toHaveAttribute('data-same-export', 'true');
		const model = page.getByRole('region', { name: 'ModelInfo' });
		await expect(model.locator('dl > div > :is(dt, dd)')).toHaveText([
			'Model',
			'fixture/model-v1',
			'Description',
			'Empty'
		]);
		const observation = page.getByRole('region', { name: 'Scribe observation' });
		await expect(observation.locator('dt')).toHaveText([
			'Input dimensions',
			'Original dimensions',
			'Original subject'
		]);
		await expect(observation.locator('dd')).toHaveText([
			'160 × 100 px',
			'320 × 200 px',
			'Blue vase Original observation'
		]);
		const proof = page.getByRole('region', { name: 'Proof readouts' });
		await expect(proof.locator('dd')).toHaveText(['0 Copy seed', '0 ms', 'Unknown']);
		await expect(page.locator('img')).toHaveCount(0);
		await expect(page.getByRole('region', { name: 'Long facts' }).locator('dd')).toContainText(
			'<img'
		);
	} finally {
		await context.close();
	}
});

test('copy intent preserves exact row and visible focus through refusal', async ({ page }) => {
	await openPart(page, 'metadata-list');
	const copy = page.getByRole('button', { name: 'Copy seed' });
	await expect(page.getByTestId('intent-payload')).toHaveCount(0);
	await page.keyboard.press('Tab');
	await expect(copy).toBeFocused();
	await expect(copy).toHaveCSS('outline-style', 'solid');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('intent-payload')).toHaveText(JSON.stringify(proofFacts[0]));
	await expect(page.getByText('Clipboard unavailable.', { exact: false })).toBeVisible();
	await expect(copy).toBeFocused();
	// On the list, where the rule is: Firefox reports auto for what is inside it.
	const selects = await copy.locator('xpath=ancestor::dl').evaluate((element) => {
		const style = getComputedStyle(element);
		return [style.userSelect, style.webkitUserSelect];
	});
	expect(selects).toContain('text');
	await page.getByRole('button', { name: 'Reverse facts' }).click();
	const terms = page.getByRole('region', { name: 'Proof readouts' }).locator('dt');
	await expect(terms).toHaveText(['Throughput', 'Elapsed', 'Seed']);
});

test('reflows long facts at narrow widths with light, dark and forced colors', async ({ page }) => {
	for (const mode of ['light', 'dark'] as const) {
		await openPart(page, 'metadata-list', { mode });
		await expectNoAxeViolations(page, mode);
	}
	await page.setViewportSize({ width: 640, height: 800 });
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await page.locator('main').evaluate((el) => (el.style.zoom = '2'));
	const long = page.getByRole('region', { name: 'Long facts' });
	expect(await long.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(320);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(640);
	await expect(long.locator('dt')).toBeVisible();
	await expect(long.locator('dd')).toBeVisible();
	await expectNoAxeViolations(page, 'forced colors at 2× CSS zoom');
});
