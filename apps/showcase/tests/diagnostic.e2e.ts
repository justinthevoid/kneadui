import { expect, test, type Page } from '@playwright/test';
import { origin, serveBuilt } from './serve.ts';
import type {} from './harness/window.d.ts';
import { onPageError } from './page-errors.ts';

let outside: string[] = [];
let errors: string[] = [];
test.beforeEach(async ({ context, page }) => {
	({ outside } = await serveBuilt(context));
	errors = [];
	onPageError(page, (message) => errors.push(message));
});
test.afterEach(() => {
	expect(outside).toEqual([]);
	expect(errors).toEqual([]);
});

async function openDiagnostic(page: Page, query: string) {
	await page.goto(
		origin + '/harness/index.html?frame=diagnostic&mode=inline&modes=inline&' + query
	);
	await page.evaluate(() => window.harness.initialized);
	const frame = page.frameLocator('#frame');
	await expect(frame.getByText('What the host reports', { exact: true })).toBeVisible();
	return frame;
}

test('inline diagnostic captures actual frame geometry, not its cap, and sends nothing until explicitly drafted', async ({
	page
}) => {
	const frame = await openDiagnostic(page, 'host=chatgpt&maxWidth=720&maxHeight=900');
	await expect(frame.locator('[data-field="display-mode"]')).toHaveText('inline');
	await expect(frame.getByText('Everything the host sent', { exact: true })).toHaveCount(0);
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await frame.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	const viewer = frame
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const text = (await viewer.textContent())!;
	const report = JSON.parse(text);
	expect(report.schema).toBe('knead.host-measurement.v1');
	expect(report.effectiveMode).toBe('inline');
	expect(report.host.name).toBe('chatgpt');
	expect(report.width).toEqual({ kind: 'max', px: 720 });
	expect(report.height).toEqual({ kind: 'max', px: 900 });
	expect(report.measuredRootCssPx.width).toBeGreaterThan(0);
	expect(report.measuredRootCssPx.height).toBeLessThanOrEqual(900);
	await expect(frame.locator('[data-field="core-version"]')).toHaveText(report.build.coreVersion);
	await expect(frame.locator('[data-field="showcase-revision"]')).toHaveText(
		report.build.showcaseRevision ?? 'not supplied'
	);
	expect(
		await page.evaluate(() =>
			window.harness.calls.filter(
				(call) =>
					call.method === 'ui/message' ||
					call.method === 'tools/call' ||
					call.method === 'ui/update-model-context'
			)
		)
	).toEqual([]);
	await frame.getByRole('button', { name: 'Draft report in chat' }).click();
	await expect
		.poll(() =>
			page.evaluate(
				() => window.harness.calls.filter((call) => call.method === 'ui/message').length
			)
		)
		.toBe(1);
	expect(
		await page.evaluate(
			() => window.harness.calls.filter((call) => call.method === 'ui/message').at(-1)?.params
		)
	).toEqual({
		content: [{ type: 'text', text: 'Knead host measurements (frame-local capture):\n' + text }],
		role: 'user',
		_meta: { 'openai/message': { target: 'active', send: false } }
	});
});

test('a capped narrow inline diagnostic keeps capture reachable, without claiming a draft capability', async ({
	page
}) => {
	await page.setViewportSize({ width: 440, height: 900 });
	const frame = await openDiagnostic(page, 'host=claude&maxWidth=390&maxHeight=420');
	const root = frame.locator('[data-diagnostic-root]');
	await expect(root).toHaveCSS('max-block-size', '420px');
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await frame.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	const viewer = frame
		.getByRole('region', { name: 'Captured host measurements' })
		.locator('pre code');
	const report = JSON.parse((await viewer.textContent())!);
	expect(report.host.name).toBe('Claude stub');
	expect(report.measuredRootCssPx.height).toBeLessThanOrEqual(420);
	expect(report.measuredRootCssPx.width).toBeLessThanOrEqual(390);
	await expect(frame.getByRole('button', { name: 'Draft report in chat' })).toHaveCount(0);
	expect(
		await root.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }))
	).toEqual(expect.objectContaining({ clientHeight: 420 }));
	expect(
		await page.evaluate(() =>
			window.harness.calls.filter(
				(call) =>
					call.method === 'ui/message' ||
					call.method === 'tools/call' ||
					call.method === 'ui/update-model-context'
			)
		)
	).toEqual([]);
});

test('uncapped inline diagnostic grows with content, then shrinks, without a viewport-height feedback loop', async ({
	page
}) => {
	const frame = await openDiagnostic(page, 'host=codex&maxWidth=720');
	const root = frame.locator('[data-diagnostic-root]');
	const height = () => root.evaluate((el) => el.clientHeight);
	const settled = async () => {
		await expect
			.poll(async () => {
				const h = await height();
				const reported = await page.evaluate(
					() =>
						window.harness.calls
							.filter((call) => call.method === 'ui/notifications/size-changed')
							.at(-1)?.params as { height?: number } | undefined
				);
				return reported?.height === h && h > 0;
			})
			.toBe(true);
		return height();
	};
	const before = await settled();
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await frame.getByRole('button', { name: 'Capture measurements', exact: true }).click();
	await expect.poll(height).toBeGreaterThan(before);
	const after = await settled();
	expect(after).toBeGreaterThan(before);
	await frame.getByText('Capture host measurements', { exact: true }).click();
	await expect.poll(height).toBe(before);
	await settled();
	expect(await page.evaluate(() => window.harness.initializations)).toBe(1);
});
