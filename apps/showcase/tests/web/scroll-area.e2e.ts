import { expect, test } from '@playwright/test';
import { kneadHostStubProfiles } from '@kneadui/host/stubs';
import { expectNoAxeViolations, openPart, viewport, hydrated } from './part-harness.ts';

test.use({ viewport });

for (const host of [
	'none',
	'chatgpt',
	'claude-inline',
	'claude-fullscreen',
	'codex',
	'plain-web'
] as const) {
	test(`named viewport responds to native keyboard scrolling in ${host}`, async ({ page }) => {
		const report = host === 'none' ? undefined : kneadHostStubProfiles[host].report;
		await page.setViewportSize({
			width: report?.width?.px ?? viewport.width,
			height: report?.height?.px ?? viewport.height
		});
		await openPart(page, 'scroll-area', { host });
		if (report?.theme)
			await expect(page.locator('[data-knead-theme]').first()).toHaveAttribute(
				'data-mode',
				report.theme
			);
		const region = page.getByRole('region', { name: 'Review history' });
		await expect(page.getByTestId('same-area')).toHaveText('Same ScrollArea: true');
		await expect(page.getByTestId('viewport-ref')).toHaveText('Viewport ref: scroll-viewport');
		await page.getByRole('button', { name: 'Toggle long content' }).focus();
		await page.keyboard.press('Tab');
		await expect(region).toBeFocused();
		await expect(region).toHaveCSS('outline-style', 'solid');
		await expect(region).toHaveCSS('outline-width', '2px');
		const pageY = await page.evaluate(() => window.scrollY);
		expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(
			true
		);
		await page.keyboard.press('PageDown');
		await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
		await page.keyboard.press('End');
		await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
		await expect
			.poll(() => region.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
			.toBeLessThanOrEqual(1);
		await page.keyboard.press('Home');
		await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBe(0);
		await expect(region).toBeFocused();
		expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
		await page.keyboard.press('Tab');

		await expect(page.getByRole('region', { name: 'Reference strip' })).toBeFocused();
	});
}

test('wheel and overflow changes stay local', async ({ page }) => {
	await openPart(page, 'scroll-area');
	const region = page.getByRole('region', { name: 'Review history' });
	const track = region.locator('..').locator('[data-orientation="vertical"]');
	await expect(track).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(true);
	await region.hover();

	const pageY = await page.evaluate(() => window.scrollY);
	await page.mouse.wheel(0, 110);
	await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
	await page.getByRole('button', { name: 'Toggle long content' }).click();
	await expect(track).toBeHidden();
	await expect.poll(() => region.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
	await page.getByRole('button', { name: 'Toggle long content' }).click();
	await expect(track).toBeVisible();
});

test('horizontal and both-axis scrolling; sticky table header stays inside the region', async ({
	page
}) => {
	await openPart(page, 'scroll-area');
	const horizontal = page.getByRole('region', { name: 'Reference strip' });
	await expect(horizontal.locator('..').locator('[data-orientation="horizontal"]')).toBeVisible();
	await expect(horizontal.locator('..').locator('[data-orientation="vertical"]')).toHaveCount(0);
	await horizontal.focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(() => horizontal.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
	const both = page.getByRole('region', { name: 'Data preview' });
	await expect(both.locator('..').locator('[data-orientation="horizontal"]')).toBeVisible();
	await expect(both.locator('..').locator('[data-orientation="vertical"]')).toBeVisible();
	await both.evaluate((el) => {
		el.scrollTop = 160;
		el.scrollLeft = 80;
	});
	await expect.poll(() => both.evaluate((el) => el.scrollTop)).toBe(160);
	await expect.poll(() => both.evaluate((el) => el.scrollLeft)).toBe(80);
	const offset = await both.evaluate(
		(el) => el.querySelector('th')!.getBoundingClientRect().top - el.getBoundingClientRect().top
	);
	expect(Math.abs(offset)).toBeLessThanOrEqual(1);
	await expect(
		page.getByRole('region', { name: 'Short content' }).locator('..').locator('[data-orientation]')
	).toHaveCount(0);
});

test('touch gesture scrolls the native viewport', async ({ page, context, browserName }) => {
	test.skip(browserName !== 'chromium', 'Touch dispatch uses Chromium CDP');
	await openPart(page, 'scroll-area');
	const region = page.getByRole('region', { name: 'Review history' });
	const box = (await region.boundingBox())!;
	const pageY = await page.evaluate(() => window.scrollY);
	const client = await context.newCDPSession(page);
	await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
	const x = Math.round(box.x + box.width / 2);
	const y = Math.round(box.y + box.height - 20);
	await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
	for (let i = 1; i <= 6; i++) {
		await client.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x, y: y - i * 18 }]
		});
	}
	await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	expect(await page.evaluate(() => window.scrollY)).toBe(pageY);
	await client.detach();
});

for (const mode of ['light', 'dark'] as const) {
	test(`accessible ${mode} region without decorative motion`, async ({ page }) => {
		await openPart(page, 'scroll-area', { mode, motion: 'none' });
		const region = page.getByRole('region', { name: 'Review history' });
		await expect(region).toBeVisible();
		await expectNoAxeViolations(page, mode);
		expect(
			await region.evaluate((el) => el.parentElement!.getAnimations({ subtree: true }).length)
		).toBe(0);
	});
}

test('forced colors retain visible keyboard focus and track', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
	await openPart(page, 'scroll-area', { motion: 'reduced' });
	await page.getByRole('button', { name: 'Toggle long content' }).focus();
	await page.keyboard.press('Tab');
	const region = page.getByRole('region', { name: 'Review history' });
	await expect(region).toBeFocused();
	await expect(region).toHaveCSS('outline-style', 'solid');
	const track = region.locator('..').locator('[data-orientation="vertical"]');
	await expect(track).toHaveCSS('border-top-style', 'solid');
	await expect(track.locator('[data-scroll-area-thumb]')).toBeVisible();
	const paint = await track.evaluate((el) => {
		const thumb = el.querySelector<HTMLElement>('[data-scroll-area-thumb]')!;
		return {
			rail: getComputedStyle(el).backgroundColor,
			thumb: getComputedStyle(thumb).backgroundColor
		};
	});
	expect(paint.thumb).not.toBe(paint.rail);
});
test('overflow thumb has proportional geometry and dragging works in either axis', async ({
	page
}) => {
	await openPart(page, 'scroll-area');
	for (const [name, axis] of [
		['Review history', 'vertical'],
		['Reference strip', 'horizontal']
	] as const) {
		const region = page.getByRole('region', { name });
		const track = region.locator('..').locator(`[data-orientation="${axis}"]`);
		const thumb = track.locator('[data-scroll-area-thumb]');
		await expect(thumb).toBeVisible();
		const bar = (await track.boundingBox())!;
		const handle = (await thumb.boundingBox())!;
		const vertical = axis === 'vertical';
		expect(vertical ? handle.height : handle.width).toBeLessThan(
			(vertical ? bar.height : bar.width) / 2
		);
		const x = handle.x + handle.width / 2;
		const y = handle.y + handle.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + (vertical ? 0 : 70), y + (vertical ? 70 : 0), { steps: 5 });
		await page.mouse.up();
		await expect
			.poll(() =>
				region.evaluate((el, axis) => (axis === 'vertical' ? el.scrollTop : el.scrollLeft), axis)
			)
			.toBeGreaterThan(0);
	}
});

test('two-axis exact fit does not manufacture scrollbars, and sticky content cannot cover tracks', async ({
	page
}) => {
	await openPart(page, 'scroll-area');
	const fit = page.getByRole('region', { name: 'Exactly fitting content' });
	await expect(fit.locator('..').locator('[data-orientation]')).toHaveCount(0);
	expect(
		await fit.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])
	).toEqual([0, 0]);
	const both = page.getByRole('region', { name: 'Data preview' });
	await both.evaluate((el) => {
		el.scrollTop = 150;
	});
	const track = both.locator('..').locator('[data-orientation="vertical"]');
	await expect(track).toBeVisible();
	expect(
		await track.evaluate((el) => {
			const rect = el.getBoundingClientRect();
			const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + 10);
			return el.contains(target);
		})
	).toBe(true);
});

test('wheel overshoot on a track stays local until the next gesture at the boundary', async ({
	page
}) => {
	await openPart(page, 'scroll-area');
	const region = page.getByRole('region', { name: 'Review history' });
	const track = region.locator('..').locator('[data-orientation="vertical"]');
	await expect(track).toBeVisible();
	await region.evaluate((el) => (el.scrollTop = el.scrollHeight - el.clientHeight - 10));
	await track.hover();
	const y = await page.evaluate(() => window.scrollY);
	await page.mouse.wheel(0, 160);
	await expect
		.poll(() => region.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
		.toBeLessThanOrEqual(1);
	await page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
			)
	);
	expect(await page.evaluate(() => window.scrollY)).toBe(y);
	await page.mouse.wheel(0, 120);
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y);
});

test('RTL vertical and horizontal track drag retain the correct axis and direction', async ({
	page
}) => {
	await page.goto('/consumer/scroll-area?dir=rtl');
	await hydrated(page);
	for (const [name, axis] of [
		['Review history', 'vertical'],
		['Reference strip', 'horizontal']
	] as const) {
		const region = page.getByRole('region', { name });
		const track = region.locator('..').locator(`[data-orientation="${axis}"]`);
		const thumb = track.locator('[data-scroll-area-thumb]');
		await expect(thumb).toBeVisible();
		const rect = (await thumb.boundingBox())!;
		const x = rect.x + rect.width / 2;
		const y = rect.y + rect.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(
			x + (axis === 'horizontal' ? -70 : 0),
			y + (axis === 'vertical' ? 70 : 0),
			{ steps: 5 }
		);
		await page.mouse.up();
		if (axis === 'vertical')
			await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
		else await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeLessThan(0);
		const settled = await region.evaluate((el) => [el.scrollLeft, el.scrollTop]);
		await page.mouse.move(x, y);
		expect(await region.evaluate((el) => [el.scrollLeft, el.scrollTop])).toEqual(settled);
	}
});

test('native Tab reveals a clipped descendant even with its axis scrollbar disabled', async ({
	page
}) => {
	await page.goto('/consumer/scroll-area?focusProbe=1');
	await hydrated(page);
	const region = page.getByRole('region', { name: 'Review history' });
	await expect(region.locator('..').locator('[data-orientation="horizontal"]')).toHaveCount(0);
	await region.focus();
	await page.keyboard.press('Tab');
	const target = page.getByRole('button', { name: 'Wide focus probe' });
	await expect(target).toBeFocused();
	await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
	expect(
		await region.evaluate((el) => {
			const viewport = el.getBoundingClientRect();
			const button = document.activeElement!.getBoundingClientRect();
			return button.left >= viewport.left && button.right <= viewport.right;
		})
	).toBe(true);
});

for (const mode of ['light', 'dark'] as const) {
	test(`focus and scrollbar paint follow tokens in ${mode}`, async ({ page }) => {
		await openPart(page, 'scroll-area', { mode });
		await page.getByRole('button', { name: 'Toggle long content' }).focus();
		await page.keyboard.press('Tab');
		const region = page.getByRole('region', { name: 'Review history' });
		await expect(region).toBeFocused();
		await expect(region.locator('..').locator('[data-scroll-area-thumb]')).toBeVisible();
		const colors = await region.evaluate((el) => {
			const root = el.parentElement!;
			const track = root.querySelector<HTMLElement>('[data-orientation="vertical"]')!;
			const thumb = track.querySelector<HTMLElement>('[data-scroll-area-thumb]')!;
			const probe = document.createElement('div');
			root.append(probe);
			try {
				const actual = [
					getComputedStyle(el).outlineColor,
					getComputedStyle(track).backgroundColor,
					getComputedStyle(thumb).backgroundColor
				];
				probe.style.color = 'var(--knead-focus)';
				const focus = getComputedStyle(probe).color;
				probe.style.backgroundColor = 'var(--knead-surface-muted)';
				const rail = getComputedStyle(probe).backgroundColor;
				probe.style.backgroundColor = 'var(--knead-text-secondary)';
				const handle = getComputedStyle(probe).backgroundColor;
				return { actual, expected: [focus, rail, handle] };
			} finally {
				probe.remove();
			}
		});
		expect(colors.actual).toEqual(colors.expected);
		expect(colors.actual[1]).not.toBe(colors.actual[2]);
	});
}
