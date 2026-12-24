import { test, expect } from '@playwright/test';
import { openPart, watchErrors } from './part-harness';

test('media reuse keeps selection owner-controlled through filter and reorder; 128 keyed previews stay contained', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'workbench-reuse');
	const sheet = page.getByRole('region', { name: 'Contact sheet' });
	const selected = sheet.getByTestId('selected');
	await expect(selected).toHaveText('Selected: asset-0');
	await sheet.getByRole('button', { name: 'Inspect Portrait' }).click();
	await expect(selected).toHaveText('Selected: asset-0 · Requested: asset-1');
	await sheet.getByRole('button', { name: 'Refuse selection' }).click();
	await expect(selected).toHaveText('Selected: asset-0');
	await sheet.getByRole('button', { name: 'Inspect Portrait' }).click();
	await sheet.getByRole('button', { name: 'Confirm selection' }).click();
	await expect(selected).toHaveText('Selected: asset-1');
	await sheet.getByRole('searchbox', { name: 'Filter assets' }).fill('Landscape');
	await expect(sheet.locator('[data-asset]')).toHaveCount(1);
	await expect(selected).toHaveText('Selected: asset-1');
	await sheet.getByRole('searchbox', { name: 'Filter assets' }).fill('');
	await expect(sheet.getByRole('button', { name: 'Inspect Portrait' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	const old = await sheet.locator('[data-asset="asset-1"]').elementHandle();
	await sheet.getByRole('button', { name: 'Reverse visible order' }).click();
	expect(
		await sheet.locator('[data-asset="asset-1"]').evaluate((node, first) => node === first, old)
	).toBe(true);
	await expect(sheet.getByText('Loading', { exact: true })).toBeVisible();
	await expect(sheet.getByText('Preview unavailable')).toBeVisible();
	await expect(sheet.getByText('Preview missing')).toBeVisible();
	await page.setViewportSize({ width: 390, height: 844 });
	await sheet.getByRole('button', { name: 'Show 128 assets' }).click();
	await expect(sheet.locator('[data-asset]')).toHaveCount(128);
	const budget = await sheet
		.getByRole('region', { name: 'Asset previews' })
		.evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight }));
	expect(budget.height).toBeLessThanOrEqual(360);
	expect(budget.scroll).toBeGreaterThan(budget.height);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
		true
	);
	expect(errors).toEqual([]);
});

test('reference order is an explicit keyed owner proposal with duplicate labels, refusal and confirmation', async ({
	page
}) => {
	await openPart(page, 'workbench-reuse');
	const scope = page.getByRole('region', { name: 'Ordered references' });
	const ids = () =>
		scope
			.locator('[data-reference]')
			.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-reference')));
	expect(await ids()).toEqual(['r1', 'r2', 'r3']);
	const earlier = scope.getByRole('button', { name: 'Move r2 earlier' });
	await earlier.focus();
	await earlier.press('Enter');
	await expect(scope.getByTestId('order-status')).toHaveText('Awaiting owner');
	expect(await ids()).toEqual(['r1', 'r2', 'r3']);
	await expect(scope.getByRole('button', { name: 'Move r1 later' })).toBeDisabled();
	await scope.getByRole('button', { name: 'Refuse order' }).click();
	expect(await ids()).toEqual(['r1', 'r2', 'r3']);
	await earlier.click();
	await scope.getByRole('button', { name: 'Confirm order' }).click();
	expect(await ids()).toEqual(['r2', 'r1', 'r3']);
	await expect(scope.getByRole('button', { name: 'Move r2 earlier' })).toBeDisabled();
	await expect(scope.getByTestId('order-status')).toHaveText('Owner confirmed');
});

for (const host of ['chatgpt', 'claude-inline']) {
	test(
		host + ': command search composes existing Dialog, fields and controls without dispatch',
		async ({ page }) => {
			const errors = watchErrors(page);
			await openPart(page, 'workbench-reuse', { host });
			const opener = page.getByRole('button', { name: 'Open command search' });
			await opener.focus();
			await opener.press('Enter');
			const search = page.getByRole('searchbox', { name: 'Search commands' });
			await expect(search).toBeVisible();
			await expect(page.getByRole('button', { name: /Compare item/ })).toBeDisabled();
			await search.fill('absent');
			await expect(page.getByText('No matching commands')).toBeVisible();
			await search.fill('history');
			await page.getByRole('button', { name: /Review history/ }).focus();
			await page.keyboard.press('Enter');
			await expect(page.getByTestId('last-command')).toHaveText('Requested: history');
			await expect(search).toHaveCount(0);
			await expect(opener).toBeFocused();
			await opener.press('Enter');
			await page.keyboard.press('Escape');
			await expect(search).toHaveCount(0);
			await expect(opener).toBeFocused();
			expect(errors).toEqual([]);
		}
	);
}

test.describe('touch reuse witness', () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
	test('asset filter and single-pointer reorder preserve explicit owner confirmation', async ({
		page
	}) => {
		await openPart(page, 'workbench-reuse', { mode: 'dark' });
		const sheet = page.getByRole('region', { name: 'Contact sheet' });
		const filter = sheet.getByRole('searchbox', { name: 'Filter assets' });
		await filter.fill('not present');
		await expect(sheet.getByText('No matching assets')).toBeVisible();
		await expect(sheet.getByTestId('selected')).toHaveText('Selected: asset-0');
		await filter.fill('');
		await sheet.getByRole('button', { name: 'Inspect Portrait' }).tap();
		await sheet.getByRole('button', { name: 'Confirm selection' }).tap();
		await expect(sheet.getByTestId('selected')).toHaveText('Selected: asset-1');
		const order = page.getByRole('region', { name: 'Ordered references' });
		await order.getByRole('button', { name: 'Move r2 earlier' }).tap();
		await order.getByRole('button', { name: 'Confirm order' }).tap();
		await expect(order.locator('[data-reference]').first()).toHaveAttribute('data-reference', 'r2');
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
			true
		);
	});
});

test('media frame reuse keeps both orientations named and permits keyboard-only selection', async ({
	page
}) => {
	await openPart(page, 'workbench-reuse');
	const sheet = page.getByRole('region', { name: 'Contact sheet' });
	await expect(sheet.getByRole('img', { name: 'Landscape preview' })).toBeVisible();
	await expect(sheet.getByRole('img', { name: 'Portrait preview' })).toBeVisible();
	for (const [id, expected] of [
		['asset-0', 16 / 9],
		['asset-1', 3 / 4]
	] as const) {
		const frame = sheet.locator(`[data-asset="${id}"] [data-knead="media-frame"]`);
		const ratio = await frame.evaluate((element) => {
			const rect = element.getBoundingClientRect();
			return rect.width / rect.height;
		});
		expect(ratio).toBeCloseTo(expected, 1);
	}
	const portrait = sheet.getByRole('button', { name: 'Inspect Portrait' });
	await portrait.focus();
	await portrait.press('Space');
	await expect(sheet.getByTestId('selected')).toHaveText('Selected: asset-0 · Requested: asset-1');
	await expect(sheet.getByRole('button', { name: 'Inspect Landscape' })).toBeDisabled();
	const confirm = sheet.getByRole('button', { name: 'Confirm selection' });
	await confirm.focus();
	await confirm.press('Enter');
	await expect(portrait).toHaveAttribute('aria-pressed', 'true');
	await expect(sheet.getByRole('button', { name: 'Inspect Landscape' })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
});

test('command hints do not install implicit global shortcuts or execute on Escape', async ({
	page
}) => {
	await openPart(page, 'workbench-reuse', { host: 'chatgpt' });
	const receipt = page.getByTestId('last-command');
	const opener = page.getByRole('button', { name: 'Open command search' });
	await opener.focus();
	await page.keyboard.press('i');
	await expect(receipt).toHaveText('Requested: none');
	await expect(page.getByRole('searchbox', { name: 'Search commands' })).toHaveCount(0);
	await opener.press('Enter');
	const search = page.getByRole('searchbox', { name: 'Search commands' });
	await search.focus();
	await search.press('i');
	await expect(search).toHaveValue('i');
	await expect(receipt).toHaveText('Requested: none');
	await page.keyboard.press('Escape');
	await expect(opener).toBeFocused();
	await expect(receipt).toHaveText('Requested: none');
});

test('owner lookup rejects stale success and failure without changing the latest request or results', async ({
	page
}) => {
	await openPart(page, 'workbench-reuse');
	const scope = page.getByRole('region', { name: 'Owner lookup sequencing' });
	const query = scope.getByRole('searchbox', { name: 'Lookup query' });
	const request = async (value: string) => {
		await query.fill(value);
		await scope.getByRole('button', { name: 'Request lookup' }).click();
	};
	const status = scope.getByTestId('lookup-status');
	await request('Landscape');
	await request('Portrait');
	await scope.getByRole('button', { name: 'Resolve 1', exact: true }).click();
	await expect(status).toHaveText('Loading');
	await expect(scope.getByRole('list', { name: 'Lookup results' })).toHaveCount(0);
	await scope.getByRole('button', { name: 'Resolve 2', exact: true }).click();
	await expect(status).toHaveText('Ready');
	await expect(scope.locator('[data-lookup-id]')).toHaveAttribute('data-lookup-id', 'asset-1');

	await request('Landscape');
	await request('not present');
	await scope.getByRole('button', { name: 'Resolve 4', exact: true }).click();
	await expect(scope.getByText('No matching assets')).toBeVisible();
	await scope.getByRole('button', { name: 'Reject 3', exact: true }).click();
	await expect(status).toHaveText('Ready');
	await expect(scope.getByText('No matching assets')).toBeVisible();

	await request('Landscape');
	await scope.getByRole('button', { name: 'Reject 5', exact: true }).click();
	await expect(status).toHaveText('Owner lookup failed');
	await expect(scope.getByRole('list', { name: 'Lookup results' })).toHaveCount(0);
	await request('Landscape');
	await scope.getByRole('button', { name: 'Resolve 6', exact: true }).click();
	await expect(scope.locator('[data-lookup-id]')).toHaveAttribute('data-lookup-id', 'asset-0');
	await expect(page.getByTestId('selected')).toHaveText('Selected: asset-0');
});
