import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, openPart, viewport, hydrated } from './part-harness.ts';

test.use({ viewport });

const table = (page: Page) => page.getByRole('table', { name: /Render records/ });
const recordRows = (page: Page) => table(page).locator('[data-part="table-row"]');

for (const host of [
	'none',
	'chatgpt',
	'claude-inline',
	'claude-fullscreen',
	'codex',
	'plain-web'
]) {
	test(`native table emits one keyboard sort intent without changing confirmed rows in ${host}`, async ({
		page
	}) => {
		await openPart(page, 'table', { host });
		await expect(page.getByTestId('same-exports')).toHaveText('Same exports: true');
		const t = table(page);
		const name = t.getByRole('button', { name: 'Name', exact: true });
		const header = t.getByRole('columnheader', { name: 'Name', exact: true });
		await expect(t.getByRole('columnheader')).toHaveCount(4);
		await expect(recordRows(page).first()).toContainText('Reference Z');
		await expect(header).not.toHaveAttribute('aria-sort', /.+/);
		await name.focus();
		await page.keyboard.press('Enter');
		await expect(name).toBeFocused();
		await expect(page.getByTestId('intent')).toHaveText('Intents: 1; pending: name ascending');
		await expect(recordRows(page).first()).toContainText('Reference Z');
		await expect(header).not.toHaveAttribute('aria-sort', /.+/);
		await page.getByRole('button', { name: 'Reject sort' }).click();
		await expect(page.getByTestId('intent')).toContainText('pending: none');
		await expect(recordRows(page).first()).toContainText('Reference Z');
		await name.focus();
		await page.keyboard.press('Space');
		await expect(page.getByTestId('intent')).toHaveText('Intents: 2; pending: name ascending');
		await page.getByRole('button', { name: 'Confirm sort' }).click();
		await expect(header).toHaveAttribute('aria-sort', 'ascending');
		await expect(t.locator('[aria-sort]')).toHaveCount(1);
		await expect(page.locator('[data-part="table-status"]')).toHaveText(
			'Sorted by Name, ascending.'
		);
		expect(await recordRows(page).first().getByRole('rowheader').textContent()).not.toBe(
			'Reference Z'
		);
		await name.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('intent')).toHaveText('Intents: 3; pending: name descending');
		await expect(header).toHaveAttribute('aria-sort', 'ascending');
		await page.getByRole('button', { name: 'Confirm sort' }).click();
		await expect(header).toHaveAttribute('aria-sort', 'descending');
	});
}

test('loading is one announced state, retained rows survive refresh, and empty actions belong to caller', async ({
	page
}) => {
	await openPart(page, 'table', { motion: 'none' });
	const t = table(page);
	await page.getByRole('button', { name: 'Load with retained rows' }).click();
	await expect(t).toHaveAttribute('aria-busy', 'true');
	await expect(recordRows(page)).toHaveCount(16);
	await expect(t.locator('[data-part="table-loading-row"]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Load empty' }).click();
	await expect(t).toHaveAttribute('aria-busy', 'true');
	await expect(t.locator('[data-part="table-loading-row"]')).toHaveCount(3);
	await expect(t.getByRole('row')).toHaveCount(1);
	await expect(t.locator('[data-knead="skeleton"]')).toHaveCount(12);
	await expect(page.getByRole('status').filter({ hasText: 'Loading render records' })).toHaveCount(
		1
	);
	await expect(t.locator('[data-knead="empty-state"]')).toHaveCount(0);
	expect(await t.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
	await page.getByRole('button', { name: 'Finish loading' }).click();
	await expect(t).not.toHaveAttribute('aria-busy', 'true');
	await expect(t.getByRole('region', { name: 'No render records' })).toHaveAccessibleDescription(
		'Choose a different filter.'
	);
	await expect(t.locator('[data-knead="skeleton"]')).toHaveCount(0);
	await t.getByRole('button', { name: 'Clear filters' }).click();
	await expect(page.getByTestId('recoveries')).toHaveText('Recovery clicks: 1');
	await expect(t.getByRole('region', { name: 'No render records' })).toBeVisible();
	await page.getByRole('button', { name: 'Restore rows' }).click();
	await expect(recordRows(page)).toHaveCount(16);
	await expect(t.locator('[data-knead="empty-state"]')).toHaveCount(0);
});

test('table header stays sticky while its scroll region scrolls; last row action remains reachable', async ({
	page
}) => {
	await openPart(page, 'table');
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	const t = table(page);
	await region.evaluate((el) => (el.scrollTop = 140));
	const top = await region.evaluate(
		(el) => el.querySelector('thead')!.getBoundingClientRect().top - el.getBoundingClientRect().top
	);
	expect(Math.abs(top)).toBeLessThanOrEqual(1);
	await t.getByRole('button', { name: 'Open 16', exact: true }).focus();
	await expect(t.getByRole('button', { name: 'Open 16', exact: true })).toBeFocused();
	const geometry = await region.evaluate((el) => {
		const viewport = el.getBoundingClientRect(),
			header = el.querySelector('thead')!.getBoundingClientRect(),
			action = document.activeElement!.getBoundingClientRect();
		return {
			top: action.top,
			bottom: action.bottom,
			headerBottom: header.bottom,
			viewportBottom: viewport.bottom
		};
	});
	expect(geometry.top).toBeGreaterThanOrEqual(geometry.headerBottom - 1);
	expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewportBottom + 1);
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('selected')).toContainText('Reference 15');
});

test('narrow allocated width and enlarged text preserve native headers and localized overflow', async ({
	page
}) => {
	await page.goto('/consumer/table?narrow=1');
	await hydrated(page);
	const t = table(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	await page.addStyleTag({
		content:
			'[data-knead-theme] { --knead-type-body-size: 36px !important; --knead-type-meta-size: 30px !important; }'
	});
	await expect(t.getByRole('columnheader')).toHaveCount(4);
	await expect(t.getByRole('rowheader')).toHaveCount(16);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
		true
	);
	await t.getByRole('button', { name: 'Open 16', exact: true }).focus();
	await expect(t.getByRole('button', { name: 'Open 16', exact: true })).toBeFocused();
	expect(await region.evaluate((el) => el.clientWidth)).toBeLessThanOrEqual(320);
	await expectNoAxeViolations(page, 'narrow table');
});

for (const mode of ['light', 'dark'] as const) {
	test(`table is axe clean in ${mode}`, async ({ page }) => {
		await openPart(page, 'table', { mode });
		await expectNoAxeViolations(page, mode);
		await page.getByRole('button', { name: 'Load empty' }).click();
		await expectNoAxeViolations(page, mode + ' loading');
		await page.getByRole('button', { name: 'Finish loading' }).click();
		await expectNoAxeViolations(page, mode + ' empty');
	});
}

test('Skeleton settles once and never restarts when the policy tightens or relaxes', async ({
	page
}) => {
	await openPart(page, 'table');
	// Shows the skeleton and looks before the page's next frame: its entrance is over in 420ms, which
	// a busy PC can spend on the way back to the test.
	const entrance = () =>
		page.evaluate(async () => {
			const toggle = [...document.querySelectorAll('button')].find(
				(button) => button.textContent?.trim() === 'Toggle skeleton'
			)!;
			toggle.click();
			for (let look = 0; look < 100; look++) {
				await new Promise((resolve) => setTimeout(resolve));
				const running =
					document
						.querySelector('[data-testid="standalone-skeleton"] [data-knead="skeleton"]')
						?.getAnimations({ subtree: true }) ?? [];
				if (running.length)
					return running.map((animation) => animation.effect!.getComputedTiming().iterations);
			}
			return [];
		});
	const first = await entrance();
	expect(first.length).toBeGreaterThan(0);
	expect(first.every((iterations) => iterations === 1)).toBe(true);
	const skeleton = page.getByTestId('standalone-skeleton').locator('[data-knead="skeleton"]');
	await expect(skeleton.getByText('Loading metadata')).toHaveCount(1);
	await expect(skeleton.locator('[data-part="skeleton-bone"]')).toHaveCount(3);
	await page.getByRole('button', { name: 'Motion none' }).click();
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBe(0);
	await page.getByRole('button', { name: 'Motion system' }).click();
	expect(await skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	await expect(skeleton).toHaveCount(0);
	expect((await entrance()).length).toBeGreaterThan(0);
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBe(0);
});

test('a header taller than the viewport is not sticky and body rows remain reachable', async ({
	page
}) => {
	await page.goto('/consumer/table?tiny=1');
	await hydrated(page);
	const t = table(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	await expect(t.locator('thead')).toHaveCSS('position', 'static');
	await region.evaluate((el) => (el.scrollTop = el.scrollHeight));
	expect(
		await region.evaluate(
			(el) =>
				el.querySelector('thead')!.getBoundingClientRect().bottom < el.getBoundingClientRect().top
		)
	).toBe(true);
	await t.getByRole('button', { name: 'Open 16', exact: true }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('selected')).toContainText('Reference 15');
});

test('a confirmed read-only sort remains visually and semantically identified', async ({
	page
}) => {
	await page.goto('/consumer/table?readonly=1');
	await hydrated(page);
	const t = table(page);
	const header = t.getByRole('columnheader', { name: 'Name', exact: true });
	await expect(header).toHaveAttribute('aria-sort', 'descending');
	await expect(header.getByRole('button')).toHaveCount(0);
	await expect(header.locator('[aria-hidden=true]')).toHaveText('▼');
});

test('initial loading publishes a status after mounting the live region', async ({
	page,
	request
}) => {
	const html = await (await request.get('/consumer/table?initialLoading=1')).text();
	expect(html).toContain('aria-busy="true"');
	await page.goto('/consumer/table?initialLoading=1');
	await hydrated(page);
	await expect(page.locator('[data-part="table-status"]')).toHaveText('Loading render records');
	await expect(table(page).locator('[data-part="table-loading-row"]')).toHaveCount(3);
});

test('Skeleton is immediately still inside a raw reduced DOM ancestor and preserves existing line counts', async ({
	page
}) => {
	await page.goto('/consumer/table?domReduced=1');
	await hydrated(page);
	const counts = await page.evaluate(async () => {
		const toggle = Array.from(document.querySelectorAll('button')).find(
			(el) => el.textContent?.trim() === 'Toggle skeleton'
		)!;
		toggle.click();
		await new Promise<void>((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
		);
		const root = document.querySelector(
			'[data-testid="standalone-skeleton"] [data-knead="skeleton"]'
		)!;
		return {
			animations: root.getAnimations({ subtree: true }).length,
			bones: root.querySelectorAll('[data-part="skeleton-bone"]').length
		};
	});
	expect(counts).toEqual({ animations: 0, bones: 101 });
});

test('all EmptyState kinds, caller action and custom decorative icon remain available', async ({
	page
}) => {
	await openPart(page, 'table');
	const empty = page.getByRole('region', { name: 'Access required' });
	await expect(empty).toHaveAccessibleDescription('Ask the collection owner.');
	await expect(
		empty.locator('[aria-hidden="true"]').filter({ has: page.getByTestId('custom-empty-icon') })
	).toHaveCount(1);
	await empty.getByRole('button', { name: 'Request access' }).click();
	await expect(page.getByTestId('recoveries')).toHaveText('Recovery clicks: 1');
	for (const name of ['No items', 'Temporarily unavailable', 'Could not load'])
		await expect(page.getByRole('region', { name })).toBeVisible();
});

test('confirmed row reorder preserves focus on a surviving cell without stealing external focus', async ({
	page
}) => {
	await openPart(page, 'table');
	const table = page.getByRole('table', { name: /Render records/ });
	await table.getByRole('button', { name: 'Name', exact: true }).click();
	const cell = table.getByRole('button', { name: 'Open 2', exact: true });
	await cell.focus();
	await page
		.getByRole('button', { name: 'Confirm sort' })
		.evaluate((button: HTMLButtonElement) => button.click());
	await expect(table.getByRole('columnheader', { name: 'Name' })).toHaveAttribute(
		'aria-sort',
		'ascending'
	);
	await expect(cell).toBeFocused();
	await table.getByRole('button', { name: 'Name', exact: true }).click();
	const confirm = page.getByRole('button', { name: 'Confirm sort' });
	await confirm.click();
	await expect(confirm).toBeFocused();
});

test('compact columns preserve readable widths and row-header alignment in a 320px allocation', async ({
	page
}) => {
	await page.goto('/consumer/table?narrow=1');
	await hydrated(page);
	const t = table(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	const metrics = await region.evaluate((el) => {
		const cols = [...el.querySelectorAll('thead th')].map(
			(cell) => cell.getBoundingClientRect().width
		);
		return {
			cols,
			width: el.clientWidth,
			scrollWidth: el.scrollWidth,
			pageWidth: document.documentElement.scrollWidth,
			windowWidth: innerWidth
		};
	});
	expect(Math.min(...metrics.cols)).toBeGreaterThanOrEqual(88);
	expect(metrics.scrollWidth).toBeGreaterThan(metrics.width);
	expect(metrics.pageWidth).toBeLessThanOrEqual(metrics.windowWidth + 1);
	await expect(t.getByRole('rowheader', { name: 'Reference Z', exact: true })).toHaveCSS(
		'text-align',
		'start'
	);
	await t.getByRole('button', { name: 'Open 1', exact: true }).focus();
	const action = t.getByRole('button', { name: 'Open 1', exact: true });
	await expect(action).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('selected')).toContainText('Reference Z');
});

test('horizontal overlay height is excluded from usable sticky-header space', async ({ page }) => {
	await page.goto('/consumer/table?narrow=1&short=1');
	await hydrated(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	const track = region.locator('..').locator('[data-orientation="horizontal"]');
	await expect(track).toBeVisible();
	const geometry = await region.evaluate((el) => {
		const header = el.querySelector('thead')!;
		const horizontal = el.parentElement!.querySelector('[data-orientation="horizontal"]')!;
		return {
			height: el.clientHeight,
			header: header.clientHeight,
			track: horizontal.getBoundingClientRect().height
		};
	});
	expect(geometry.height - geometry.header).toBeGreaterThanOrEqual(44);
	expect(geometry.height - geometry.header - geometry.track).toBeLessThan(44);
	await expect(table(page).locator('thead')).toHaveCSS('position', 'static');
});

test('Skeleton retains bare legacy motion opt-outs on mount and during a finite entrance', async ({
	page
}) => {
	await page.goto('/consumer/table?domReduced=legacy');
	await hydrated(page);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	const wrapper = page.getByTestId('standalone-skeleton');
	const skeleton = wrapper.locator('[data-knead="skeleton"]');
	await expect(wrapper).toHaveAttribute('data-motion', 'reduced');
	await expect(wrapper).not.toHaveAttribute('data-knead-theme', /.*/);
	expect(await skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
	await openPart(page, 'table');
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBeGreaterThan(0);
	const result = await wrapper.evaluate(async (el) => {
		el.setAttribute('data-motion', 'none');
		await new Promise<void>((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
		);
		const root = el.querySelector('[data-knead="skeleton"]')!;
		const stopped = root.getAnimations({ subtree: true }).length;
		el.removeAttribute('data-motion');
		await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		return { stopped, after: root.getAnimations({ subtree: true }).length };
	});
	expect(result).toEqual({ stopped: 0, after: 0 });
});

test('Skeleton preserves an ellipse when existing callers provide unequal dimensions', async ({
	page
}) => {
	await openPart(page, 'table', { motion: 'none' });
	const bone = page.getByTestId('elliptical-skeleton').locator('[data-part="skeleton-bone"]');
	await expect(bone).toHaveCSS('width', '64px');
	await expect(bone).toHaveCSS('height', '32px');
	await expect(bone).toHaveCSS('border-top-left-radius', '50%');
});

test('a reparented Skeleton stops at a raw restriction and respects caller opacity', async ({
	page
}) => {
	await openPart(page, 'table');
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	const wrapper = page.getByTestId('standalone-skeleton');
	const skeleton = wrapper.locator('[data-knead="skeleton"]');
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBeGreaterThan(0);
	const result = await wrapper.evaluate(async (el) => {
		const node = el.querySelector<HTMLElement>('[data-knead="skeleton"]')!;
		node.style.opacity = '0.45';
		const before = {
			animations: node.getAnimations({ subtree: true }).length,
			opacity: getComputedStyle(node).opacity
		};
		const restricted = document.createElement('div');
		restricted.setAttribute('data-motion', 'none');
		el.append(restricted);
		restricted.append(node);
		await new Promise<void>((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
		);
		const stopped = node.getAnimations({ subtree: true }).length;
		const opacity = getComputedStyle(node).opacity;
		restricted.removeAttribute('data-motion');
		await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		const after = node.getAnimations({ subtree: true }).length;
		el.append(node);
		restricted.remove();
		return { before, stopped, opacity, after };
	});
	expect(result.before.animations).toBeGreaterThan(0);
	expect(result.before.opacity).toBe('0.45');
	expect({ stopped: result.stopped, opacity: result.opacity, after: result.after }).toEqual({
		stopped: 0,
		opacity: '0.45',
		after: 0
	});
});

test('readable column widths also hold above the compact breakpoint with many columns', async ({
	page
}) => {
	await page.goto('/consumer/table?many=1');
	await hydrated(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	const metrics = await region.evaluate((el) => ({
		width: el.clientWidth,
		scrollWidth: el.scrollWidth,
		cols: [...el.querySelectorAll('thead th')].map((c) => c.getBoundingClientRect().width),
		outer: document.documentElement.scrollWidth,
		window: innerWidth
	}));
	expect(metrics.width).toBe(481);
	expect(metrics.cols).toHaveLength(8);
	expect(Math.min(...metrics.cols)).toBeGreaterThanOrEqual(88);
	expect(metrics.scrollWidth).toBeGreaterThan(metrics.width);
	expect(metrics.outer).toBeLessThanOrEqual(metrics.window + 1);
});

test('sticky-header threshold uses layout pixels even in a scaled host surface', async ({
	page
}) => {
	await page.goto('/consumer/table?narrow=1&short=1');
	await hydrated(page);
	const region = page.getByRole('region', { name: 'Render records scroll region' });
	await expect(region.locator('..').locator('[data-orientation="horizontal"]')).toBeVisible();
	await page.addStyleTag({
		content: '.table-frame { transform: scale(.25); transform-origin: top left; }'
	});
	const metrics = await region.evaluate((el) => {
		const track = el.parentElement!.querySelector<HTMLElement>('[data-orientation="horizontal"]')!;
		const header = el.querySelector('thead')!;
		return {
			available: el.clientHeight - header.clientHeight,
			layout: track.offsetHeight,
			visual: track.getBoundingClientRect().height
		};
	});
	expect(metrics.available).toBeGreaterThanOrEqual(44);
	expect(metrics.available - metrics.layout).toBeLessThan(44);
	expect(metrics.visual).toBeLessThan(metrics.layout);
	await expect(table(page).locator('thead')).toHaveCSS('position', 'static');
});

test('Skeleton honors caller opacity throughout entrance and stops within an actual shadow tree', async ({
	page
}) => {
	await page.goto('/consumer/table?shadowSkeleton=1');
	await hydrated(page);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	const host = page.getByTestId('shadow-skeleton-host');
	const skeleton = host.locator('[data-knead="skeleton"]');
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBeGreaterThan(0);
	const result = await host.evaluate(async (host) => {
		const shadow = host.shadowRoot!;
		const node = shadow.querySelector<HTMLElement>('[data-knead="skeleton"]')!;
		const original = node.parentElement!;
		const before = {
			animations: node.getAnimations({ subtree: true }).length,
			opacity: getComputedStyle(node).opacity
		};
		const restricted = document.createElement('div');
		restricted.setAttribute('data-motion', 'none');
		original.append(restricted);
		restricted.append(node);
		await new Promise<void>((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
		);
		const stopped = node.getAnimations({ subtree: true }).length;
		const opacity = getComputedStyle(node).opacity;
		restricted.removeAttribute('data-motion');
		await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		const after = node.getAnimations({ subtree: true }).length;
		original.append(node);
		restricted.remove();
		return { before, stopped, opacity, after };
	});
	expect(result.before.animations).toBeGreaterThan(0);
	expect(result.before.opacity).toBe('0.45');
	expect(result.stopped).toBe(0);
	expect(result.opacity).toBe('0.45');
	expect(result.after).toBe(0);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	await expect(host).toHaveCount(0);
});

test('Skeleton stops on a move between actual DOM trees and does not replay when returned', async ({
	page
}) => {
	await page.goto('/consumer/table?shadowSkeleton=1');
	await hydrated(page);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	const host = page.getByTestId('shadow-skeleton-host');
	const skeleton = host.locator('[data-knead="skeleton"]');
	await expect
		.poll(() => skeleton.evaluate((el) => el.getAnimations({ subtree: true }).length))
		.toBeGreaterThan(0);
	const result = await host.evaluate(async (host) => {
		const node = host.shadowRoot!.querySelector<HTMLElement>('[data-knead="skeleton"]')!;
		const original = node.parentElement!;
		const before = node.getAnimations({ subtree: true }).length;
		const external = document.createElement('div');
		host.append(external);
		external.append(node);
		await new Promise<void>((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
		);
		const stopped = node.getAnimations({ subtree: true }).length;
		original.append(node);
		external.remove();
		await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
		return { before, stopped, after: node.getAnimations({ subtree: true }).length };
	});
	expect(result.before).toBeGreaterThan(0);
	expect(result.stopped).toBe(0);
	expect(result.after).toBe(0);
	await page.getByRole('button', { name: 'Toggle skeleton' }).click();
	await expect(host).toHaveCount(0);
});
