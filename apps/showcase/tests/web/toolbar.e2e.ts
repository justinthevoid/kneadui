import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, watchErrors } from './part-harness';
import { origin, serveBuilt } from '../serve';

const groupOf = (page: Page) => page.getByRole('group', { name: 'Preview commands' });

async function openToolbar(page: Page, dir = 'ltr') {
	await page.goto(`/consumer/toolbar?dir=${dir}`);
	await expect(page.locator('main')).toHaveAttribute('data-ready', 'true');
}

test('native Tab order skips the disabled action and follows an in-place update', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openToolbar(page);
	await expect(page.getByTestId('exports')).toHaveText('Same export: true');
	await expect(page.getByRole('toolbar')).toHaveCount(0);
	const group = groupOf(page);
	const fit = group.getByRole('button', { name: 'Fit preview' });
	const reset = group.getByRole('button', { name: 'Reset preview' });
	const compare = group.getByRole('button', { name: 'Compare versions' });
	const lastAction = page.getByRole('status');

	await expect(reset).toBeDisabled();
	await expect(reset).toHaveAccessibleDescription('Fit the preview before resetting.');
	await reset.evaluate((button: HTMLButtonElement) => button.click());
	await expect(lastAction).toHaveText('None');

	await page.getByRole('button', { name: 'Before actions' }).focus();
	await page.keyboard.press('Tab');
	await expect(fit).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(fit).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(compare).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(fit).toBeFocused();

	const originalReset = await reset.elementHandle();
	await page.keyboard.press('Enter');
	await expect(lastAction).toHaveText('fit');
	await expect(fit).toBeFocused();
	await expect(reset).toBeEnabled();
	expect(await reset.evaluate((button, original) => button === original, originalReset)).toBe(true);
	await page.keyboard.press('Tab');
	await expect(reset).toBeFocused();
	await page.keyboard.press('Space');
	await expect(lastAction).toHaveText('reset');
	expect(errors).toEqual([]);
});

for (const dir of ['ltr', 'rtl']) {
	test(`wraps in ${dir} while keeping focus and Tab order`, async ({ page }) => {
		await page.setViewportSize({ width: 1000, height: 720 });
		await openToolbar(page, dir);
		const group = groupOf(page);
		const fit = group.getByRole('button', { name: 'Fit preview' });
		const reset = group.getByRole('button', { name: 'Reset preview' });
		const compare = group.getByRole('button', { name: 'Compare versions' });
		const exportButton = group.getByRole('button', { name: /Export original/ });
		await expect
			.poll(async () => {
				const first = (await fit.boundingBox())!;
				const second = (await reset.boundingBox())!;
				return dir === 'rtl' ? first.x > second.x : first.x < second.x;
			})
			.toBe(true);

		const rowOffset = async () => (await compare.boundingBox())!.y - (await fit.boundingBox())!.y;
		await expect.poll(rowOffset).toBeLessThan(8);
		await fit.focus();
		await page.keyboard.press('Tab');
		await expect(compare).toBeFocused();
		await page.setViewportSize({ width: 240, height: 720 });
		await expect.poll(rowOffset).toBeGreaterThan(8);
		await expect(compare).toBeFocused();
		await expect(compare).toHaveCSS('outline-style', 'solid');
		expect(await group.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
			await group.evaluate((element) => element.clientWidth)
		);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(240);
		await page.keyboard.press('Tab');
		await expect(exportButton).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(page.getByRole('button', { name: 'After actions' })).toBeFocused();
		await expectNoAxeViolations(page, `narrow ${dir} action group`);
	});
}

test.describe('touch input', () => {
	test.use({ hasTouch: true, viewport: { width: 320, height: 720 } });

	test('taps a wrapped action and leaves the disabled action inactive', async ({ page }) => {
		await openToolbar(page);
		const group = groupOf(page);
		const reset = group.getByRole('button', { name: 'Reset preview' });
		const box = (await reset.boundingBox())!;
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
		await expect(page.getByRole('status')).toHaveText('None');
		await group.getByRole('button', { name: /Export original/ }).tap();
		await expect(page.getByRole('status')).toHaveText('export');
	});
});

test('gallery composes source-derived inspection actions and mask toggles', async ({
	context,
	page
}) => {
	const { outside } = await serveBuilt(context);
	const errors = watchErrors(page);
	await page.goto(`${origin}/harness/index.html?host=chatgpt`);
	const frame = page.frameLocator('#frame');
	await frame.locator('li[data-part="toolbar"] button.open').click();
	const detail = frame.getByRole('dialog', { name: 'Toolbar', exact: true });
	const inspection = detail.getByRole('group', { name: 'Preview inspection' });
	await expect(inspection.getByRole('button', { name: 'Fit', exact: true })).toBeVisible();
	await expect(inspection.getByRole('button', { name: '100%', exact: true })).toBeVisible();
	await expect(inspection.getByRole('button', { name: 'Zoom in' })).toHaveAccessibleDescription(
		'Magnify the preview.'
	);
	const mask = detail.getByRole('group', { name: 'Mask tools' });
	const brush = mask.getByRole('button', { name: 'Brush', pressed: true });
	await brush.focus();
	await page.keyboard.press('Tab');
	const erase = mask.getByRole('button', { name: 'Erase' });
	await expect(erase).toBeFocused();
	await page.keyboard.press('Space');
	await expect(erase).toHaveAttribute('aria-pressed', 'true');
	await expect(mask.getByRole('button', { name: 'Brush' })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	expect(outside).toEqual([]);
	expect(errors).toEqual([]);
});

test.describe('server rendering', () => {
	test.use({ javaScriptEnabled: false });

	test('renders the accessible group and disabled control before hydration', async ({ page }) => {
		await page.goto('/consumer/toolbar?dir=rtl');
		await expect(page.locator('main')).toHaveAttribute('dir', 'rtl');
		const group = groupOf(page);
		await expect(group.getByRole('button')).toHaveCount(4);
		await expect(group.getByRole('button', { name: 'Reset preview' })).toBeDisabled();
	});
});
