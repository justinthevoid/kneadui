import { expect, test } from '@playwright/test';
import { originalObservation, writerPacket } from '../../web/demo/code-text.ts';
import { expectNoAxeViolations, openPart, watchErrors } from './part-harness.ts';

test('renders source-shaped text and native pre/code before hydration', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		await page.goto('/consumer/code-block');
		await expect(page.locator('main')).toHaveAttribute('data-same-export', 'true');
		const code = page
			.getByRole('region', { name: 'Writer packet', exact: true })
			.locator('pre > code');
		// HTML parsing standardizes line endings before JS. Every other character survives SSR.
		expect(await code.textContent()).toBe(writerPacket.replaceAll('\r\n', '\n'));
		const observation = page.getByRole('region', { name: 'Original observation', exact: true });
		expect(await observation.locator('pre > code').textContent()).toBe(originalObservation);
		await expect(code.locator('*')).toHaveCount(0);
	} finally {
		await context.close();
	}
});

test('preserves exact text through hydration, copy refusal, keyboard selection and empty update', async ({
	page
}) => {
	const errors = watchErrors(page);
	const unexpected: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/unexpected-code-image')) unexpected.push(request.url());
	});
	await openPart(page, 'code-block');
	const writer = page.getByRole('region', { name: 'Writer example' });
	const code = writer.locator('pre > code');
	expect(await code.textContent()).toBe(writerPacket);
	const output = writer.getByTestId('intent-payload');
	await expect(output).toHaveCount(0);
	await writer.getByRole('button', { name: 'Copy text' }).focus();
	await page.keyboard.press('Enter');
	await expect(output).toHaveAttribute('data-count', '1');
	expect(JSON.parse((await output.textContent())!)).toBe(writerPacket);
	await expect(writer.getByRole('status')).toContainText('Clipboard unavailable');
	await expect(
		page
			.getByRole('region', { name: 'Observation example' })
			.getByRole('button', { name: 'Copy text' })
	).toHaveCount(0);
	await page.keyboard.press('Shift+Tab');
	const select = writer.getByRole('button', { name: 'Select text' });
	await expect(select).toBeFocused();
	await page.keyboard.press('Space');
	await expect(select).toBeFocused();
	// Compare the DOM range. Some browsers omit a final line break when serializing a selection.
	expect(
		await code.evaluate((node) => {
			const selection = node.ownerDocument.getSelection();
			if (!selection?.rangeCount) return;
			const range = selection.getRangeAt(0);
			if (!node.contains(range.commonAncestorContainer)) return;
			return range.toString();
		})
	).toBe(writerPacket);
	await expect(output).toHaveAttribute('data-count', '1');
	await writer.getByRole('button', { name: 'Clear writer fixture' }).click();
	await expect(code).toBeEmpty();
	await expect(select).toHaveCount(0);
	expect(unexpected).toEqual([]);
	expect(errors).toEqual([]);
});

test('keeps two-axis keyboard scroll inside the focused viewer in a narrow forced-colors RTL page', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 680 });
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await openPart(page, 'code-block', { mode: 'dark' });
	await page.locator('html').evaluate((element) => element.setAttribute('dir', 'rtl'));
	const viewer = page.getByRole('region', { name: 'Writer packet', exact: true });
	await page.keyboard.press('Tab');
	await expect(viewer).toBeFocused();
	await expect(viewer).toHaveCSS('outline-style', 'solid');
	await expect(viewer).toHaveCSS('outline-width', '2px');
	const pageY = await page.evaluate(() => window.scrollY);
	await page.keyboard.press('ArrowRight');
	await expect.poll(() => viewer.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
	await page.keyboard.press('End');
	await expect
		.poll(() => viewer.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
		.toBeLessThanOrEqual(1);
	expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	await expectNoAxeViolations(page, 'narrow forced colors');
	await page.keyboard.press('Tab');
	await expect(
		page
			.getByRole('region', { name: 'Writer example' })
			.getByRole('button', { name: 'Select text' })
	).toBeFocused();
});

test('has zero axe violations in light and dark modes', async ({ page }) => {
	for (const mode of ['light', 'dark'] as const) {
		await openPart(page, 'code-block', { mode });
		await expectNoAxeViolations(page, mode);
	}
});
