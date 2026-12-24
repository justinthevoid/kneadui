import { expect, test, type Page } from '@playwright/test';
import {
	expectNoAxeViolations,
	expectMotion,
	openPart,
	runningOnOpen,
	settled,
	watchErrors,
	hydrated
} from './part-harness.ts';

const trend = (page: Page) => page.getByRole('group', { name: 'Confirmed renders', exact: true });
const number = (page: Page) => trend(page).locator('[data-knead="number"]');
const value = (page: Page) => number(page).locator('[data-part="value"]');
async function expectRenderedValue(page: Page, expected: string) {
	await expect
		.poll(() =>
			value(page).evaluate((el) => {
				const flow = el.querySelector('number-flow-svelte') as
					(HTMLElement & { _internals?: ElementInternals }) | null;
				return flow ? flow._internals?.ariaLabel : el.textContent;
			})
		)
		.toBe(expected);
}
async function updateOutcome(page: Page, name: string) {
	return number(page).evaluate(async (root, name) => {
		[...document.querySelectorAll('button')].find((el) => el.textContent?.trim() === name)!.click();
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
	}, name);
}
const history = (page: Page) => trend(page).getByRole('img', { name: 'Confirmed history' });
const standalone = (page: Page) => page.getByRole('img', { name: 'Standalone history' });
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const draw = (page: Page, name: string) =>
	runningOnOpen(page, name, 'svg[aria-label="Standalone history"]');

test('legacy formatted strings, stale rail and missing state are byte-exact and unchanged', async ({
	page
}) => {
	await openPart(page, 'trend-card', { motion: 'none' });
	await expect(page.getByTestId('same-parts')).toHaveText('Same parts: true');
	const rating = page.getByRole('group', { name: 'Legacy rating' });
	await expect(rating.locator('[data-part="value"]')).toHaveText('4.7 of 5');
	await expect(rating.locator('[data-knead="number"]')).toHaveCount(0);
	const stale = page.getByRole('group', { name: 'Legacy stale' });
	await expect(stale.locator('[data-part="value"]')).toHaveText('$1,284.00');
	await expect(stale).toHaveAttribute('data-state', 'stale');
	await expect(stale.getByRole('img')).toHaveAttribute('data-dashed', 'true');
	const empty = page.getByRole('group', { name: 'Legacy empty' });
	await expect(empty).toHaveAttribute('data-state', 'empty');
	await expect(empty.locator('[data-part="empty"]')).toHaveText('Nothing from Stripe yet.');
	await expect(empty.locator('[data-part="change"],[data-part="spark"]')).toHaveCount(0);
});

test('pending and failure preserve observation and confirmed history; only adapter confirmation changes value', async ({
	page
}) => {
	const errors = watchErrors(page);
	await openPart(page, 'trend-card', { motion: 'system' });
	const before = await history(page).locator('path.line').getAttribute('d');
	expect(await updateOutcome(page, 'Request 1450')).toBe(0);
	await expect(trend(page)).toHaveAttribute('data-outcome', 'pending');
	await expectRenderedValue(page, '1,200.0 jobs');
	await expect(number(page).locator('[data-part="outcome"]')).toHaveText('Pending: 1,450.5 jobs');
	await expect(history(page).locator('path.line')).toHaveAttribute('d', before!);
	await expect(number(page).getByRole('status')).toContainText('Last confirmed: 1,200.0 jobs');
	await expect(history(page)).toHaveJSProperty('tagName', 'svg');
	await settled(history(page));
	expect(await updateOutcome(page, 'Fail request')).toBe(0);
	await expectRenderedValue(page, '1,200.0 jobs');
	await expect(number(page).getByRole('status')).toContainText('Failed: Connection lost');
	await click(page, 'Confirm 1450');
	await expect(trend(page)).toHaveAttribute('data-outcome', 'confirmed');
	await expect(number(page).getByRole('status')).toHaveText('Confirmed renders. 1,450.5 jobs');
	await expectRenderedValue(page, '1,450.5 jobs');
	await expect(history(page).locator('path.line')).toHaveAttribute('d', before!);
	await click(page, 'Change history');
	await expect(history(page).locator('path.line')).not.toHaveAttribute('d', before!);
	expect(errors).toEqual([]);
});

test('unknown pending/failed and nonfinite are distinct from legacy empty and zero; no guessed history', async ({
	page
}) => {
	await openPart(page, 'trend-card', { motion: 'none' });
	for (const name of ['Unknown pending', 'Unknown failure', 'Invalid value']) {
		await click(page, name);
		await expect(number(page).getByRole('status')).toContainText('No confirmed value');
		await expect(number(page).locator('[data-part="unknown"]')).toHaveText('—');
		await expect(trend(page)).not.toHaveAttribute('data-state', 'empty');
		await expect(trend(page).locator('[data-part="change"],[data-part="spark"]')).toHaveCount(0);
	}
	await click(page, 'Confirm zero');
	await expectRenderedValue(page, '0.0 jobs');
	await expect(history(page)).toBeVisible();
	await expect(number(page).getByRole('status')).not.toContainText('No confirmed value');
});

test('host locale updates both current and proposal; stale ink and dashed history retain their original contract', async ({
	page
}) => {
	await openPart(page, 'trend-card', { host: 'chatgpt', motion: 'none' });
	expect(await updateOutcome(page, 'Request 1450')).toBe(0);
	await click(page, 'German locale');
	await expectRenderedValue(page, '1.200,0 jobs');
	await expect(number(page).locator('[data-part="outcome"]')).toHaveText('Pending: 1.450,5 jobs');
	await click(page, 'Toggle stale');
	await expect(trend(page)).toHaveAttribute('data-state', 'stale');
	await expect(trend(page).locator('[data-part="stale"]')).toHaveText('Out of date');
	await expect(history(page)).toHaveAttribute('data-dashed', 'true');
	expect(
		await number(page).evaluate(
			(el) => getComputedStyle(el).color === getComputedStyle(el.closest('.numeric')!).color
		)
	).toBe(true);
	await click(page, 'Toggle tile');
	await expect(trend(page)).toHaveAttribute('data-layout', 'tile');
	await expect(number(page).getByRole('status')).toContainText('Last confirmed');
});

for (const motion of ['system', 'reduced', 'none'] as const) {
	test(
		'standalone entry obeys ' + motion + ' and later history updates do not replay the reveal',
		async ({ page }) => {
			await openPart(page, 'trend-card', { motion });
			await expect(standalone(page).locator('path.line')).toHaveCount(0);
			await click(page, 'Invalid history');
			await expect(standalone(page).locator('path.line')).toHaveCount(0);
			const first = await draw(page, 'Show history');
			expectMotion(motion, first);
			if (motion === 'system') expect(first.properties).toContain('clipPath');
			await settled(standalone(page));
			const path = await standalone(page).locator('path.line').getAttribute('d');
			expect((await draw(page, 'Update history')).most).toBe(0);
			await expect(standalone(page).locator('path.line')).not.toHaveAttribute('d', path!);
			await click(page, 'Clear history');
			await expect(standalone(page).locator('path.line')).toHaveCount(0);
			expect((await draw(page, 'Show history')).most).toBe(0);
		}
	);
}

test('stale and explicitly disabled first histories consume the entry without replay after enabling', async ({
	page
}) => {
	await openPart(page, 'trend-card', { motion: 'system' });
	await click(page, 'Toggle stale');
	expect((await draw(page, 'Show history')).most).toBe(0);
	await expect(standalone(page)).toHaveAttribute('data-dashed', 'true');
	await click(page, 'Toggle stale');
	expect((await draw(page, 'Update history')).most).toBe(0);
	await openPart(page, 'trend-card', { motion: 'system' });
	await click(page, 'Toggle history motion');
	expect((await draw(page, 'Show history')).most).toBe(0);
	await click(page, 'Toggle history motion');
	expect((await draw(page, 'Update history')).most).toBe(0);
});

test('tightening policy mid-reveal settles the readable final graph and relaxation never restarts it', async ({
	page
}) => {
	await openPart(page, 'trend-card', { motion: 'system' });
	const result = await page.evaluate(async () => {
		const press = (name: string) =>
			[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!.click();
		press('Show history');
		await new Promise(requestAnimationFrame);
		const svg = document.querySelector('svg[aria-label="Standalone history"]')!;
		const before = svg.getAnimations().length;
		press('Disable motion');
		for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
		const after = svg.getAnimations().length;
		const clip = getComputedStyle(svg).clipPath;
		press('Enable motion');
		for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
		return { before, after, clip, restarted: svg.getAnimations().length };
	});
	expect(result.before).toBeGreaterThan(0);
	expect(result.after).toBe(0);
	expect(result.clip).toBe('none');
	expect(result.restarted).toBe(0);
	await expect(standalone(page).locator('path.line')).toBeVisible();
});

test('pending snapshot during history entrance cancels the reveal, not the confirmed observation', async ({
	page
}) => {
	await page.goto('/consumer/trend-card?motion=system&history=empty');
	await hydrated(page);
	await expect(history(page)).toHaveCount(0);
	const result = await page.evaluate(async () => {
		const press = (name: string) =>
			[...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!.click();
		press('Confirm 1450');
		press('Change history');
		await new Promise(requestAnimationFrame);
		const svg = document.querySelector('svg[aria-label="Confirmed history"]')!;
		const before = svg.getAnimations().length;
		press('Request 1450');
		for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
		return { before, after: svg.getAnimations().length, clip: getComputedStyle(svg).clipPath };
	});
	expect(result.before).toBeGreaterThan(0);
	expect(result.after).toBe(0);
	expect(result.clip).toBe('none');
	await expectRenderedValue(page, '1,450.5 jobs');
	await expect(trend(page)).toHaveAttribute('data-outcome', 'pending');
	await expect(trend(page).locator('[data-part="value"]')).toHaveCount(1);
});

for (const mode of ['light', 'dark'] as const) {
	test(
		'narrow typed outcome wraps long observation and failure cleanly in ' + mode,
		async ({ page }) => {
			await page.setViewportSize({ width: 320, height: 900 });
			await openPart(page, 'trend-card', { host: 'claude-inline', motion: 'none', mode });
			await click(page, 'Confirm long');
			expect(await updateOutcome(page, 'Fail request')).toBe(0);
			await expect(number(page).getByRole('status')).toContainText('Failed: Connection lost');
			await expect
				.poll(() => trend(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
				.toBe(true);
			await expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
				.toBe(true);
			await expectNoAxeViolations(page, mode);
		}
	);
}
test('forced colors retain the dashed line and readable history', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openPart(page, 'trend-card', { motion: 'none' });
	await click(page, 'Toggle stale');
	await expect(history(page)).toHaveAttribute('data-dashed', 'true');
	await expect(history(page).locator('path.line')).toHaveCSS('stroke-dasharray', '4px, 4px');
	await expect(history(page).locator('path.area')).toHaveCSS('fill', 'none');
});
test.describe('SSR without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('number, formatted legacy text, and SVG history are readable before hydration', async ({
		page
	}) => {
		await page.goto('/consumer/trend-card?motion=none');
		await expect(trend(page).getByRole('status')).toHaveText('Confirmed renders. 1,200.0 jobs');
		await expect(history(page).locator('path.line')).toHaveAttribute('d', /^M/);
		await expect(
			page.getByRole('group', { name: 'Legacy rating' }).locator('[data-part="value"]')
		).toHaveText('4.7 of 5');
	});
});

test('TrendCard never replays history after unknown, empty, or invalid intervals', async ({
	page
}) => {
	await openPart(page, 'trend-card', { motion: 'system' });
	await settled(history(page));
	const selector = 'svg[aria-label="Confirmed history"]';
	await click(page, 'Unknown pending');
	await expect(history(page)).toHaveCount(0);
	expect((await runningOnOpen(page, 'Confirm 1450', selector)).most).toBe(0);
	await expect(history(page).locator('path.line')).toBeVisible();
	await click(page, 'Clear trend history');
	await expect(history(page)).toHaveCount(0);
	expect((await runningOnOpen(page, 'Change history', selector)).most).toBe(0);
	await click(page, 'Invalid trend history');
	await expect(history(page).locator('path.line')).toHaveCount(0);
	expect((await runningOnOpen(page, 'Change history', selector)).most).toBe(0);
});

test('first history presented during pending remains still even after confirmation', async ({
	page
}) => {
	await page.goto('/consumer/trend-card?motion=system&history=empty');
	await hydrated(page);
	expect(await updateOutcome(page, 'Request 1450')).toBe(0);
	const selector = 'svg[aria-label="Confirmed history"]';
	expect((await runningOnOpen(page, 'Change history', selector)).most).toBe(0);
	await expect(history(page).locator('path.line')).toBeVisible();
	expect((await runningOnOpen(page, 'Confirm 1450', selector)).most).toBe(0);
	await click(page, 'Clear trend history');
	expect((await runningOnOpen(page, 'Change history', selector)).most).toBe(0);
});
